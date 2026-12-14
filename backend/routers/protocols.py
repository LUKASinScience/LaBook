import json
from fastapi import APIRouter, HTTPException, UploadFile, File
from pathlib import Path
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _get_user_db_and_id, _protocol_materials

router = APIRouter()

def _usage(db) -> dict:
    """protocol id -> entries using it (exact ids; LIKE '%1%' also matched 10, 11, 21)."""
    use = {}
    for r in db.execute("SELECT id,title,entry_date,protocol_ids FROM entries").fetchall():
        try: ids = json.loads(r["protocol_ids"] or "[]")
        except ValueError: continue
        for i in ids: use.setdefault(i, []).append(r)
    return use

# ── Protocols ─────────────────────────────────────────────────────────────────
@router.get("/api/users/{username}/protocols", response_model=list[ProtocolOut])
def list_protocols(username: str):
    db, uid = _get_user_db_and_id(username)
    protocols = [dict(r) for r in db.execute(
        "SELECT * FROM protocols WHERE user_id=? ORDER BY updated_at DESC", (uid,)
    ).fetchall()]
    # Add last_used info (safe — column may not exist in older DBs)
    use = _usage(db)
    for p in protocols:
        rows = use.get(p["id"], [])
        p["used_in_count"] = len(rows)
        p["last_used_date"] = max((r["entry_date"] for r in rows), default=None)
        p["used_in"] = [{"entry_id": r["id"], "title": r["title"], "date": r["entry_date"]} for r in rows]
        p["materials"] = _protocol_materials(db, p["id"])
    return protocols

@router.post("/api/users/{username}/protocols", response_model=ProtocolOut)
def create_protocol(username: str, p: ProtocolCreate):
    db, uid = _get_user_db_and_id(username)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""
        INSERT INTO protocols
        (user_id,title,activity_type,author,date,version,verified_by,verified_date,
         verification_note,tags,content,file_type,source_citation,source_url,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (uid, p.title, p.activity_type, p.author, p.date, p.version,
         p.verified_by, p.verified_date, p.verification_note,
         p.tags, p.content, p.file_type, p.source_citation, p.source_url, now, now)
    )
    db.commit()
    row = dict(db.execute("SELECT * FROM protocols WHERE id=?", (cur.lastrowid,)).fetchone())
    row["materials"] = []
    row["used_in"] = []
    return row

@router.put("/api/protocols/{pid}", response_model=ProtocolOut)
def update_protocol(pid: int, p: ProtocolCreate):
    db, _ = _db_for("protocols", pid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE protocols SET title=?,activity_type=?,author=?,date=?,
        version=?,verified_by=?,verified_date=?,verification_note=?,
        tags=?,content=?,file_type=?,source_citation=?,source_url=?,updated_at=? WHERE id=?""",
        (p.title, p.activity_type, p.author, p.date, p.version,
         p.verified_by, p.verified_date, p.verification_note,
         p.tags, p.content, p.file_type, p.source_citation, p.source_url, now, pid))
    db.commit()
    row = dict(db.execute("SELECT * FROM protocols WHERE id=?", (pid,)).fetchone())
    row["materials"] = _protocol_materials(db, pid)
    used_in_rows = _usage(db).get(pid, [])
    row["used_in"] = [{"entry_id": r["id"], "title": r["title"], "date": r["entry_date"]} for r in used_in_rows]
    return row

@router.delete("/api/protocols/{pid}")
def delete_protocol(pid: int):
    db, _ = _db_for("protocols", pid)
    null_refs(db, "protocols", pid)
    db.execute("DELETE FROM protocols WHERE id=?", (pid,))
    db.commit()
    return {"ok": True}

@router.post("/api/users/{username}/protocols/upload")
async def upload_protocol(username: str, file: UploadFile = File(...)):
    """Upload a .md or .pdf protocol file and parse frontmatter if .md"""
    db, uid = _get_user_db_and_id(username)
    content_bytes = await file.read()
    fname = file.filename or ""
    now = datetime.utcnow().isoformat()

    if fname.lower().endswith(".pdf"):
        # Store PDF as base64 reference — not parsed
        import base64
        b64 = base64.b64encode(content_bytes).decode()
        cur = db.execute("""INSERT INTO protocols
            (user_id,title,activity_type,author,date,version,verified_by,verified_date,
             verification_note,tags,content,file_type,created_at,updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (uid, fname.replace(".pdf",""), "", "", now[:10], 1,
             "", "", "", "", b64, "pdf", now, now))
        db.commit()
        return dict(db.execute("SELECT * FROM protocols WHERE id=?", (cur.lastrowid,)).fetchone())

    # Parse .md with YAML frontmatter
    text = content_bytes.decode("utf-8", errors="replace")
    meta = {"title": fname.replace(".md",""), "activity_type": "", "author": "",
            "date": "", "version": 1, "verified_by": "", "verified_date": "",
            "verification_note": "", "tags": ""}
    body = text

    if text.startswith("---"):
        parts = text.split("---", 2)
        if len(parts) >= 3:
            import re
            for line in parts[1].strip().splitlines():
                m = re.match(r"^(\w+):\s*(.+)$", line.strip())
                if m:
                    k, v = m.group(1), m.group(2).strip()
                    if k in meta:
                        meta[k] = int(v) if k == "version" and v.isdigit() else v
            body = parts[2].strip()

    cur = db.execute("""INSERT INTO protocols
        (user_id,title,activity_type,author,date,version,verified_by,verified_date,
         verification_note,tags,content,file_type,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (uid, meta["title"], meta["activity_type"], meta["author"], meta["date"],
         meta["version"], meta["verified_by"], meta["verified_date"],
         meta["verification_note"], meta["tags"], body, "md", now, now))
    db.commit()
    return dict(db.execute("SELECT * FROM protocols WHERE id=?", (cur.lastrowid,)).fetchone())


# ── Protocol folder sync ──────────────────────────────────────────────────────
@router.post("/api/users/{username}/protocols/sync-folder")
def sync_protocols_folder(username: str):
    import re, base64
    db, uid = _get_user_db_and_id(username)
    folder = get_protocols_dir(username)
    existing = {r["title"] for r in db.execute(
        "SELECT title FROM protocols WHERE user_id=?", (uid,)).fetchall()}
    imported = []
    # Also check the installation protocols/ folder (ships with LaBook)
    install_folder = Path(__file__).parent.parent / "protocols"
    all_folders = [folder]
    if install_folder.exists() and install_folder != folder:
        all_folders.append(install_folder)
    for f in sorted(f for fld in all_folders for f in fld.iterdir()):
        if not f.is_file(): continue
        ext = f.suffix.lower()
        if ext not in ('.md', '.pdf') or f.name.lower() == 'readme.md': continue  # README is documentation, not a protocol
        title = f.stem
        if title in existing: continue
        now = datetime.utcnow().isoformat()
        meta = {"title":title,"activity_type":"","author":"","date":"",
                "version":1,"verified_by":"","verified_date":"",
                "verification_note":"","tags":""}
        if ext == '.pdf':
            content = base64.b64encode(f.read_bytes()).decode()
            file_type = 'pdf'
        else:
            text = f.read_text(errors='replace')
            content = text
            file_type = 'md'
            if text.startswith("---"):
                parts = text.split("---", 2)
                if len(parts) >= 3:
                    for line in parts[1].strip().splitlines():
                        m = re.match(r"^(\w+):\s*(.+)$", line.strip())
                        if m:
                            k, v = m.group(1), m.group(2).strip()
                            if k in meta:
                                meta[k] = int(v) if k=="version" and v.isdigit() else v
                    content = parts[2].strip()
        sql = ("INSERT INTO protocols "
               "(user_id,title,activity_type,author,date,version,verified_by,verified_date,"
               "verification_note,tags,content,file_type,created_at,updated_at) "
               "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        db.execute(sql, (uid,meta["title"],meta["activity_type"],meta["author"],
            meta["date"],meta["version"],meta["verified_by"],meta["verified_date"],
            meta["verification_note"],meta["tags"],content,file_type,now,now))
        imported.append(title)
    db.commit()
    return {"imported": imported, "folder": str(folder)}

@router.get("/api/users/{username}/protocols/folder-path")
def get_protocols_folder_path(username: str):
    folder = get_protocols_dir(username)
    return {"path": str(folder)}

@router.get("/api/users/{username}/protocols/{pid}/pdf")
def get_protocol_pdf(username: str, pid: int):
    """Serve protocol PDF by username and ID."""
    import base64
    from fastapi.responses import Response
    db, uid = _get_user_db_and_id(username)
    row = db.execute("SELECT content, title FROM protocols WHERE id=? AND user_id=?",
                     (pid, uid)).fetchone()
    if not row or not row["content"]:
        raise HTTPException(status_code=404, detail="Protocol not found")
    try:
        pdf_bytes = base64.b64decode(row["content"])
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid PDF data: {e}")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": content_disposition("inline", f'{row["title"]}.pdf')}
    )

@router.get("/api/users/{username}/protocols/{pid}/materials", response_model=list[ProtocolMaterialItem])
def get_protocol_materials(username: str, pid: int):
    db, uid = _get_user_db_and_id(username)
    row = db.execute("SELECT id FROM protocols WHERE id=? AND user_id=?", (pid, uid)).fetchone()
    if not row: raise HTTPException(404)
    return _protocol_materials(db, pid)

@router.post("/api/users/{username}/protocols/{pid}/materials", response_model=list[ProtocolMaterialItem])
def save_protocol_materials(username: str, pid: int, body: ProtocolMaterialsIn):
    """Replaces the full materials list for a protocol."""
    db, uid = _get_user_db_and_id(username)
    row = db.execute("SELECT id FROM protocols WHERE id=? AND user_id=?", (pid, uid)).fetchone()
    if not row: raise HTTPException(404)
    db.execute("DELETE FROM protocol_materials WHERE protocol_id=?", (pid,))
    for item in body.items:
        if not item.name.strip():
            continue
        db.execute("""INSERT INTO protocol_materials
            (protocol_id,name,vendor,cat_number,size,quantity,storage,notes)
            VALUES (?,?,?,?,?,?,?,?)""",
            (pid, item.name.strip(), item.vendor, item.cat_number, item.size,
             item.quantity, item.storage, item.notes))
    db.commit()
    return _protocol_materials(db, pid)
