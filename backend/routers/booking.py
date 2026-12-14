"""Equipment booking: resources + time slots, overlapping bookings on one resource -> 409."""
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db, get_all_known_users
from database import _db_for_project
from database import _db_for

router = APIRouter()


def _db_for_row(table: str, rid: int):
    return _db_for(table, rid, f"{table} {rid} not found")


def _t(s: str) -> datetime:
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        raise HTTPException(400, f"Invalid ISO timestamp: {s!r}")
    # compare naive local-style stamps and aware ones on one scale
    return d.astimezone(timezone.utc).replace(tzinfo=None) if d.tzinfo else d


class ResourceBody(BaseModel):
    name: str
    notes: str = ""

class BookingBody(BaseModel):
    resource_id: int
    start: str
    end: str
    title: str = ""
    entry_id: int | None = None


@router.get("/api/projects/{pid}/resources")
def list_resources(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute("SELECT * FROM resources WHERE project_id=? ORDER BY name", (pid,))]

@router.post("/api/projects/{pid}/resources")
def create_resource(pid: int, b: ResourceBody):
    if not b.name.strip(): raise HTTPException(400, "name required")
    db, _ = _db_for_project(pid)
    cur = db.execute("INSERT INTO resources (project_id,name,notes) VALUES (?,?,?)", (pid, b.name.strip(), b.notes))
    db.commit()
    return dict(db.execute("SELECT * FROM resources WHERE id=?", (cur.lastrowid,)).fetchone())

@router.put("/api/resources/{rid}")
def update_resource(rid: int, b: ResourceBody):
    if not b.name.strip(): raise HTTPException(400, "name required")
    db, _ = _db_for_row("resources", rid)
    db.execute("UPDATE resources SET name=?, notes=? WHERE id=?", (b.name.strip(), b.notes, rid))
    db.commit()
    return dict(db.execute("SELECT * FROM resources WHERE id=?", (rid,)).fetchone())

@router.delete("/api/resources/{rid}")
def delete_resource(rid: int):
    db, _ = _db_for_row("resources", rid)
    db.execute("DELETE FROM bookings WHERE resource_id=?", (rid,))  # don't rely on PRAGMA foreign_keys
    db.execute("DELETE FROM resources WHERE id=?", (rid,))
    db.commit()
    return {"ok": True}

@router.get("/api/projects/{pid}/bookings")
def list_bookings(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        'SELECT b.* FROM bookings b JOIN resources r ON r.id=b.resource_id WHERE r.project_id=? ORDER BY b.start', (pid,))]


def _check_and_get(db, b: BookingBody, skip_id: int | None):
    s, e = _t(b.start), _t(b.end)
    if e <= s: raise HTTPException(400, "end must be after start")
    if not db.execute("SELECT 1 FROM resources WHERE id=?", (b.resource_id,)).fetchone():
        raise HTTPException(404, "resource not found")
    for o in db.execute('SELECT * FROM bookings WHERE resource_id=? AND id IS NOT ?', (b.resource_id, skip_id)):
        # strict overlap; back-to-back (end == start) is allowed
        if _t(o["start"]) < e and s < _t(o["end"]):
            raise HTTPException(409, {"message": "Booking overlaps an existing one", "conflict": dict(o)})

@router.post("/api/bookings")
def create_booking(b: BookingBody):
    db, _ = _db_for_row("resources", b.resource_id)
    _check_and_get(db, b, None)
    cur = db.execute('INSERT INTO bookings (resource_id,start,"end",title,entry_id,created_at) VALUES (?,?,?,?,?,?)',
                     (b.resource_id, b.start, b.end, b.title, b.entry_id, datetime.utcnow().isoformat()))
    db.commit()
    return dict(db.execute("SELECT * FROM bookings WHERE id=?", (cur.lastrowid,)).fetchone())

@router.put("/api/bookings/{bid}")
def update_booking(bid: int, b: BookingBody):
    db, _ = _db_for_row("bookings", bid)
    _check_and_get(db, b, bid)
    db.execute('UPDATE bookings SET resource_id=?,start=?,"end"=?,title=?,entry_id=? WHERE id=?',
               (b.resource_id, b.start, b.end, b.title, b.entry_id, bid))
    db.commit()
    return dict(db.execute("SELECT * FROM bookings WHERE id=?", (bid,)).fetchone())

@router.delete("/api/bookings/{bid}")
def delete_booking(bid: int):
    db, _ = _db_for_row("bookings", bid)
    db.execute("DELETE FROM bookings WHERE id=?", (bid,))
    db.commit()
    return {"ok": True}
