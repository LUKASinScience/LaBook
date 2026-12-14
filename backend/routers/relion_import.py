"""Import a finished (or running) RELION job directory into the Cluster Log.

Reads only job.star, the EXIT marker files, note.txt and the newest *model.star
of the given job folder — nothing else on disk is touched."""
import re
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import _db_for_project

router = APIRouter()

MAX_BYTES = 2_000_000
SHOWN_OPTIONS = ["fn_img", "fn_ref", "fn_mask", "particle_diameter", "nr_classes",
                 "nr_iter", "angpix", "nr_mpi", "nr_threads", "gpu_ids"]
MARKERS = {"RELION_JOB_EXIT_SUCCESS": ("success", ""),
           "RELION_JOB_EXIT_FAILURE": ("failed", "failure"),
           "RELION_JOB_EXIT_ABORTED": ("failed", "aborted")}


def _read(p: Path) -> str:
    if p.stat().st_size > MAX_BYTES:
        raise HTTPException(413, f"{p.name} is larger than {MAX_BYTES // 1_000_000} MB")
    return p.read_text(errors="replace")


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def parse_relion_job(job_dir: Path) -> dict:
    """-> {tool, status, exit_info, started_at, finished_at, notes}"""
    star = job_dir / "job.star"
    if not star.is_file():
        raise HTTPException(400, "No job.star in this folder — pick a RELION job directory (e.g. Refine3D/job012)")
    text = _read(star)
    m = re.search(r"_rlnJobTypeLabel\s+(\S+)", text)
    tool = m.group(1) if m else job_dir.parent.name
    options = {}
    in_values = False
    for line in text.splitlines():
        if line.startswith("data_joboptions_values"):
            in_values = True
        elif in_values and line.strip() and not line.startswith(("loop_", "_rln", "#")):
            parts = line.split(None, 1)
            if len(parts) == 2:
                options[parts[0]] = parts[1].strip()

    status, exit_info, finished = "running", "", ""
    for name, (st, info) in MARKERS.items():
        marker = job_dir / name
        if marker.exists():
            status, exit_info, finished = st, info, _iso(marker.stat().st_mtime)
            break

    lines = [f"RELION {job_dir.parent.name}/{job_dir.name}"]
    lines += [f"{k} = {options[k]}" for k in SHOWN_OPTIONS if options.get(k)]
    models = sorted(job_dir.glob("run*_model.star"))
    if models:
        r = re.search(r"_rlnCurrentResolution\s+([\d.]+)", _read(models[-1]))
        if r:
            lines.append(f"resolution = {r.group(1)} Å ({models[-1].name})")
    note = job_dir / "note.txt"
    if note.is_file():
        cmd = next((l.strip() for l in _read(note).splitlines() if "relion_" in l), "")
        if cmd:
            lines.append("command: " + cmd[:300])
    return {"tool": f"relion.{tool.removeprefix('relion.')}", "status": status, "exit_info": exit_info,
            "started_at": _iso(star.stat().st_mtime), "finished_at": finished,
            "notes": "\n".join(lines)}


class RelionImport(BaseModel):
    path: str
    node_id: int | None = None
    entry_id: int | None = None


@router.post("/api/projects/{pid}/cluster-runs/import-relion")
def import_relion_job(pid: int, body: RelionImport):
    job_dir = Path(body.path).expanduser().resolve()
    if not job_dir.is_dir():
        raise HTTPException(400, "Folder not found")
    run = parse_relion_job(job_dir)
    run["notes"] += f"\n[relion:{job_dir}]"   # re-importing the same job updates this row
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    existing = db.execute("SELECT id FROM cluster_runs WHERE project_id=? AND notes LIKE ?",
                          (pid, f"%[relion:{job_dir}]%")).fetchone()
    if existing:
        db.execute("""UPDATE cluster_runs SET tool=?,status=?,exit_info=?,started_at=?,finished_at=?,notes=?
                      WHERE id=?""", (run["tool"], run["status"], run["exit_info"], run["started_at"],
                                      run["finished_at"], run["notes"], existing["id"]))
        rid = existing["id"]
    else:
        rid = db.execute("""INSERT INTO cluster_runs
            (project_id,tool,node_id,entry_id,started_at,finished_at,status,exit_info,notes,created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (pid, run["tool"], body.node_id, body.entry_id, run["started_at"], run["finished_at"],
             run["status"], run["exit_info"], run["notes"], now)).lastrowid
    db.commit()
    return dict(db.execute("SELECT * FROM cluster_runs WHERE id=?", (rid,)).fetchone())
