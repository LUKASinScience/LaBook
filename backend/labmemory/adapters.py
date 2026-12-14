"""Adapters: iter_records(path) -> dict iterator. Read files/DB directly, read-only."""
import json, re, sqlite3
from pathlib import Path

def _ro(path):
    c = sqlite3.connect(f"file:{path}?mode=ro", uri=True); c.row_factory = sqlite3.Row; return c

def _j(s):  # JSON-ish text column -> readable text
    try: v = json.loads(s or "")
    except ValueError: return s or ""
    return " ".join(f"{k}: {x}" for k, x in v.items()) if isinstance(v, dict) else json.dumps(v, ensure_ascii=False) if v else ""

def labook(path):
    """LaBook user DB (path or open sqlite3 connection with row_factory=Row): entries, samples, grids(+grid_boxes)."""
    c = path if isinstance(path, sqlite3.Connection) else _ro(path)
    for r in c.execute("SELECT * FROM entries"):
        body = " ".join([r["notes"] or "", _j(r["activities"]), _j(r["protocol_deviations"]), _j(r["protocol_details"]),
                         f"software: {r['software'] or ''} conductors: {r['conductors'] or ''}"])
        yield dict(kind="entry", title=r["title"], body=body, ts=r["entry_date"], path=r["storage_path"] or "",
                   meta=dict(id=r["id"], experiment_id=r["experiment_id"]))
    for r in c.execute("SELECT * FROM samples"):
        yield dict(kind="sample", title=r["name"], body=f"{r['sample_type']} {r['storage_location']} {r['status']} {r['notes']}",
                   ts=r["created_at"], meta=dict(id=r["id"]))
    for r in c.execute("SELECT g.*, b.box_name, b.puck_name FROM grids g LEFT JOIN grid_boxes b ON b.id=g.box_id"):
        yield dict(kind="grid", title=f"{r['box_name']} slot {r['slot']} {r['sample_name']}",
                   body=" ".join(str(r[k] or "") for k in ("grid_type", "glow_discharge", "freezing_instrument", "freezing_settings", "comments", "data_name")),
                   ts=r["acquisition_date"] or r["updated_at"], path=r["data_location"] or "", meta=dict(id=r["id"], discarded=r["discarded"]))

def _star_loop(text, block):
    """Rows of the first loop in `data_<block>` as dicts. ponytail: simple whitespace STAR, no quoted values."""
    m = re.search(rf"^data_{block}\s*$(.*?)(?=^data_|\Z)", text, re.S | re.M)
    if not m: return
    cols, rows = [], []
    for ln in m.group(1).splitlines():
        ln = ln.strip()
        if ln.startswith("_"): cols.append(ln.split()[0].lstrip("_"))
        elif ln and not ln.startswith(("#", "loop_")) and cols: rows.append(dict(zip(cols, ln.split())))
    yield from rows

def reliontree(path):
    """RELION project dir: default_pipeline.star jobs + .reliontree/annotations/*.json."""
    p = Path(path); notes = {}
    for f in sorted((p / ".reliontree" / "annotations").glob("*.json")):
        try: d = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError): continue
        for job, es in (d.items() if isinstance(d, dict) else []):
            for e in es if isinstance(es, list) else []:
                if isinstance(e, dict) and e.get("label"):
                    notes.setdefault(job.rstrip("/"), []).append(f"[{e.get('level','info')}] {e['label']} {e.get('detail','')}")
    star = p / "default_pipeline.star"
    jobs = list(_star_loop(star.read_text(errors="replace"), "pipeline_processes")) if star.exists() else []
    seen = set()
    for r in jobs:
        name = r.get("rlnPipeLineProcessName", "").rstrip("/"); seen.add(name)
        yield dict(kind="job", title=f"{name} {'' if r.get('rlnPipeLineProcessAlias','') == 'None' else r.get('rlnPipeLineProcessAlias','')}".strip(),
                   body=f"{r.get('rlnPipeLineProcessTypeLabel','')} {r.get('rlnPipeLineProcessStatusLabel','')} " + " ".join(notes.get(name, [])),
                   path=str(p / name), meta=dict(job=name))
    for name in notes.keys() - seen:  # annotations for jobs absent from the pipeline file
        yield dict(kind="job", title=name, body=" ".join(notes[name]), path=str(p / name), meta=dict(job=name))

ADAPTERS = {"labook": labook, "reliontree": reliontree}
