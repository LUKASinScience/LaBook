# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from datetime import datetime
import json, re, math
from pathlib import Path
from models import *
from database import *
from database import _db_for
from database import _db_for_project
from routers.entries import _assert_unlocked
import protchem
from labchrom.res import parse_res
from labchrom.peaktable import parse_peak_table, compare_table
from labchrom.csv_import import parse_csv, decode_text, xlsx_to_text, read_table, parse_mapped, normalise_run
from labchrom.analysis import analyze, decimate_window, method_for_technique, validate_params
from labchrom.pool import pool_stats, window_stats
from labchrom.protocol import make_fingerprint, compare

router = APIRouter()
MAX_UPLOAD = 50 * 1024 * 1024  # trust boundary: uploaded instrument file



def _j(s):
    return json.loads(s or "{}")


def _pick_channel(run, wanted):
    ch = run["channels"]
    if wanted in ch: return wanted
    return next((n for n in ch if n.upper().startswith("UV")), next(iter(ch), wanted))


IEX_KIND = {"IEX_AN": "anion", "IEX_CAT": "cation"}


def _target(seq, s):
    """Target protein facts (Protein-Purification calcs) for yield, SEC expectation and ion-exchange binding prediction."""
    if not seq: return None
    try:
        a = protchem.analyze_sequence(seq)
        ph = s.get("buffer_ph")
        return {"mw_da": a["mw_da"], "eps280": a["eps280_reduced"], "pi": a["pi"], "buffer_ph": ph,
                "charge": protchem.net_charge(protchem.clean_sequence(seq), ph) if ph is not None else None, "iex": IEX_KIND.get(s.get("technique"))}
    except ValueError:
        return None


def _target_info(seq, s):
    """What the UI shows about the target: size, pI, extinction, tags and a net-charge table around the pI."""
    if not seq: return None
    try:
        a = protchem.analyze_sequence(seq)
    except ValueError:
        return None
    ph = s.get("buffer_ph")
    clean = protchem.clean_sequence(seq)
    return {"length": a["length"], "mw_da": a["mw_da"], "pi": a["pi"], "eps280": a["eps280_reduced"], "buffer_ph": ph,
            "charge_at_ph": protchem.net_charge(clean, ph) if ph is not None else None,
            "tags": [t["tag"]["name"].split(" (")[0] + " (" + t["terminus"] + ")" for t in a["tags"]],
            "charge_curve": [[x, protchem.net_charge(clean, x)] for x in range(3, 12)]}


def _pool_view(run, analysis, settings, seq):
    out = []
    for pl in settings.get("pools") or []:
        try: st = pool_stats(run, analysis, pl["fractions"], _target(seq, settings), settings.get("path_cm"))
        except (ValueError, KeyError): st = None
        out.append({"name": pl["name"], "fractions": pl["fractions"], "stats": st})
    return out


def _analyze(run, s, seq):
    return analyze(run, channel=s["channel"], vo_ml=s.get("vo_ml"), vt_ml=s.get("vt_ml"),
                   column_cv_ml=s.get("column_cv_ml"), params=s.get("params") or {},
                   method=method_for_technique(s.get("technique")), target=_target(seq, s),
                   path_cm=s.get("path_cm"), calibration=s.get("calibration"))


def _summary(r):
    a, c = _j(r["analysis"]), _j(r["comparison"])
    return {"id": r["id"], "name": r["name"], "entry_id": r["entry_id"], "protocol_id": r["protocol_id"],
            "source_name": r["source_name"], "created_at": r["created_at"],
            "n_peaks": len(a.get("peaks", [])), "verdict": c.get("verdict")}


def _protocol_out(r):
    d = dict(r); d["fingerprint"] = _j(d["fingerprint"]); return d


EXTRA_TECHNIQUES = {"AC_HEPARIN": "Affinity - Heparin", "AC_OTHER": "Affinity - other ligand", "MIXED_MODE": "Mixed-mode / multimodal"}
CATALOG = json.loads((Path(__file__).resolve().parent.parent / "protchem_data" / "cytiva_columns.json").read_text(encoding="utf-8"))


@router.get("/api/chrom/columns")
def columns():
    """Column types and columns for the picker: the Protein-Purification table first, then the Cytiva catalog (specs there are marked unverified)."""
    def ml(f):
        m = re.search(r"([\d.]+)\s*mL", f.get("volume", ""))
        return float(m.group(1)) if m else None
    own = [{"id": c["id"], "name": c["name"], "vendor": c.get("vendor", ""), "family": c.get("vendor", ""), "technique": c["technique"],
            "tag": c.get("tag"), "confidence": "listed", "fractionation_kda": None,
            "max_pressure": c.get("maxPressure"), "ph_range": c.get("phRange"),
            "formats": [{"label": f.get("volume", ""), "volume_ml": ml(f), "flow_rec": f.get("flowRateRec"), "flow_max": f.get("flowRateMax")}
                        for f in c.get("formats", [])]} for c in protchem.COLUMNS]
    seen = {c["id"] for c in own}
    extra = [{"id": c["id"], "name": c["name"], "vendor": c.get("vendor", "Cytiva"), "family": c.get("family") or "Cytiva",
              "technique": c["technique"], "tag": None, "confidence": c.get("confidence", "unverified"),
              "fractionation_kda": c.get("fractionation_range_kda"),
              "max_pressure": None, "ph_range": c.get("ph_range_working"),
              "formats": [{"label": f.get("label", ""), "volume_ml": f.get("volume_ml"),
                           "flow_rec": f.get("flow_rec_ml_min"), "flow_max": f.get("flow_max_ml_min"),
                           "max_pressure": f.get("max_pressure_mpa")} for f in c.get("formats", [])]}
             for c in CATALOG if c["id"] not in seen]
    return {"techniques": {**protchem._COLS["techniques"], **EXTRA_TECHNIQUES}, "columns": own + extra}


class RecipeScale(BaseModel):
    variant: str
    volume_ml: float
    imidazole_mm: float | None = None
    use_stocks: bool = False


@router.get("/api/chrom/recipes")
def recipes():
    return protchem.list_recipes()


@router.post("/api/chrom/recipes/{recipe_id}/scale")
def scale_recipe(recipe_id: str, body: RecipeScale):
    try:
        return protchem.scale_recipe(recipe_id, body.variant, body.volume_ml, body.imidazole_mm, body.use_stocks)
    except KeyError as e:
        raise HTTPException(404, str(e).strip("'"))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/api/chrom/protein")
def protein_info(body: ProteinSeq):
    """Link to Protein-Purification: MW, pI, tags, suggested columns/buffers for a sequence."""
    try: return protchem.analyze_sequence(body.sequence)
    except ValueError as e: raise HTTPException(400, str(e))


@router.post("/api/projects/{pid}/chrom/runs")
def upload_run(pid: int, file: UploadFile = File(...), name: str = Form(""),
                     entry_id: int | None = Form(None), protocol_id: int | None = Form(None),
                     protein_seq: str = Form(""), channel: str = Form("UV"),
                     vo_ml: float | None = Form(None), vt_ml: float | None = Form(None),
                     column_cv_ml: float | None = Form(None), technique: str = Form(""),
                     column_id: str = Form(""), path_cm: float | None = Form(None),
                     buffer_ph: float | None = Form(None), mapping: str = Form("")):
    db, _ = _db_for_project(pid)
    if any(v is not None and not math.isfinite(v) for v in (vo_ml, vt_ml, column_cv_ml, path_cm, buffer_ph)):
        raise HTTPException(422, "Volumes, path length and pH must be finite numbers")
    raw = file.file.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD: raise HTTPException(413, "File too large (max 50 MB)")
    fname = safe_filename(file.filename)
    try:
        low = fname.lower()
        if mapping:  # columns assigned by the user in the mapping dialog
            run = parse_mapped(*read_table(raw, fname), json.loads(mapping))
        else:
            run = parse_res(raw) if low.endswith(".res") else parse_csv(xlsx_to_text(raw) if low.endswith(".xlsx") else decode_text(raw))
        run = normalise_run(run)
    except ValueError as e:  # includes bad mapping JSON
        raise HTTPException(422, f"Could not read chromatogram: {e}")
    if not run.get("channels"): raise HTTPException(422, "No data channels found")
    if protein_seq:
        try: protchem.clean_sequence(protein_seq)
        except ValueError as e: raise HTTPException(400, str(e))
    if entry_id is not None and not db.execute("SELECT id FROM entries WHERE id=? AND project_id=?", (entry_id, pid)).fetchone():
        raise HTTPException(404, "Entry not found in this project")
    if entry_id is not None: _assert_unlocked(db, entry_id)  # a signed-off entry takes no new data
    prot = None
    if protocol_id is not None:
        prot = db.execute("SELECT * FROM chrom_protocols WHERE id=? AND project_id=?", (protocol_id, pid)).fetchone()
        if not prot: raise HTTPException(404, "Protocol not found in this project")
    settings = {"channel": _pick_channel(run, channel), "vo_ml": vo_ml, "vt_ml": vt_ml,
                "column_cv_ml": column_cv_ml, "params": {}, "technique": technique or None,
                "column_id": column_id or None, "path_cm": path_cm, "calibration": None,
                "buffer_ph": buffer_ph, "pools": []}
    try: analysis = _analyze(run, settings, protein_seq.strip())
    except ValueError as e: raise HTTPException(422, f"Could not analyse: {e}")
    comparison = compare(analysis, _j(prot["fingerprint"])) if prot else {}
    cur = db.execute(
        "INSERT INTO chrom_runs (project_id,entry_id,protocol_id,name,source_name,protein_seq,settings,run,analysis,comparison,created_at)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (pid, entry_id, protocol_id, name.strip() or fname, fname, protein_seq.strip(), json.dumps(settings),
         json.dumps(run), json.dumps(analysis), json.dumps(comparison), datetime.now().isoformat()))
    db.commit()
    return get_run(cur.lastrowid)


@router.get("/api/projects/{pid}/chrom/runs")
def list_runs(pid: int):
    db, _ = _db_for_project(pid)
    return [_summary(r) for r in db.execute("SELECT * FROM chrom_runs WHERE project_id=? ORDER BY id DESC", (pid,))]


@router.get("/api/chrom/runs/{rid}")
def get_run(rid: int, x0: float | None = None, x1: float | None = None):
    """x0/x1 (ml) zoom window: channels are cut to it first, so zooming shows real detail."""
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    run, settings, analysis = _j(r["run"]), _j(r["settings"]), _j(r["analysis"])
    pools = _pool_view(run, analysis, settings, r["protein_seq"])
    run["channels"] = {n: decimate_window(c, x0, x1) for n, c in run["channels"].items()}
    out = _summary(r)
    pt = settings.get("peak_table")
    out.update(peak_table=pt and compare_table(analysis.get("peaks", []), pt), protein_seq=r["protein_seq"], settings=settings, run=run, analysis=analysis,
               comparison=_j(r["comparison"]), target=_target_info(r["protein_seq"], settings), pools=pools)
    return out


@router.post("/api/chrom/table-preview")
def table_preview(file: UploadFile = File(...)):
    """First rows of a table file so the user can say which column is which."""
    raw = file.file.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD: raise HTTPException(413, "File too large (max 50 MB)")
    try: rows, comma = read_table(raw, safe_filename(file.filename))
    except ValueError as e: raise HTTPException(422, f"Could not read table: {e}")
    width = max(len(r) for r in rows)
    return {"rows": [r + [""] * (width - len(r)) for r in rows[:30]], "n_cols": width, "n_rows": len(rows), "decimal_comma": comma}


@router.post("/api/chrom/runs/{rid}/peak-table")
def upload_peak_table(rid: int, file: UploadFile = File(...)):
    """Peak table exported from UNICORN (or any table with Retention and Area/Height), compared with LaBook's own detection."""
    db, _ = _db_for("chrom_runs", rid)
    raw = file.file.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD: raise HTTPException(413, "File too large (max 50 MB)")
    try:
        text = xlsx_to_text(raw) if safe_filename(file.filename).lower().endswith(".xlsx") else decode_text(raw)
        table = parse_peak_table(text)
    except ValueError as e:
        raise HTTPException(422, f"Could not read peak table: {e}")
    settings = _j(db.execute("SELECT settings FROM chrom_runs WHERE id=?", (rid,)).fetchone()["settings"])
    settings["peak_table"] = table
    db.execute("UPDATE chrom_runs SET settings=? WHERE id=?", (json.dumps(settings), rid)); db.commit()
    return get_run(rid)


@router.delete("/api/chrom/runs/{rid}/peak-table")
def delete_peak_table(rid: int):
    db, _ = _db_for("chrom_runs", rid)
    settings = _j(db.execute("SELECT settings FROM chrom_runs WHERE id=?", (rid,)).fetchone()["settings"])
    settings.pop("peak_table", None)
    db.execute("UPDATE chrom_runs SET settings=? WHERE id=?", (json.dumps(settings), rid)); db.commit()
    return get_run(rid)


@router.post("/api/chrom/runs/{rid}/window")
def window(rid: int, body: ChromWindow):
    """Hand-picked integration window (area, apex, FWHM, mass); not stored, the view recalculates it."""
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    settings = _j(r["settings"])
    try: return window_stats(_j(r["run"]), _j(r["analysis"]), body.x0, body.x1, _target(r["protein_seq"], settings), settings.get("path_cm"))
    except (ValueError, KeyError) as e: raise HTTPException(422, f"Could not integrate: {e}")


@router.post("/api/chrom/runs/{rid}/reanalyze")
def reanalyze(rid: int, body: ChromSettings):
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    run = _j(r["run"])
    if body.channel not in run["channels"]: raise HTTPException(400, f"Unknown channel {body.channel}")
    settings = body.model_dump(exclude={"protein_seq"})
    try: settings["params"] = validate_params(body.params)
    except ValueError as e: raise HTTPException(422, f"Invalid analysis setting: {e}")
    settings["pools"] = _j(r["settings"]).get("pools", [])
    if _j(r["settings"]).get("peak_table"): settings["peak_table"] = _j(r["settings"])["peak_table"]
    seq = r["protein_seq"] if body.protein_seq is None else body.protein_seq.strip()
    if seq:
        try: protchem.clean_sequence(seq)
        except ValueError as e: raise HTTPException(400, str(e))
    try: analysis = _analyze(run, settings, seq)
    except ValueError as e: raise HTTPException(422, f"Could not analyse: {e}")
    comparison = {}
    if r["protocol_id"]:
        p = db.execute("SELECT fingerprint FROM chrom_protocols WHERE id=?", (r["protocol_id"],)).fetchone()
        if p: comparison = compare(analysis, _j(p["fingerprint"]))
    db.execute("UPDATE chrom_runs SET protein_seq=?,settings=?,analysis=?,comparison=? WHERE id=?",
               (seq, json.dumps(settings), json.dumps(analysis), json.dumps(comparison), rid))
    db.commit()
    return get_run(rid)


def _clean_pools(pools, n_fractions):
    out = []
    for pl in pools:
        try: idx = sorted({int(i) for i in pl.get("fractions", [])})
        except (TypeError, ValueError, AttributeError, OverflowError): raise HTTPException(400, "Pools need whole fraction numbers")
        if not idx or idx[0] < 0 or idx[-1] >= n_fractions:
            raise HTTPException(400, "Pool refers to fractions that do not exist in this run")
        out.append({"name": str(pl.get("name", "")).strip()[:60] or "Pool", "fractions": idx})
    return out


@router.put("/api/chrom/runs/{rid}/pools")
def save_pools(rid: int, body: ChromPools):
    """Fraction pools chosen on the chromatogram; stored with the run and returned with their statistics."""
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    run, settings = _j(r["run"]), _j(r["settings"])
    settings["pools"] = _clean_pools(body.pools, len(run.get("fractions") or []))
    db.execute("UPDATE chrom_runs SET settings=? WHERE id=?", (json.dumps(settings), rid)); db.commit()
    return _pool_view(run, _j(r["analysis"]), settings, r["protein_seq"])


@router.post("/api/chrom/runs/{rid}/pool-preview")
def pool_preview(rid: int, body: ChromPoolPreview):
    """Statistics for a not yet saved selection of fractions (indexes into the run's fraction list)."""
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    run, settings = _j(r["run"]), _j(r["settings"])
    try:
        return pool_stats(run, _j(r["analysis"]), _clean_pools([{"fractions": body.fractions}], len(run.get("fractions") or []))[0]["fractions"],
                          _target(r["protein_seq"], settings), settings.get("path_cm"))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/api/chrom/runs/{rid}/compare")
def compare_run(rid: int, body: ChromCompare):
    db, _ = _db_for("chrom_runs", rid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=?", (rid,)).fetchone()
    p = db.execute("SELECT * FROM chrom_protocols WHERE id=? AND project_id=?", (body.protocol_id, r["project_id"])).fetchone()
    if not p: raise HTTPException(404, "Protocol not found in this project")
    comparison = compare(_j(r["analysis"]), _j(p["fingerprint"]))
    db.execute("UPDATE chrom_runs SET protocol_id=?,comparison=? WHERE id=?", (body.protocol_id, json.dumps(comparison), rid))
    db.commit()
    return comparison


@router.delete("/api/chrom/runs/{rid}")
def delete_run(rid: int):
    db, _ = _db_for("chrom_runs", rid)
    db.execute("DELETE FROM chrom_runs WHERE id=?", (rid,)); db.commit()
    return {"ok": True}


@router.post("/api/projects/{pid}/chrom/protocols")
def create_protocol(pid: int, body: ChromProtocolCreate):
    """Reference protocol = fingerprint of a good run (+ optional target protein from Protein-Purification calcs)."""
    db, _ = _db_for_project(pid)
    r = db.execute("SELECT * FROM chrom_runs WHERE id=? AND project_id=?", (body.from_run_id, pid)).fetchone()
    if not r: raise HTTPException(404, "Reference run not found in this project")
    st = _j(r["settings"])
    meta = dict(_j(r["run"]).get("meta") or {}, technique=st.get("technique"), column_id=st.get("column_id"))
    fp = make_fingerprint(_j(r["analysis"]), meta, body.tolerances or None)
    seq = body.protein_seq.strip() or r["protein_seq"]
    if seq:
        try: fp["target"] = protchem.analyze_sequence(seq)
        except ValueError as e: raise HTTPException(400, str(e))
    cur = db.execute("INSERT INTO chrom_protocols (project_id,name,protein_seq,column_name,fingerprint,created_at) VALUES (?,?,?,?,?,?)",
                     (pid, body.name.strip() or "Protocol", seq, body.column_name.strip(), json.dumps(fp), datetime.now().isoformat()))
    db.commit()
    return _protocol_out(db.execute("SELECT * FROM chrom_protocols WHERE id=?", (cur.lastrowid,)).fetchone())


@router.get("/api/projects/{pid}/chrom/protocols")
def list_protocols(pid: int):
    db, _ = _db_for_project(pid)
    return [_protocol_out(r) for r in db.execute("SELECT * FROM chrom_protocols WHERE project_id=? ORDER BY id DESC", (pid,))]


@router.delete("/api/chrom/protocols/{prid}")
def delete_protocol(prid: int):
    db, _ = _db_for("chrom_protocols", prid)
    db.execute("DELETE FROM chrom_protocols WHERE id=?", (prid,)); db.commit()
    return {"ok": True}
