from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _get_user_db_and_id

router = APIRouter()

# ── Projects ──────────────────────────────────────────────────────────────────
@router.get("/api/users/{username}/projects", response_model=list[ProjectOut])
def list_projects(username: str):
    db, uid = _get_user_db_and_id(username)
    return [dict(r) for r in db.execute(
        "SELECT * FROM projects WHERE user_id=? ORDER BY created_at DESC", (uid,)
    ).fetchall()]

@router.post("/api/users/{username}/projects", response_model=ProjectOut)
def create_project(username: str, p: ProjectCreate):
    db, uid = _get_user_db_and_id(username)
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO projects (user_id,name,description,color,notion_page_id,investigators,created_at) VALUES (?,?,?,?,?,?,?)",
        (uid, p.name, p.description, p.color, p.notion_page_id, p.investigators, now)
    )
    db.commit()
    return dict(db.execute("SELECT * FROM projects WHERE id=?", (cur.lastrowid,)).fetchone())

@router.put("/api/projects/{pid}", response_model=ProjectOut)
def update_project(pid: int, p: ProjectCreate):
    db, _ = _db_for("projects", pid)
    db.execute("UPDATE projects SET name=?,description=?,color=?,notion_page_id=?,investigators=? WHERE id=?",
               (p.name, p.description, p.color, p.notion_page_id, p.investigators, pid))
    db.commit()
    return dict(db.execute("SELECT * FROM projects WHERE id=?", (pid,)).fetchone())

@router.delete("/api/projects/{pid}")
def delete_project(pid: int):
    db, _ = _db_for("projects", pid)
    if db.execute("SELECT 1 FROM entries WHERE project_id=? AND locked_at IS NOT NULL AND locked_at!=''", (pid,)).fetchone():
        raise HTTPException(423, "Project has signed-off (locked) entries and cannot be deleted")
    for r in db.execute("SELECT id FROM entries WHERE project_id=?", (pid,)).fetchall():
        null_refs(db, "entries", r["id"])
    db.execute("DELETE FROM projects WHERE id=?", (pid,))
    db.commit()
    return {"ok": True}
