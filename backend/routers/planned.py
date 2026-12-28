from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse
import json
from datetime import datetime, date, timedelta
from models import *
from database import *
from database import _db_for
from database import _db_for_project
from routers.entries import get_entry

router = APIRouter()

# ── Planned Experiments ─────────────────────────────────────────────────────────
def _row_planned(r):
    e = dict(r)
    e["protocol_ids"] = json.loads(e.get("protocol_ids") or "[]")
    return e

def _db_for_planned(plid: int):
    return _db_for("planned_experiments", plid)

def _ics_escape(s: str) -> str:
    return (s or '').replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')

@router.get("/api/projects/{pid}/planned/export.ics", response_class=PlainTextResponse)
def export_planned_ics(pid: int):
    """One-way .ics feed for subscribing from Google Calendar/Outlook/Apple Calendar —
    round-trip import isn't worth building at single-lab scale, subscribing to this URL is."""
    db, _ = _db_for_project(pid)
    rows = [_row_planned(r) for r in db.execute(
        "SELECT * FROM planned_experiments WHERE project_id=? AND migrated_entry_id IS NULL ORDER BY planned_date ASC", (pid,)
    ).fetchall()]
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LaBook//Planned Experiments//EN", "CALSCALE:GREGORIAN"]
    for p in rows:
        dtstart = p["planned_date"].replace('-', '')
        lines += [
            "BEGIN:VEVENT",
            f"UID:planned-{p['id']}@labook",
            f"DTSTAMP:{datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')}",
            f"DTSTART;VALUE=DATE:{dtstart}",
            f"SUMMARY:{_ics_escape(p['title'])}",
            f"DESCRIPTION:{_ics_escape(p['notes'])}",
            f"STATUS:{'CONFIRMED' if p['status'] == 'done' else 'TENTATIVE'}",
            "END:VEVENT",
        ]
    # planned activities inside entries — the main planning source; placeholders above are legacy, unmigrated ones
    for e in db.execute("SELECT id,title,entry_date,activities FROM entries WHERE project_id=?", (pid,)).fetchall():
        for i, a in enumerate(json.loads(e["activities"] or "[]")):
            if a.get("status") != "planned": continue
            lines += [
                "BEGIN:VEVENT",
                f"UID:activity-{e['id']}-{i}@labook",
                f"DTSTAMP:{datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')}",
                f"DTSTART;VALUE=DATE:{(a.get('date') or e['entry_date']).replace('-', '')}",
                f"SUMMARY:{_ics_escape((a.get('type') or 'Activity') + ' (' + e['title'] + ')')}",
                f"DESCRIPTION:{_ics_escape((a.get('details') or {}).get('Notes', ''))}",
                "STATUS:TENTATIVE",
                "END:VEVENT",
            ]
    lines.append("END:VCALENDAR")
    return PlainTextResponse("\r\n".join(lines), media_type="text/calendar",
        headers={'Content-Disposition': 'inline; filename="labook-planned.ics"'})

@router.get("/api/projects/{pid}/planned", response_model=list[PlannedOut])
def list_planned(pid: int):
    db, _ = _db_for_project(pid)
    return [_row_planned(r) for r in db.execute(
        "SELECT * FROM planned_experiments WHERE project_id=? AND migrated_entry_id IS NULL ORDER BY planned_date ASC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/planned", response_model=PlannedOut)
def create_planned(pid: int, p: PlannedCreate):
    db, _ = _db_for_project(pid)
    if p.repeat_every_days and p.repeat_count:
        try: date.fromisoformat(p.planned_date)
        except ValueError: raise HTTPException(422, "A repeating experiment needs a date like 2026-12-31")
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO planned_experiments
        (project_id,title,planned_date,notes,protocol_ids,cell_line_id,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?)""",
        (pid, p.title, p.planned_date, p.notes, json.dumps(p.protocol_ids), p.cell_line_id, 'planned', now, now))
    first_id = cur.lastrowid
    if p.repeat_every_days and p.repeat_count:
        base = date.fromisoformat(p.planned_date)
        for k in range(1, min(p.repeat_count, 52) + 1):
            d = (base + timedelta(days=p.repeat_every_days * k)).isoformat()
            db.execute("""INSERT INTO planned_experiments
                (project_id,title,planned_date,notes,protocol_ids,cell_line_id,status,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?)""",
                (pid, p.title, d, p.notes, json.dumps(p.protocol_ids), p.cell_line_id, 'planned', now, now))
    db.commit()
    row = db.execute("SELECT * FROM planned_experiments WHERE id=?", (first_id,)).fetchone()
    return _row_planned(row)

@router.put("/api/planned/{plid}", response_model=PlannedOut)
def update_planned(plid: int, p: PlannedCreate):
    db, _ = _db_for_planned(plid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE planned_experiments SET title=?,planned_date=?,notes=?,protocol_ids=?,cell_line_id=?,updated_at=?
        WHERE id=?""", (p.title, p.planned_date, p.notes, json.dumps(p.protocol_ids), p.cell_line_id, now, plid))
    db.commit()
    row = db.execute("SELECT * FROM planned_experiments WHERE id=?", (plid,)).fetchone()
    return _row_planned(row)

@router.delete("/api/planned/{plid}")
def delete_planned(plid: int):
    db, _ = _db_for_planned(plid)
    db.execute("DELETE FROM planned_experiments WHERE id=?", (plid,))
    db.commit()
    return {"ok": True}

@router.post("/api/planned/{plid}/convert", response_model=EntryOut)
def convert_planned(plid: int):
    db, _ = _db_for_planned(plid)
    row = db.execute("SELECT * FROM planned_experiments WHERE id=?", (plid,)).fetchone()
    if not row: raise HTTPException(404)
    p = _row_planned(row)
    if p["status"] == "done" and p["converted_entry_id"]:
        raise HTTPException(400, "Already converted")
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO entries
        (project_id,title,entry_date,experiment_id,conductors,supervisor,
         storage_path,software,notes,activities,attachments,paper_ids,
         protocol_ids,protocol_deviations,protocol_details,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (p["project_id"], p["title"], p["planned_date"], '', '', '',
         '', '', p["notes"], json.dumps([]), json.dumps([]), json.dumps([]),
         json.dumps(p["protocol_ids"]), json.dumps({}), json.dumps({}), now, now))
    db.commit()
    entry_id = int(cur.lastrowid)
    db.execute("UPDATE planned_experiments SET status='done',converted_entry_id=?,updated_at=? WHERE id=?",
               (entry_id, now, plid))
    db.commit()
    return get_entry(entry_id)
