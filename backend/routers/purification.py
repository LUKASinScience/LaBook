# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Purification workflow per entry: strategy checklist, steps linked to chromatography runs/pools, purification table."""
import hashlib, json, shutil
from pathlib import Path
from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from datetime import datetime
from models import PurifWorkflowIn, PurifWorkflowUpdate, PurifStepIn, PurifCheckIn, PurifSkip, PurifReference
from database import _db_for_project, get_upload_dir, safe_filename
import protchem
from labchrom.protocol import make_fingerprint, compare
from routers.chromatography import _db_for, _j, _pool_view
from routers.entries import _assert_unlocked, _free_name

router = APIRouter()

ASSUMPTIONS = [
    "Protein (mg) is the manual value if entered, otherwise the pool mass from the A280 area of the main peak, "
    "using MW and extinction coefficient (reduced) from the run's target sequence and the UV path length.",
    "Yield % = protein of the step / protein of the first step x 100.",
    "Enrichment (fold) is only given when the step and the first step both have a manually entered specific activity "
    "(preferred) or SDS-PAGE purity.",
    "UV share = the main peak's share of the UV area in the pool. It is not a purity and is never used for enrichment.",
]


def _seq(seq):
    seq = (seq or "").strip()
    if seq:
        try: protchem.clean_sequence(seq)
        except ValueError as e: raise HTTPException(400, str(e))
    return seq


def _workflow(wid):
    db, _ = _db_for("purif_workflows", wid)
    return db, db.execute("SELECT * FROM purif_workflows WHERE id=?", (wid,)).fetchone()


def _check_step(db, w, b: PurifStepIn):
    for k, label in (("volume_ml", "Volume"), ("protein_mg", "Protein"), ("specific_activity", "Specific activity")):
        if (getattr(b, k) or 0) < 0: raise HTTPException(400, f"{label} must not be negative")
    if b.sds_purity_pct is not None and not 0 <= b.sds_purity_pct <= 100:
        raise HTTPException(400, "SDS-PAGE purity must be between 0 and 100 %")
    if b.pool_id is not None and b.chrom_run_id is None: raise HTTPException(400, "A pool needs a run")
    if b.chrom_run_id is not None:
        r = db.execute("SELECT settings FROM chrom_runs WHERE id=? AND project_id=?", (b.chrom_run_id, w["project_id"])).fetchone()
        if not r: raise HTTPException(404, "Run not found in this project")
        if b.pool_id is not None and not 0 <= b.pool_id < len(_j(r["settings"]).get("pools") or []):
            raise HTTPException(400, "Pool not found in this run")


def _clean(b: PurifStepIn):
    d = b.model_dump(exclude={"position"})
    for k in ("strategy_step", "column_name", "buffer", "note"): d[k] = d[k].strip()
    return d


CHECK_KINDS = ["SDS-PAGE", "Western blot", "DLS", "Melting curve", "Activity", "Sterility", "Endotoxin", "Other"]
RELEASE_KINDS = ["Activity", "Sterility", "Endotoxin"]  # tests of the finished material, shown as a release block


def _analysis(db, rid):
    return _j((db.execute("SELECT analysis FROM chrom_runs WHERE id=?", (rid,)).fetchone() or {"analysis": "{}"})["analysis"])


def _comparison(db, s):
    """Compare this step's run with the reference: the frozen fingerprint from a protocol, or the run of the matching
    reference step. None: nothing to compare with."""
    if s["chrom_run_id"] is None: return None
    ana = lambda rid: _analysis(db, rid)
    try:
        if s["ref_fingerprint"]:
            fp = json.loads(s["ref_fingerprint"])
        else:
            ref = db.execute("SELECT chrom_run_id FROM purif_steps WHERE id=?", (s["ref_step_id"],)).fetchone() if s["ref_step_id"] is not None else None
            if not ref or ref["chrom_run_id"] is None: return None
            fp = make_fingerprint(ana(ref["chrom_run_id"]))
        return compare(ana(s["chrom_run_id"]), fp)
    except (KeyError, TypeError, ValueError, ZeroDivisionError):
        # shortcut: runs without a usable peak analysis are not compared, no error; add a test per technique if this hides real cases
        return {"verdict": None, "alerts": ["no comparison possible: the run or its reference has no usable peak analysis"]}


def _suggest(alerts):
    t = " ".join(alerts)
    if "aggregation" in t: return "DLS"
    if "yield dropped" in t: return "Activity"
    if "extra peak" in t or "missing" in t or "area fraction" in t: return "SDS-PAGE"
    return None  # a pure retention shift, tailing or pressure alert is a note, not a test


def _auto_check(db, sid):
    """A warn/fail against the reference opens a test on this step once (required on fail, recommended on warn)."""
    s = db.execute("SELECT * FROM purif_steps WHERE id=?", (sid,)).fetchone()
    cmp = _comparison(db, s)
    if not cmp or cmp["verdict"] not in ("warn", "fail"): return
    kind = _suggest(cmp["alerts"])
    if not kind or db.execute("SELECT 1 FROM purif_checks WHERE step_id=? AND trigger!=''", (sid,)).fetchone(): return
    db.execute("INSERT INTO purif_checks (step_id,kind,trigger,required,created_at) VALUES (?,?,?,?,?)",
               (sid, kind, "; ".join(cmp["alerts"])[:300], int(cmp["verdict"] == "fail"), datetime.now().isoformat()))
    db.commit()


def _intact(c):
    """True/False: the stored file still has the hash from upload. None: no file."""
    if not c["file_path"]: return None
    try: return hashlib.sha256(Path(c["file_path"]).read_bytes()).hexdigest() == c["file_sha256"]
    except OSError: return False


def _check_out(c):
    d = dict(c); d.pop("file_path"); d["required"] = bool(d["required"]); d["file_intact"] = _intact(c)
    return d


def _out(db, w):
    seq = w["protein_seq"]
    steps = [dict(s) for s in db.execute("SELECT * FROM purif_steps WHERE workflow_id=? ORDER BY position, id", (w["id"],))]
    for s in steps:
        s["checks"] = [_check_out(c) for c in db.execute("SELECT * FROM purif_checks WHERE step_id=? ORDER BY id", (s["id"],))]
        s["comparison"] = _comparison(db, s)
    strat = protchem.build_strategy(seq)["steps"] if seq else []
    done = {s["strategy_step"] for s in steps}
    ref_lysis = None
    if w["reference_id"]:
        r = db.execute("SELECT lysis_method FROM purif_workflows WHERE id=?", (w["reference_id"],)).fetchone()
        ref_lysis = r["lysis_method"] if r else None
    elif w["reference_protocol_id"]:
        r = db.execute("SELECT purif_spec FROM protocols WHERE id=?", (w["reference_protocol_id"],)).fetchone()
        ref_lysis = (json.loads(r["purif_spec"] or "{}").get("lysis_method", "") if r else None)
    # a different lysis changes DNA/RNA, aggregates and yield before the first column, so a run deviation may start there
    differs = {"reference": ref_lysis, "this": w["lysis_method"]} if ref_lysis is not None and ref_lysis != w["lysis_method"] else None
    return {**dict(w), "is_reference": bool(w["is_reference"]), "lysis_differs": differs, "steps": steps, "check_kinds": CHECK_KINDS, "release_kinds": RELEASE_KINDS,
            "checklist": [{"stage": s["stage"], "title": s["title"], "status": s["status"], "done": s["stage"] in done} for s in strat]}


@router.post("/api/projects/{pid}/purif/workflows")
def create_workflow(pid: int, body: PurifWorkflowIn):
    db, _ = _db_for_project(pid)
    if not db.execute("SELECT id FROM entries WHERE id=? AND project_id=?", (body.entry_id, pid)).fetchone():
        raise HTTPException(404, "Entry not found in this project")
    _assert_unlocked(db, body.entry_id)
    ref = None
    if body.reference_id is not None:
        ref = db.execute("SELECT * FROM purif_workflows WHERE id=? AND project_id=? AND is_reference=1", (body.reference_id, pid)).fetchone()
        if not ref: raise HTTPException(404, "Reference purification not found in this project")
    spec = None
    if body.reference_protocol_id is not None:
        if ref: raise HTTPException(400, "Choose a reference workflow or a reference protocol, not both")
        pr = db.execute("SELECT purif_spec FROM protocols WHERE id=? AND purif_spec!=''", (body.reference_protocol_id,)).fetchone()
        if not pr: raise HTTPException(404, "This protocol was not saved from a purification workflow")
        spec = json.loads(pr["purif_spec"])
    now = datetime.now().isoformat()
    src = spec or (dict(ref) if ref else {})
    cur = db.execute("INSERT INTO purif_workflows (project_id,entry_id,name,protein_seq,reference_id,reference_protocol_id,lysis_method,lysis_note,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                     (pid, body.entry_id, body.name.strip()[:120] or "Purification",
                      _seq(body.protein_seq) or src.get("protein_seq", ""), body.reference_id, body.reference_protocol_id,
                      src.get("lysis_method", ""), src.get("lysis_note", ""), now))
    for i, ps in enumerate((spec or {}).get("steps", []), 1):  # steps, tests and the frozen reference fingerprint of the protocol
        sc = db.execute("INSERT INTO purif_steps (workflow_id,position,strategy_step,column_name,buffer,ref_fingerprint,created_at) VALUES (?,?,?,?,?,?,?)",
                        (cur.lastrowid, i, ps["strategy_step"], ps["column_name"], ps["buffer"], json.dumps(ps["fingerprint"]) if ps.get("fingerprint") else "", now))
        for c in ps["checks"]:
            db.execute("INSERT INTO purif_checks (step_id,kind,unit,limit_min,limit_max,required,created_at) VALUES (?,?,?,?,?,?,?)",
                       (sc.lastrowid, c["kind"], c["unit"], c["limit_min"], c["limit_max"], int(c["required"]), now))
    if ref:  # same steps and tests as the reference, without results
        for rs in db.execute("SELECT * FROM purif_steps WHERE workflow_id=? ORDER BY position, id", (ref["id"],)).fetchall():
            sc = db.execute("INSERT INTO purif_steps (workflow_id,position,strategy_step,column_name,buffer,ref_step_id,created_at) VALUES (?,?,?,?,?,?,?)",
                            (cur.lastrowid, rs["position"], rs["strategy_step"], rs["column_name"], rs["buffer"], rs["id"], now))
            for c in db.execute("SELECT * FROM purif_checks WHERE step_id=? AND trigger=''", (rs["id"],)).fetchall():
                db.execute("INSERT INTO purif_checks (step_id,kind,unit,limit_min,limit_max,required,created_at) VALUES (?,?,?,?,?,?,?)",
                           (sc.lastrowid, c["kind"], c["unit"], c["limit_min"], c["limit_max"], c["required"], now))
    db.commit()
    return get_workflow(cur.lastrowid)


@router.get("/api/projects/{pid}/purif/workflows")
def list_workflows(pid: int, entry_id: int | None = None):
    db, _ = _db_for_project(pid)
    q, args = "SELECT * FROM purif_workflows WHERE project_id=?", [pid]
    if entry_id is not None: q, args = q + " AND entry_id=?", args + [entry_id]
    return [dict(r) for r in db.execute(q + " ORDER BY id DESC", args)]


@router.get("/api/purif/workflows/{wid}")
def get_workflow(wid: int):
    db, w = _workflow(wid)
    return _out(db, w)


@router.put("/api/purif/workflows/{wid}")
def update_workflow(wid: int, body: PurifWorkflowUpdate):
    db, w = _workflow(wid)
    _assert_unlocked(db, w["entry_id"])
    name = w["name"] if body.name is None else (body.name.strip()[:120] or "Purification")
    seq = w["protein_seq"] if body.protein_seq is None else _seq(body.protein_seq)
    lm = w["lysis_method"] if body.lysis_method is None else body.lysis_method.strip()[:120]
    ln = w["lysis_note"] if body.lysis_note is None else body.lysis_note.strip()[:300]
    db.execute("UPDATE purif_workflows SET name=?, protein_seq=?, lysis_method=?, lysis_note=? WHERE id=?", (name, seq, lm, ln, wid)); db.commit()
    return get_workflow(wid)


@router.delete("/api/purif/workflows/{wid}")
def delete_workflow(wid: int):
    db, w = _workflow(wid)
    _assert_unlocked(db, w["entry_id"])
    db.execute("DELETE FROM purif_workflows WHERE id=?", (wid,)); db.commit()
    return {"ok": True}


@router.post("/api/purif/workflows/{wid}/steps")
def add_step(wid: int, body: PurifStepIn):
    db, w = _workflow(wid)
    _assert_unlocked(db, w["entry_id"])
    _check_step(db, w, body)
    pos = body.position
    if pos is None:
        pos = (db.execute("SELECT MAX(position) FROM purif_steps WHERE workflow_id=?", (wid,)).fetchone()[0] or 0) + 1
    d = _clean(body)
    cur = db.execute(f"INSERT INTO purif_steps (workflow_id,position,created_at,{','.join(d)}) VALUES (?,?,?,{','.join('?' * len(d))})",
                     (wid, pos, datetime.now().isoformat(), *d.values()))
    db.commit()
    _auto_check(db, cur.lastrowid)
    return get_workflow(wid)


def _step(sid):
    db, _ = _db_for("purif_steps", sid)
    s = db.execute("SELECT * FROM purif_steps WHERE id=?", (sid,)).fetchone()
    w = db.execute("SELECT * FROM purif_workflows WHERE id=?", (s["workflow_id"],)).fetchone()
    _assert_unlocked(db, w["entry_id"])
    return db, s, w


@router.put("/api/purif/steps/{sid}")
def update_step(sid: int, body: PurifStepIn):
    db, s, w = _step(sid)
    _check_step(db, w, body)
    d = _clean(body)
    d["position"] = s["position"] if body.position is None else body.position
    db.execute(f"UPDATE purif_steps SET {','.join(k + '=?' for k in d)} WHERE id=?", (*d.values(), sid)); db.commit()
    _auto_check(db, sid)
    return get_workflow(w["id"])


@router.delete("/api/purif/steps/{sid}")
def delete_step(sid: int):
    db, s, w = _step(sid)
    db.execute("DELETE FROM purif_steps WHERE id=?", (sid,)); db.commit()
    return get_workflow(w["id"])


def _pool(db, s, cache):
    # shortcut: pool_id is the index in the run's saved pool list; re-ordering pools there re-points it, add pool ids if pools get edited often
    if s["chrom_run_id"] is None or s["pool_id"] is None: return None, None
    if s["chrom_run_id"] not in cache:
        r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (s["chrom_run_id"],)).fetchone()
        cache[s["chrom_run_id"]] = (r["name"], _pool_view(_j(r["run"]), _j(r["analysis"]), _j(r["settings"]), r["protein_seq"])) if r else (None, [])
    run_name, pools = cache[s["chrom_run_id"]]
    return run_name, (pools[s["pool_id"]] if s["pool_id"] < len(pools) else None)


def purification_table(steps, pools):
    """steps: purif_steps rows (ordered); pools: matching pool views or None. Pure so the test can check the arithmetic."""
    rows = []
    for s, pl in zip(steps, pools):
        st = (pl or {}).get("stats") or {}
        vol, mg = s["volume_ml"], s["protein_mg"]
        rows.append({"step_id": s["id"], "step": s["strategy_step"] or s["column_name"] or f"Step {s['position']}",
                     "pool": (pl or {}).get("name"),
                     "volume_ml": vol if vol is not None else st.get("volume_ml"),
                     "volume_source": "manual" if vol is not None else ("pool" if st.get("volume_ml") is not None else None),
                     "protein_mg": mg if mg is not None else st.get("mass_mg"),
                     "protein_source": "manual" if mg is not None else ("pool A280" if st.get("mass_mg") is not None else None),
                     "specific_activity": s["specific_activity"], "sds_purity_pct": s["sds_purity_pct"],
                     "uv_share_not_purity_pct": st.get("uv_share_pct"),
                     "yield_pct": None, "enrichment_fold": None, "enrichment_basis": None, "notes": []})
    if not rows: return rows
    first = rows[0]
    for r in rows:
        if r["protein_mg"] is None: r["notes"].append("no protein amount: enter mg or pick a pool with a calculated mass")
        elif first["protein_mg"]: r["yield_pct"] = 100.0 * r["protein_mg"] / first["protein_mg"]
        else: r["notes"].append("yield needs a protein amount in the first step")
        for key, basis in (("specific_activity", "specific activity"), ("sds_purity_pct", "SDS-PAGE purity")):
            if r[key] is not None and first[key]:
                r["enrichment_fold"], r["enrichment_basis"] = r[key] / first[key], basis
                break
        if r["enrichment_fold"] is None and (r["specific_activity"] is not None or r["sds_purity_pct"] is not None):
            r["notes"].append("enrichment needs the same measure (activity or SDS-PAGE purity) in the first step")
    return rows


@router.get("/api/purif/workflows/{wid}/table")
def workflow_table(wid: int):
    db, w = _workflow(wid)
    steps = db.execute("SELECT * FROM purif_steps WHERE workflow_id=? ORDER BY position, id", (wid,)).fetchall()
    cache, pools, runs = {}, [], []
    for s in steps:
        name, pl = _pool(db, s, cache); pools.append(pl); runs.append(name)
    rows = purification_table(steps, pools)
    for r, name in zip(rows, runs):
        r["run"] = name
        st = [c["status"] for c in db.execute("SELECT status FROM purif_checks WHERE step_id=?", (r["step_id"],))]
        r["open_checks"], r["failed_checks"] = st.count("open"), st.count("fail")
    return {"workflow_id": wid, "rows": rows, "assumptions": ASSUMPTIONS}


@router.put("/api/purif/workflows/{wid}/reference")
def set_reference(wid: int, body: PurifReference):
    # allowed on signed-off entries: a signed-off purification is the best reference, and the flag is not entry content
    db, w = _workflow(wid)
    db.execute("UPDATE purif_workflows SET is_reference=? WHERE id=?", (int(body.is_reference), wid)); db.commit()
    return get_workflow(wid)


def _check_values(b: PurifCheckIn):
    if b.kind not in CHECK_KINDS: raise HTTPException(400, f"Test must be one of {CHECK_KINDS}")
    if b.status not in ("open", "pass", "fail"): raise HTTPException(400, "Status must be open, pass or fail")
    if None not in (b.limit_min, b.limit_max) and b.limit_min > b.limit_max: raise HTTPException(400, "Lower limit is above the upper limit")
    st = b.status
    if b.value is not None and (b.limit_min is not None or b.limit_max is not None):  # the limits decide, not a typed status
        st = "pass" if (b.limit_min is None or b.value >= b.limit_min) and (b.limit_max is None or b.value <= b.limit_max) else "fail"
    return {"kind": b.kind, "status": st, "value": b.value, "unit": b.unit.strip(), "limit_min": b.limit_min,
            "limit_max": b.limit_max, "note": b.note.strip()}


@router.post("/api/purif/steps/{sid}/checks")
def add_check(sid: int, body: PurifCheckIn):
    db, s, w = _step(sid)
    d = _check_values(body)
    db.execute(f"INSERT INTO purif_checks (step_id,created_at,{','.join(d)}) VALUES (?,?,{','.join('?' * len(d))})",
               (sid, datetime.now().isoformat(), *d.values()))
    db.commit()
    return get_workflow(w["id"])


def _check(cid):
    db, username = _db_for("purif_checks", cid)
    c = db.execute("SELECT * FROM purif_checks WHERE id=?", (cid,)).fetchone()
    s = db.execute("SELECT * FROM purif_steps WHERE id=?", (c["step_id"],)).fetchone()
    w = db.execute("SELECT * FROM purif_workflows WHERE id=?", (s["workflow_id"],)).fetchone()
    _assert_unlocked(db, w["entry_id"])
    return db, c, w, username


@router.put("/api/purif/checks/{cid}")
def update_check(cid: int, body: PurifCheckIn):
    db, c, w, _ = _check(cid)
    d = _check_values(body)
    db.execute(f"UPDATE purif_checks SET {','.join(k + '=?' for k in d)}, skip_reason='', skipped_by='', skipped_at='' WHERE id=?", (*d.values(), cid))
    db.commit()
    return get_workflow(w["id"])


@router.delete("/api/purif/checks/{cid}")
def delete_check(cid: int):
    db, c, w, _ = _check(cid)
    db.execute("DELETE FROM purif_checks WHERE id=?", (cid,)); db.commit()
    return get_workflow(w["id"])


@router.post("/api/purif/checks/{cid}/skip")
def skip_check(cid: int, body: PurifSkip):
    """Leaving out a test needs a reason; who and when are stored with it."""
    db, c, w, username = _check(cid)
    if not body.reason.strip(): raise HTTPException(400, "A reason is needed to skip a test")
    db.execute("UPDATE purif_checks SET status='skipped', skip_reason=?, skipped_by=?, skipped_at=? WHERE id=?",
               (body.reason.strip(), username, datetime.now().isoformat(), cid))
    db.commit()
    return get_workflow(w["id"])


@router.post("/api/purif/checks/{cid}/file")
async def upload_check_file(cid: int, file: UploadFile = File(...)):
    """Gel image, blot or instrument export; the SHA-256 is stored at upload and re-checked whenever the workflow is read."""
    db, c, w, username = _check(cid)
    folder = get_upload_dir(username) / "purif" / str(cid)
    folder.mkdir(parents=True, exist_ok=True)
    safe = safe_filename(file.filename)
    dest = folder / _free_name(folder, safe)
    with open(dest, "wb") as f: shutil.copyfileobj(file.file, f)
    db.execute("UPDATE purif_checks SET file_name=?, file_path=?, file_sha256=? WHERE id=?",
               (dest.name, str(dest), hashlib.sha256(dest.read_bytes()).hexdigest(), cid))
    db.commit()
    return get_workflow(w["id"])


@router.get("/api/purif/checks/{cid}/file")
def download_check_file(cid: int):
    db, _ = _db_for("purif_checks", cid)
    c = db.execute("SELECT file_name, file_path FROM purif_checks WHERE id=?", (cid,)).fetchone()
    if not c["file_path"] or not Path(c["file_path"]).is_file(): raise HTTPException(404, "No file for this test")
    return FileResponse(c["file_path"], filename=c["file_name"])


def _protocol_md(w, steps, rows):
    """The method of a purification as Markdown: steps, columns, buffers, expected amounts, tests with limits. No results of this run."""
    by = {r["step_id"]: r for r in rows}
    last = steps[-1]["id"] if steps else None
    def test_line(c):
        lim = [f"at least {c['limit_min']:g}" if c["limit_min"] is not None else "", f"at most {c['limit_max']:g}" if c["limit_max"] is not None else ""]
        lim = " and ".join(x for x in lim if x)
        return f"- {c['kind']}" + (f": {lim} {c['unit']}".rstrip() if lim else "") + (f" ({c['note']})" if c["note"] else "")
    out = [f"# {w['name']}", "", "Made from a purification workflow in LaBook. Limits are the lab's own; results are kept with the workflow.", ""]
    if w["lysis_method"]: out += ["## Lysis", "", f"- Method: {w['lysis_method']}", *([f"- Details: {w['lysis_note']}"] if w["lysis_note"] else []), ""]
    out += ["## Steps", ""]
    rel = []
    for i, s in enumerate(steps, 1):
        r = by.get(s["id"], {})
        out.append(f"### {i}. {s['strategy_step'] or s['column_name'] or 'Step'}")
        if s["column_name"]: out.append(f"- Column: {s['column_name']}")
        if s["buffer"]: out.append(f"- Buffer: {s['buffer']}")
        exp = [f"{k} {r[f]:.1f}{u}" for k, f, u in (("volume", "volume_ml", " ml"), ("protein", "protein_mg", " mg"), ("yield", "yield_pct", " %")) if r.get(f) is not None]
        if exp: out.append("- Expected (reference run): " + ", ".join(exp))
        if s["note"]: out.append(f"- Note: {s['note']}")
        tests = [c for c in s["checks"] if not c["trigger"]]
        if s["id"] == last: rel = [c for c in tests if c["kind"] in RELEASE_KINDS]; tests = [c for c in tests if c not in rel]
        if tests: out += ["", "Tests after this step:", *map(test_line, tests)]
        out.append("")
    if rel: out += ["## Release tests (final material)", "", *map(test_line, rel), ""]
    if not steps: out.append("No steps yet.")
    return "\n".join(out)


def _spec(db, w, steps):
    """Machine-readable copy of the method, kept with the protocol so it can serve as a reference on its own."""
    def fp(s):
        try: return make_fingerprint(_analysis(db, s["chrom_run_id"])) if s["chrom_run_id"] else None
        except (KeyError, TypeError, ValueError, ZeroDivisionError): return None  # no usable peak analysis: no comparison later
    return json.dumps({"schema": 1, "lysis_method": w["lysis_method"], "lysis_note": w["lysis_note"], "protein_seq": w["protein_seq"],
                       "steps": [{"strategy_step": s["strategy_step"], "column_name": s["column_name"], "buffer": s["buffer"], "fingerprint": fp(s),
                                  "checks": [{k: c[k] for k in ("kind", "unit", "limit_min", "limit_max", "required")} for c in s["checks"] if not c["trigger"]]}
                                 for s in steps]})


@router.get("/api/projects/{pid}/purif/reference-protocols")
def reference_protocols(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute("SELECT id, title FROM protocols WHERE purif_spec!='' ORDER BY updated_at DESC")]


@router.post("/api/purif/workflows/{wid}/protocol")
def workflow_to_protocol(wid: int):
    """Save the workflow's method as a protocol (Wet lab > Protocols), where PDF and Markdown export already exist."""
    db, w = _workflow(wid)
    username = _db_for("purif_workflows", wid)[1]
    uid = db.execute("SELECT id FROM users WHERE name=?", (username,)).fetchone()["id"]
    out = _out(db, w)
    md = _protocol_md(w, out["steps"], workflow_table(wid)["rows"])
    now = datetime.now().isoformat()
    cur = db.execute("""INSERT INTO protocols (user_id,title,activity_type,author,date,version,tags,content,file_type,purif_spec,created_at,updated_at)
                        VALUES (?,?,?,?,?,1,?,?,'md',?,?,?)""",
                     (uid, w["name"], "Protein Purification", username, now[:10], "purification", md, _spec(db, w, out["steps"]), now, now))
    db.commit()
    return {"id": cur.lastrowid, "title": w["name"]}
