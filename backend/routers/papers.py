from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

# ── Papers ────────────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/papers", response_model=list[PaperOut])
def list_papers(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM papers WHERE project_id=? ORDER BY created_at DESC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/papers", response_model=PaperOut)
def create_paper(pid: int, paper: PaperCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO papers (project_id,title,authors,journal,year,doi,url,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (pid, paper.title, paper.authors, paper.journal, paper.year, paper.doi, paper.url, paper.notes, now)
    )
    db.commit()
    return dict(db.execute("SELECT * FROM papers WHERE id=?", (cur.lastrowid,)).fetchone())

@router.put("/api/papers/{paper_id}", response_model=PaperOut)
def update_paper(paper_id: int, paper: PaperCreate):
    db, _ = _db_for("papers", paper_id)
    db.execute("UPDATE papers SET title=?,authors=?,journal=?,year=?,doi=?,url=?,notes=? WHERE id=?",
               (paper.title, paper.authors, paper.journal, paper.year, paper.doi, paper.url, paper.notes, paper_id))
    db.commit()
    return dict(db.execute("SELECT * FROM papers WHERE id=?", (paper_id,)).fetchone())

@router.delete("/api/papers/{paper_id}")
def delete_paper(paper_id: int):
    db, _ = _db_for("papers", paper_id)
    db.execute("DELETE FROM papers WHERE id=?", (paper_id,))
    db.commit()
    return {"ok": True}
