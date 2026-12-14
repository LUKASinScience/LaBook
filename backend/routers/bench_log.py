from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

def _db_for_log(lid: int):
    return _db_for("bench_log_entries", lid)

@router.get("/api/projects/{pid}/bench-log", response_model=list[BenchLogOut])
def list_bench_log(pid: int, entry_id: int | None = None):
    db, _ = _db_for_project(pid)
    if entry_id is not None:
        rows = db.execute("SELECT * FROM bench_log_entries WHERE project_id=? AND entry_id=? ORDER BY logged_at DESC, id DESC",
                           (pid, entry_id)).fetchall()
    else:
        rows = db.execute("SELECT * FROM bench_log_entries WHERE project_id=? ORDER BY logged_at DESC, id DESC", (pid,)).fetchall()
    return [dict(r) for r in rows]

@router.post("/api/projects/{pid}/bench-log", response_model=BenchLogOut)
def create_bench_log(pid: int, l: BenchLogCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO bench_log_entries (project_id,entry_id,protocol_id,sample_id,title,text,activity_type,logged_at,ended_at,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (pid, l.entry_id, l.protocol_id, l.sample_id, l.title, l.text, l.activity_type, l.logged_at or now, l.ended_at, now))
    db.commit()
    row = db.execute("SELECT * FROM bench_log_entries WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/bench-log/{lid}", response_model=BenchLogOut)
def update_bench_log(lid: int, l: BenchLogCreate):
    db, _ = _db_for_log(lid)
    db.execute("""UPDATE bench_log_entries SET entry_id=?,protocol_id=?,sample_id=?,title=?,text=?,activity_type=?,logged_at=?,ended_at=? WHERE id=?""",
               (l.entry_id, l.protocol_id, l.sample_id, l.title, l.text, l.activity_type, l.logged_at, l.ended_at, lid))
    db.commit()
    row = db.execute("SELECT * FROM bench_log_entries WHERE id=?", (lid,)).fetchone()
    return dict(row)

@router.delete("/api/bench-log/{lid}")
def delete_bench_log(lid: int):
    db, _ = _db_for_log(lid)
    db.execute("DELETE FROM bench_log_entries WHERE id=?", (lid,))
    db.commit()
    return {"ok": True}
