# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Purification workflow per entry: strategy checklist, steps linked to chromatography runs/pools, purification table."""
from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import PurifWorkflowIn, PurifWorkflowUpdate, PurifStepIn
from database import _db_for_project
import protchem
from routers.chromatography import _db_for, _j, _pool_view
from routers.entries import _assert_unlocked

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


def _out(db, w):
    seq = w["protein_seq"]
    steps = [dict(s) for s in db.execute("SELECT * FROM purif_steps WHERE workflow_id=? ORDER BY position, id", (w["id"],))]
    strat = protchem.build_strategy(seq)["steps"] if seq else []
    done = {s["strategy_step"] for s in steps}
    return {**dict(w), "steps": steps,
            "checklist": [{"stage": s["stage"], "title": s["title"], "status": s["status"], "done": s["stage"] in done} for s in strat]}


@router.post("/api/projects/{pid}/purif/workflows")
def create_workflow(pid: int, body: PurifWorkflowIn):
    db, _ = _db_for_project(pid)
    if not db.execute("SELECT id FROM entries WHERE id=? AND project_id=?", (body.entry_id, pid)).fetchone():
        raise HTTPException(404, "Entry not found in this project")
    _assert_unlocked(db, body.entry_id)
    cur = db.execute("INSERT INTO purif_workflows (project_id,entry_id,name,protein_seq,created_at) VALUES (?,?,?,?,?)",
                     (pid, body.entry_id, body.name.strip()[:120] or "Purification", _seq(body.protein_seq), datetime.now().isoformat()))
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
    db.execute("UPDATE purif_workflows SET name=?, protein_seq=? WHERE id=?", (name, seq, wid)); db.commit()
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
    db.execute(f"INSERT INTO purif_steps (workflow_id,position,created_at,{','.join(d)}) VALUES (?,?,?,{','.join('?' * len(d))})",
               (wid, pos, datetime.now().isoformat(), *d.values()))
    db.commit()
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
    for r, name in zip(rows, runs): r["run"] = name
    return {"workflow_id": wid, "rows": rows, "assumptions": ASSUMPTIONS}
