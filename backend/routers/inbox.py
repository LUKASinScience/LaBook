"""Quick capture (phone): text/photo/audio parked in an inbox, later filed into an entry."""
import os, re, shutil, uuid
from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel
from database import get_upload_dir, _db_for_project
from routers.entries import _assert_unlocked
from routers.booking import _db_for_row

router = APIRouter()
MAX_BYTES = 25 * 1024 * 1024
KINDS = {  # extension allowlist per kind
    "image": {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"},
    "audio": {".m4a", ".mp3", ".wav", ".ogg", ".webm", ".aac", ".mp4", ".oga"},
}


def _safe(name: str) -> str:
    n = re.sub(r"[^A-Za-z0-9._-]+", "_", os.path.basename((name or "").replace("\\", "/"))).strip("._")
    return n or "file"


class TextBody(BaseModel):
    text: str


@router.get("/api/projects/{pid}/inbox")
def list_inbox(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM inbox_items WHERE project_id=? AND entry_id IS NULL ORDER BY id DESC", (pid,))]

@router.post("/api/projects/{pid}/inbox/text")
def add_text(pid: int, b: TextBody):
    if not b.text.strip(): raise HTTPException(400, "text required")
    db, _ = _db_for_project(pid)
    cur = db.execute("INSERT INTO inbox_items (project_id,kind,text,created_at) VALUES (?,?,?,?)",
                     (pid, "text", b.text.strip(), datetime.utcnow().isoformat()))
    db.commit()
    return dict(db.execute("SELECT * FROM inbox_items WHERE id=?", (cur.lastrowid,)).fetchone())

@router.post("/api/projects/{pid}/inbox/upload")
async def add_file(pid: int, file: UploadFile = File(...), text: str = Form("")):
    db, username = _db_for_project(pid)
    name = _safe(file.filename)
    ext = Path(name).suffix.lower()
    kind = next((k for k, exts in KINDS.items() if ext in exts), None)
    if not kind: raise HTTPException(415, "Unsupported file type (images and audio only)")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES: raise HTTPException(413, "File too large (max 25 MB)")
    d = get_upload_dir(username) / "inbox"
    d.mkdir(parents=True, exist_ok=True)
    stored = f"{uuid.uuid4().hex[:8]}_{name}"
    (d / stored).write_bytes(data)
    cur = db.execute("INSERT INTO inbox_items (project_id,kind,text,filename,created_at) VALUES (?,?,?,?,?)",
                     (pid, kind, text.strip(), stored, datetime.utcnow().isoformat()))
    db.commit()
    return dict(db.execute("SELECT * FROM inbox_items WHERE id=?", (cur.lastrowid,)).fetchone())

def _item(iid):
    db, user = _db_for_row("inbox_items", iid)
    return db, user, dict(db.execute("SELECT * FROM inbox_items WHERE id=?", (iid,)).fetchone())

@router.get("/api/inbox/{iid}/file")
def get_file(iid: int):
    db, user, it = _item(iid)
    p = get_upload_dir(user) / "inbox" / it["filename"]
    if not it["filename"] or not p.exists(): raise HTTPException(404)
    return FileResponse(str(p))

@router.delete("/api/inbox/{iid}")
def delete_item(iid: int):
    db, user, it = _item(iid)
    if it["filename"]:
        p = get_upload_dir(user) / "inbox" / it["filename"]
        if p.exists(): p.unlink()
    db.execute("DELETE FROM inbox_items WHERE id=?", (iid,))
    db.commit()
    return {"ok": True}

class AssignBody(BaseModel):
    entry_id: int

@router.post("/api/inbox/{iid}/assign")
def assign(iid: int, b: AssignBody):
    import json, mimetypes
    db, user, it = _item(iid)
    if it["entry_id"]: raise HTTPException(409, "Already assigned")
    e = db.execute("SELECT * FROM entries WHERE id=? AND project_id=?", (b.entry_id, it["project_id"])).fetchone()
    if not e: raise HTTPException(404, "Entry not found in this project")
    _assert_unlocked(db, b.entry_id)  # 423
    if it["kind"] == "text":
        notes = (e["notes"] + "\n\n" if e["notes"] else "") + it["text"]
        db.execute("UPDATE entries SET notes=?, updated_at=? WHERE id=?", (notes, datetime.utcnow().isoformat(), b.entry_id))
    else:
        base = get_upload_dir(user)
        src = base / "inbox" / it["filename"]
        dest_dir = base / str(b.entry_id)  # same place/shape as entries.upload_attachment
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / it["filename"]
        shutil.move(str(src), dest)
        atts = json.loads(e["attachments"] or "[]")
        atts.append({"name": it["filename"], "path": str(dest), "size": dest.stat().st_size,
                     "type": mimetypes.guess_type(it["filename"])[0] or "application/octet-stream"})
        db.execute("UPDATE entries SET attachments=?, updated_at=? WHERE id=?",
                   (json.dumps(atts), datetime.utcnow().isoformat(), b.entry_id))
        if it["text"]:  # keep the caption as a note too
            db.execute("UPDATE entries SET notes=? WHERE id=?",
                       ((e["notes"] + "\n\n" if e["notes"] else "") + it["text"], b.entry_id))
    db.execute("UPDATE inbox_items SET entry_id=? WHERE id=?", (b.entry_id, iid))
    db.commit()
    return {"ok": True, "entry_id": b.entry_id}
