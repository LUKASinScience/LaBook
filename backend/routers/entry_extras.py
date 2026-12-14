"""Entry status workflow, sign-off (lock + SHA-256) and [[wiki-style]] links."""
import hashlib, json, re
from datetime import datetime
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import _db_for_entry
from database import get_db, get_all_known_users
from routers.entries import _row, _assert_unlocked, get_entry
from routers.samples import _db_for_sample
from database import _db_for

router = APIRouter()

STATUSES = ["", "planned", "running", "analysed", "discarded"]
# Everything a reader would cite; excludes bookkeeping (updated_at, status, the hash itself).
CONTENT = ["title", "entry_date", "experiment_id", "conductors", "supervisor", "storage_path",
           "software", "notes", "activities", "attachments", "paper_ids", "protocol_ids",
           "protocol_deviations", "protocol_details"]


def _hash(entry: dict) -> str:
    blob = json.dumps({k: entry[k] for k in CONTENT}, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(blob.encode()).hexdigest()


def _entry(eid: int):
    db, _ = _db_for_entry(eid)
    return db, _row(db.execute("SELECT * FROM entries WHERE id=?", (eid,)).fetchone())


class StatusBody(BaseModel):
    status: str


@router.put("/api/entries/{eid}/status")
def set_status(eid: int, body: StatusBody):
    if body.status not in STATUSES:
        raise HTTPException(400, f"status must be one of {STATUSES[1:]} or empty")
    db, _ = _entry(eid)
    _assert_unlocked(db, eid)
    db.execute("UPDATE entries SET status=?, updated_at=? WHERE id=?",
               (body.status, datetime.utcnow().isoformat(), eid))
    db.commit()
    return {"status": body.status}


@router.post("/api/entries/{eid}/lock")
def lock_entry(eid: int):
    """Sign off: freeze the entry and store a hash of its content. Not reversible on purpose."""
    db, e = _entry(eid)
    if e["locked_at"]:
        raise HTTPException(409, "Entry is already locked")
    h, now = _hash(e), datetime.utcnow().isoformat()
    db.execute("UPDATE entries SET locked_at=?, locked_hash=? WHERE id=?", (now, h, eid))
    db.commit()
    return {"locked_at": now, "locked_hash": h}


@router.get("/api/entries/{eid}/verify")
def verify_entry(eid: int):
    _, e = _entry(eid)
    if not e["locked_at"]:
        raise HTTPException(400, "Entry is not locked")
    cur = _hash(e)
    return {"ok": cur == e["locked_hash"], "locked_at": e["locked_at"],
            "locked_hash": e["locked_hash"], "current_hash": cur}


def _text(e: dict) -> str:
    return e["notes"] + " " + json.dumps(e["activities"], ensure_ascii=False)


@router.get("/api/entries/{eid}/links")
def entry_links(eid: int):
    """Outgoing [[Name]] references (entry > sample > protocol) and entries that reference this one."""
    db, e = _entry(eid)
    others = [_row(r) for r in db.execute(
        "SELECT * FROM entries WHERE project_id=? AND id!=?", (e["project_id"], eid)).fetchall()]
    # setdefault + insertion order: earlier kinds win on equal names
    names = {}
    for kind, rows in (("entry", [(o["id"], o["title"]) for o in others]),
                       ("sample", [(r["id"], r["name"]) for r in db.execute(
                           "SELECT id,name FROM samples WHERE project_id=?", (e["project_id"],))]),
                       ("protocol", [(r["id"], r["title"]) for r in db.execute("SELECT id,title FROM protocols")])):
        for i, n in rows:
            names.setdefault(n.strip().lower(), (kind, i))
    outgoing = []
    for t in dict.fromkeys(re.findall(r"\[\[([^\[\]]+)\]\]", _text(e))):
        kind, i = names.get(t.strip().lower(), (None, None))
        outgoing.append({"title": t, "id": i, "kind": kind})
    me = f"[[{e['title'].strip().lower()}]]"
    backlinks = [{"id": o["id"], "title": o["title"], "entry_date": o["entry_date"]}
                 for o in others if me in _text(o).lower()]
    return {"outgoing": outgoing, "backlinks": backlinks}


def _mentions(db, where: str, args: tuple, name: str):
    me = f"[[{name.strip().lower()}]]"
    return [{"id": o["id"], "title": o["title"], "entry_date": o["entry_date"]}
            for o in map(_row, db.execute(f"SELECT * FROM entries WHERE {where}", args)) if me in _text(o).lower()]


@router.get("/api/samples/{sid}/mentions")
def sample_mentions(sid: int):
    """Entries of the sample's project that mention it as [[Name]]."""
    db, _ = _db_for_sample(sid)
    s = db.execute("SELECT project_id,name FROM samples WHERE id=?", (sid,)).fetchone()
    return _mentions(db, "project_id=?", (s["project_id"],), s["name"])


@router.get("/api/protocols/{pid}/mentions")
def protocol_mentions(pid: int):
    """Entries of the owner that mention the protocol as [[Title]]."""
    db, _ = _db_for("protocols", pid)
    title = db.execute("SELECT title FROM protocols WHERE id=?", (pid,)).fetchone()["title"]
    return _mentions(db, "1=1", (), title)


@router.post("/api/entries/{eid}/duplicate")
def duplicate_entry(eid: int):
    """Entry as template: copy content, reset date/status/lock, drop attachments. Works on locked entries."""
    db, e = _entry(eid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO entries
        (project_id,title,entry_date,experiment_id,conductors,supervisor,storage_path,software,notes,
         activities,attachments,paper_ids,protocol_ids,protocol_deviations,protocol_details,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (e["project_id"], e["title"] + " (copy)", datetime.now().date().isoformat(), e["experiment_id"],
         e["conductors"], e["supervisor"], e["storage_path"], e["software"], e["notes"],
         json.dumps(e["activities"]), "[]", json.dumps(e["paper_ids"]), json.dumps(e["protocol_ids"]),
         json.dumps(e["protocol_deviations"]), json.dumps(e["protocol_details"]), "planned", now, now))
    db.commit()
    return get_entry(int(cur.lastrowid))
