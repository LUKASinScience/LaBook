from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import FileResponse, StreamingResponse
import json, io, shutil
from datetime import datetime
from models import *
from database import *
from database import _db_for_project, _db_for_entry
from pdf_export import generate_pdf

router = APIRouter()

def _assert_unlocked(db, eid: int):
    r = db.execute("SELECT locked_at FROM entries WHERE id=?", (eid,)).fetchone()
    if r and r["locked_at"]:
        raise HTTPException(423, "Entry is locked (signed off) and can no longer be changed")

# ── Entries ───────────────────────────────────────────────────────────────────
def _row(r):
    e = dict(r)
    e["activities"]          = json.loads(e.get("activities")          or "[]")
    e["attachments"]         = json.loads(e.get("attachments")         or "[]")
    e["paper_ids"]           = json.loads(e.get("paper_ids")           or "[]")
    e["protocol_ids"]        = json.loads(e.get("protocol_ids")        or "[]")
    e["protocol_deviations"] = json.loads(e.get("protocol_deviations") or "{}")
    e["protocol_details"]    = json.loads(e.get("protocol_details")    or "{}")
    return e

@router.get("/api/projects/{pid}/entries", response_model=list[EntryOut])
def list_entries(pid: int):
    db, _ = _db_for_project(pid)
    return [_row(r) for r in db.execute(
        "SELECT * FROM entries WHERE project_id=? ORDER BY entry_date DESC,created_at DESC", (pid,)
    ).fetchall()]

@router.get("/api/entries/{eid}", response_model=EntryOut)
def get_entry(eid: int):
    db, _ = _db_for_entry(eid)
    row = db.execute("SELECT * FROM entries WHERE id=?", (eid,)).fetchone()
    if not row: raise HTTPException(404)
    return _row(row)

@router.post("/api/projects/{pid}/entries", response_model=EntryOut)
def create_entry(pid: int, entry: EntryCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO entries
        (project_id,title,entry_date,experiment_id,conductors,supervisor,
         storage_path,software,notes,activities,attachments,paper_ids,
         protocol_ids,protocol_deviations,protocol_details,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (pid, entry.title, entry.entry_date, entry.experiment_id, entry.conductors,
         entry.supervisor, entry.storage_path, entry.software, entry.notes,
         json.dumps(entry.activities), json.dumps([]), json.dumps(entry.paper_ids),
         json.dumps(entry.protocol_ids), json.dumps(entry.protocol_deviations),
         json.dumps(entry.protocol_details), now, now))
    db.commit()
    return get_entry(int(cur.lastrowid))

@router.put("/api/entries/{eid}", response_model=EntryOut)
def update_entry(eid: int, entry: EntryCreate):
    db, _ = _db_for_entry(eid)
    _assert_unlocked(db, eid)
    cur = db.execute("SELECT updated_at FROM entries WHERE id=?", (eid,)).fetchone()["updated_at"]
    if entry.updated_at and entry.updated_at != cur:
        raise HTTPException(409, "This entry was changed elsewhere since you opened it. Reload it and redo your edit.")
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE entries SET title=?,entry_date=?,experiment_id=?,conductors=?,
        supervisor=?,storage_path=?,software=?,notes=?,activities=?,paper_ids=?,
        protocol_ids=?,protocol_deviations=?,protocol_details=?,updated_at=? WHERE id=?""",
        (entry.title, entry.entry_date, entry.experiment_id, entry.conductors,
         entry.supervisor, entry.storage_path, entry.software, entry.notes,
         json.dumps(entry.activities), json.dumps(entry.paper_ids),
         json.dumps(entry.protocol_ids), json.dumps(entry.protocol_deviations),
         json.dumps(entry.protocol_details), now, eid))
    db.commit()
    return get_entry(eid)

@router.delete("/api/entries/{eid}")
def delete_entry(eid: int):
    db, _ = _db_for_entry(eid)
    _assert_unlocked(db, eid)
    null_refs(db, "entries", eid)
    db.execute("DELETE FROM entries WHERE id=?", (eid,))
    db.commit()
    return {"ok": True}

# ── Attachments ───────────────────────────────────────────────────────────────
def _get_upload_dir_for_entry(eid: int):
    _, username = _db_for_entry(eid)
    return get_upload_dir(username) / str(eid), username

@router.post("/api/entries/{eid}/attachments")
async def upload_attachment(eid: int, file: UploadFile = File(...)):
    _assert_unlocked(_db_for_entry(eid)[0], eid)
    upload_path, username = _get_upload_dir_for_entry(eid)
    upload_path.mkdir(parents=True, exist_ok=True)
    safe = safe_filename(file.filename)
    dest = upload_path / _free_name(upload_path, safe)
    with open(dest, "wb") as f: shutil.copyfileobj(file.file, f)
    att = {"name": file.filename if dest.name == safe else dest.name, "path": str(dest),
           "size": dest.stat().st_size, "type": file.content_type or "application/octet-stream"}
    db = get_db(username)
    row = db.execute("SELECT attachments FROM entries WHERE id=?", (eid,)).fetchone()
    atts = json.loads(row["attachments"] or "[]")
    atts.append(att)
    db.execute("UPDATE entries SET attachments=? WHERE id=?", (json.dumps(atts), eid))
    db.commit()
    return att

@router.delete("/api/entries/{eid}/attachments/{fname}")
def delete_attachment(eid: int, fname: str):
    db, username = _db_for_entry(eid)
    _assert_unlocked(db, eid)
    row = db.execute("SELECT attachments FROM entries WHERE id=?", (eid,)).fetchone()
    atts = [a for a in json.loads(row["attachments"] or "[]") if a["name"] != fname]
    db.execute("UPDATE entries SET attachments=? WHERE id=?", (json.dumps(atts), eid))
    db.commit()
    p = get_upload_dir(username) / str(eid) / safe_filename(fname)
    if p.exists(): p.unlink()
    return {"ok": True}

@router.get("/api/entries/{eid}/attachments/{fname}")
def download_attachment(eid: int, fname: str):
    upload_path, _ = _get_upload_dir_for_entry(eid)
    p = upload_path / safe_filename(fname)
    if not p.exists(): raise HTTPException(404)
    return FileResponse(str(p), filename=fname)

# ── Move an activity to another experiment ────────────────────────────────────
JOB_TAGS = {"job-script", "job-log", "job-output"}

def _free_name(folder, name: str) -> str:
    """name, or name_2, name_3 ... if a file with that name already exists."""
    stem, dot, ext = name.rpartition(".")
    stem, ext = (stem, "." + ext) if dot else (name, "")
    n, cand = 2, name
    while (folder / cand).exists():
        cand = f"{stem}_{n}{ext}"; n += 1
    return cand

@router.post("/api/entries/{eid}/activities/{idx}/move")
def move_activity(eid: int, idx: int, body: ActivityMove):
    """Move one activity (with its files) from this experiment to another one of the same user."""
    if body.target_id == eid:
        raise HTTPException(400, "Choose a different experiment")
    db, user = _db_for_entry(eid)
    tdb, tuser = _db_for_entry(body.target_id)
    if user != tuser:
        raise HTTPException(400, "Experiments belong to different users")
    _assert_unlocked(db, eid); _assert_unlocked(db, body.target_id)
    src = _row(db.execute("SELECT * FROM entries WHERE id=?", (eid,)).fetchone())
    dst = _row(db.execute("SELECT * FROM entries WHERE id=?", (body.target_id,)).fetchone())
    if not 0 <= idx < len(src["activities"]):
        raise HTTPException(404, "No such activity")
    act = src["activities"].pop(idx)
    up = get_upload_dir(user)
    moved_bundles = set()
    for f in act.get("files") or []:
        if f.get("tag") in JOB_TAGS:
            b = f.get("bundle_id")
            if not b or b in moved_bundles: continue
            moved_bundles.add(b)
            a = get_vault_dir(user, src["project_id"]) / "entries" / str(eid) / "jobs" / b
            d = get_vault_dir(user, dst["project_id"]) / "entries" / str(body.target_id) / "jobs" / b
            if a.exists() and not d.exists():
                d.parent.mkdir(parents=True, exist_ok=True); shutil.move(str(a), str(d))
        else:
            a = up / str(eid) / safe_filename(f["name"])
            if not a.exists(): continue
            (up / str(body.target_id)).mkdir(parents=True, exist_ok=True)
            newname = _free_name(up / str(body.target_id), a.name)
            shutil.move(str(a), str(up / str(body.target_id) / newname))
            att = next((x for x in src["attachments"] if x["name"] == f["name"]), None)
            src["attachments"] = [x for x in src["attachments"] if x is not att]
            dst["attachments"].append({**(att or {"size": 0, "type": ""}), "name": newname, "path": str(up / str(body.target_id) / newname)})
            f["name"] = newname
    dst["activities"].append(act)
    now = datetime.utcnow().isoformat()
    for e in (src, dst):
        db.execute("UPDATE entries SET activities=?, attachments=?, updated_at=? WHERE id=?",
                   (json.dumps(e["activities"]), json.dumps(e["attachments"]), now, e["id"]))
    db.commit()
    return {"source": get_entry(eid), "target": get_entry(body.target_id)}

# ── PDF export ────────────────────────────────────────────────────────────────
@router.get("/api/entries/{eid}/pdf")
def export_pdf(eid: int):
    db, _ = _db_for_entry(eid)
    row = db.execute(
        "SELECT e.*,p.name as project_name FROM entries e JOIN projects p ON e.project_id=p.id WHERE e.id=?",
        (eid,)
    ).fetchone()
    if not row: raise HTTPException(404)
    entry = _row(row)
    pdf = generate_pdf(entry)
    fn = f"LaBook_{entry['entry_date']}_{entry['title'][:30].replace(' ','_')}.pdf"
    return StreamingResponse(io.BytesIO(pdf), media_type="application/pdf",
                             headers={"Content-Disposition": content_disposition("attachment", fn)})
