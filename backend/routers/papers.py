from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()
MAX_METHODS = 200_000  # characters of pasted methods text per paper

# ── Papers ────────────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/papers", response_model=list[PaperOut])
def list_papers(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r, methods_text="", has_methods=bool(r["methods_text"])) for r in db.execute(  # long text: GET one paper for it
        "SELECT * FROM papers WHERE project_id=? ORDER BY created_at DESC", (pid,)
    ).fetchall()]


@router.get("/api/papers/{paper_id}", response_model=PaperOut)
def get_paper(paper_id: int):
    db, _ = _db_for("papers", paper_id)
    r = db.execute("SELECT * FROM papers WHERE id=?", (paper_id,)).fetchone()
    return dict(r, has_methods=bool(r["methods_text"]))

@router.post("/api/projects/{pid}/papers", response_model=PaperOut)
def create_paper(pid: int, paper: PaperCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO papers (project_id,title,authors,journal,year,doi,url,notes,methods_text,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        (pid, paper.title, paper.authors, paper.journal, paper.year, paper.doi, paper.url, paper.notes, paper.methods_text[:MAX_METHODS], now)
    )
    db.commit()
    return get_paper(cur.lastrowid)

@router.put("/api/papers/{paper_id}", response_model=PaperOut)
def update_paper(paper_id: int, paper: PaperCreate):
    db, _ = _db_for("papers", paper_id)
    db.execute("UPDATE papers SET title=?,authors=?,journal=?,year=?,doi=?,url=?,notes=? WHERE id=?",
               (paper.title, paper.authors, paper.journal, paper.year, paper.doi, paper.url, paper.notes, paper_id))
    if "methods_text" in paper.model_fields_set:  # an update that does not send it must not wipe it (the list leaves it out)
        db.execute("UPDATE papers SET methods_text=? WHERE id=?", (paper.methods_text[:MAX_METHODS], paper_id))
    db.commit()
    return get_paper(paper_id)

@router.delete("/api/papers/{paper_id}")
def delete_paper(paper_id: int):
    db, _ = _db_for("papers", paper_id)
    db.execute("DELETE FROM papers WHERE id=?", (paper_id,))
    db.commit()
    return {"ok": True}
