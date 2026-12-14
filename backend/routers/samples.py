from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

# ── Samples ──────────────────────────────────────────────────────────────────
def _db_for_sample(sid: int):
    return _db_for("samples", sid)

@router.get("/api/projects/{pid}/samples", response_model=list[SampleOut])
def list_samples(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM samples WHERE project_id=? ORDER BY updated_at DESC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/samples", response_model=SampleOut)
def create_sample(pid: int, s: SampleCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO samples
        (project_id,parent_sample_id,name,sample_type,storage_location,status,source_entry_id,expiry_date,notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
        (pid, s.parent_sample_id, s.name, s.sample_type, s.storage_location, s.status, s.source_entry_id, s.expiry_date, s.notes, now, now))
    db.commit()
    row = db.execute("SELECT * FROM samples WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/samples/{sid}", response_model=SampleOut)
def update_sample(sid: int, s: SampleCreate):
    db, _ = _db_for_sample(sid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE samples SET parent_sample_id=?,name=?,sample_type=?,storage_location=?,status=?,
        source_entry_id=?,expiry_date=?,notes=?,updated_at=? WHERE id=?""",
        (s.parent_sample_id, s.name, s.sample_type, s.storage_location, s.status, s.source_entry_id, s.expiry_date, s.notes, now, sid))
    db.commit()
    row = db.execute("SELECT * FROM samples WHERE id=?", (sid,)).fetchone()
    return dict(row)

@router.delete("/api/samples/{sid}")
def delete_sample(sid: int):
    db, _ = _db_for_sample(sid)
    null_refs(db, "samples", sid)
    db.execute("DELETE FROM samples WHERE id=?", (sid,))
    db.commit()
    return {"ok": True}
