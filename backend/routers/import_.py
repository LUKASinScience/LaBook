from fastapi import APIRouter, HTTPException, UploadFile, File
from pathlib import Path
import json, shutil, sqlite3, tempfile
from models import *
from database import *
from database import _db_for

router = APIRouter()

# ── Import from external .db ──────────────────────────────────────────────────
@router.post("/api/import/preview")
async def import_preview(file: UploadFile = File(...)):
    tmp = Path(tempfile.gettempdir()) / f"import_{safe_filename(file.filename)}"
    with open(tmp, "wb") as f: shutil.copyfileobj(file.file, f)
    try:
        conn = sqlite3.connect(str(tmp))
        conn.row_factory = sqlite3.Row
        projects = []
        for p in conn.execute("SELECT * FROM projects").fetchall():
            pd = dict(p)
            entries = []
            for e in conn.execute("SELECT * FROM entries WHERE project_id=?", (p["id"],)).fetchall():
                ed = dict(e)
                ed["activities"] = json.loads(ed.get("activities") or "[]")
                entries.append(ed)
            pd["entries"] = entries
            projects.append(pd)
        conn.close()
        tmp.unlink(missing_ok=True)
        return {"projects": projects}
    except Exception as e:
        tmp.unlink(missing_ok=True)
        raise HTTPException(400, f"Cannot read database: {e}")

@router.post("/api/import/activities")
async def import_activities(body: dict):
    entry_id = body.get("entry_id")
    activities = body.get("activities", [])
    if not entry_id or not activities: raise HTTPException(400, "entry_id and activities required")
    db, _ = _db_for("entries", entry_id)
    row = db.execute("SELECT activities, locked_at FROM entries WHERE id=?", (entry_id,)).fetchone()
    if row["locked_at"]: raise HTTPException(423, "Entry is locked (signed off) and can no longer be changed")
    existing = json.loads(row["activities"] or "[]")
    existing.extend(activities)
    db.execute("UPDATE entries SET activities=? WHERE id=?", (json.dumps(existing), entry_id))
    db.commit()
    return {"ok": True, "added": len(activities)}
