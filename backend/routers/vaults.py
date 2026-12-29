from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from pathlib import Path
import os, json, re, shutil, hashlib
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _get_user_db_and_id, _db_for_project

router = APIRouter()

# ── Vault bundles (per-project, e.g. compute job scripts/logs) ─────────────────
def _parse_sbatch_script(text: str) -> dict:
    out = {}
    m = re.search(r'--job-name[= ]([^\s]+)', text)
    if m: out['Job Name'] = m.group(1)
    m = re.search(r'--partition[= ]([^\s]+)', text)
    if m: out['Tool / Cluster'] = m.group(1)
    parts = []
    m = re.search(r'--nodes[= ](\d+)', text)
    if m: parts.append(f"{m.group(1)} node(s)")
    m = re.search(r'--cpus-per-task[= ](\d+)', text)
    if m: parts.append(f"{m.group(1)} CPU(s)")
    m = re.search(r'--gres[= ]gpu:(\S+)', text)
    if m: parts.append(f"GPU: {m.group(1)}")
    if parts: out['Nodes / CPUs / GPUs'] = ', '.join(parts)
    m = re.search(r'--time[= ](\S+)', text)
    if m: out['Runtime'] = m.group(1)
    return out

def _parse_job_log(text: str) -> dict:
    out = {}
    low = text.lower()
    if 'completed' in low or 'exit code 0' in low or 'exit status 0' in low:
        out['Status'] = 'Completed'
    elif 'failed' in low or 'error' in low or 'cancelled' in low:
        out['Status'] = 'Failed'
    return out

def _vault_files(vault_dir):
    """All bundle files currently in a vault, for the RO-Crate manifest."""
    jobs_root = vault_dir / "entries"
    if not jobs_root.exists(): return []
    files = []
    for eid_dir in jobs_root.iterdir():
        jobs_dir = eid_dir / "jobs"
        if not jobs_dir.exists(): continue
        for bundle_dir in jobs_dir.iterdir():
            for f in bundle_dir.iterdir():
                if f.is_file() or f.is_symlink():
                    files.append({"entry_id": eid_dir.name, "bundle_id": bundle_dir.name, "name": f.name})
    return files

def _write_vault_metadata(username: str, project_id: int):
    """Writes an RO-Crate-shaped ro-crate-metadata.json for this project's vault."""
    db = get_db(username)
    row = db.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
    if not row: return
    vault = get_vault_dir(username, project_id)
    root_id = "./"
    graph = [
        {"@id": "ro-crate-metadata.json", "@type": "CreativeWork",
         "conformsTo": {"@id": "https://w3id.org/ro/crate/1.1"},
         "about": {"@id": root_id}},
        {"@id": root_id, "@type": "Dataset",
         "name": row["name"], "identifier": str(project_id),
         "dateCreated": row["created_at"],
         "creator": row["investigators"] or "",
         "hasPart": []},
    ]
    for f in _vault_files(vault):
        file_id = f"entries/{f['entry_id']}/jobs/{f['bundle_id']}/{f['name']}"
        graph.append({
            "@id": file_id, "@type": "File", "name": f["name"],
            "contentUrl": f"/api/entries/{f['entry_id']}/jobs/{f['bundle_id']}/{f['name']}",
        })
        graph[1]["hasPart"].append({"@id": file_id})
    manifest = {"@context": "https://w3id.org/ro/crate/1.1/context", "@graph": graph}
    (vault / "ro-crate-metadata.json").write_text(json.dumps(manifest, indent=2))

def _dir_size_bytes(path) -> int:
    """Real disk usage under path. Symlinks (bundle files pointing at
    content-addressable blobs) are skipped so dedup'd files aren't double
    counted — the underlying blob is counted once when os.walk reaches it."""
    total = 0
    if not path.exists(): return 0
    for root, dirs, filenames in os.walk(path):
        for fn in filenames:
            fp = Path(root) / fn
            if fp.is_symlink(): continue
            try: total += fp.stat().st_size
            except OSError: continue
    return total

def _ensure_default_vault(db, pid: int):
    """Every project gets exactly one is_default=1 vault row, created lazily
    on first access — its directory is the legacy `vaults/{pid}/` path, so
    nothing already on disk has to move."""
    row = db.execute("SELECT * FROM vaults WHERE project_id=? AND is_default=1", (pid,)).fetchone()
    if row: return row
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO vaults (project_id,name,description,is_default,created_at,updated_at) VALUES (?,?,?,1,?,?)",
        (pid, "Default", "", now, now)
    )
    db.commit()
    return db.execute("SELECT * FROM vaults WHERE id=?", (cur.lastrowid,)).fetchone()

def _vault_dir_for_row(username: str, row) -> Path:
    return get_vault_dir(username, row["project_id"], row["id"], is_default=bool(row["is_default"]))

@router.get("/api/projects/{pid}/vaults", response_model=list[VaultOut])
def list_vaults(pid: int):
    db, _ = _db_for_project(pid)
    _ensure_default_vault(db, pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM vaults WHERE project_id=? ORDER BY is_default DESC, created_at ASC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/vaults", response_model=VaultOut)
def create_vault(pid: int, v: VaultCreate):
    db, _ = _db_for_project(pid)
    _ensure_default_vault(db, pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO vaults (project_id,name,description,is_default,created_at,updated_at) VALUES (?,?,?,0,?,?)",
        (pid, v.name, v.description, now, now)
    )
    db.commit()
    return dict(db.execute("SELECT * FROM vaults WHERE id=?", (cur.lastrowid,)).fetchone())

@router.put("/api/vaults/{vid}", response_model=VaultOut)
def update_vault(vid: int, v: VaultCreate):
    db, _ = _db_for("vaults", vid)
    db.execute("UPDATE vaults SET name=?,description=?,updated_at=? WHERE id=?",
               (v.name, v.description, datetime.utcnow().isoformat(), vid))
    db.commit()
    return dict(db.execute("SELECT * FROM vaults WHERE id=?", (vid,)).fetchone())

@router.delete("/api/vaults/{vid}")
def delete_vault(vid: int):
    row, username = _vault_row(vid)
    if row["is_default"]:
        raise HTTPException(400, "The default vault can't be deleted")
    vdir = _vault_dir_for_row(username, row)
    if _dir_size_bytes(vdir) > 0:
        raise HTTPException(400, "This vault isn't empty — move or delete its files first")
    db = get_db(username)
    db.execute("DELETE FROM vaults WHERE id=?", (vid,))
    db.commit()
    shutil.rmtree(vdir, ignore_errors=True)
    return {"ok": True}

def _vault_row(vid: int):
    """Any vault by id, regardless of which user's DB it lives in."""
    db, username = _db_for("vaults", vid, f"Vault {vid} not found")
    return db.execute("SELECT * FROM vaults WHERE id=?", (vid,)).fetchone(), username

@router.post("/api/vaults/{vid}/upload")
async def upload_vault_file(vid: int, file: UploadFile = File(...)):
    """General-purpose storage for a vault — for manually organized files,
    distinct from the per-entry job-bundle pipeline (which always writes
    into the default vault via /api/entries/{eid}/jobs/...)."""
    row, username = _vault_row(vid)
    files_dir = _vault_dir_for_row(username, row) / "files"
    files_dir.mkdir(parents=True, exist_ok=True)
    fname = safe_filename(file.filename)
    stem, ext = os.path.splitext(fname)
    k = 2
    while (files_dir / fname).exists():  # never overwrite: a_2.txt, a_3.txt
        fname = f"{stem}_{k}{ext}"; k += 1
    dest = files_dir / fname
    with open(dest, "wb") as f: shutil.copyfileobj(file.file, f)
    return {"name": fname, "size": dest.stat().st_size, "type": file.content_type or "application/octet-stream"}

@router.get("/api/vaults/{vid}/files")
def list_vault_files(vid: int):
    row, username = _vault_row(vid)
    files_dir = _vault_dir_for_row(username, row) / "files"
    if not files_dir.exists(): return []
    return [{"name": p.name, "size": p.stat().st_size} for p in files_dir.iterdir() if p.is_file()]

@router.get("/api/vaults/{vid}/files/{fname}")
def download_vault_file(vid: int, fname: str):
    row, username = _vault_row(vid)
    p = _vault_dir_for_row(username, row) / "files" / safe_filename(fname)
    if not p.exists(): raise HTTPException(404)
    return FileResponse(str(p), filename=fname)

@router.delete("/api/vaults/{vid}/files/{fname}")
def delete_vault_file(vid: int, fname: str):
    row, username = _vault_row(vid)
    p = _vault_dir_for_row(username, row) / "files" / safe_filename(fname)
    if p.exists(): p.unlink()
    return {"ok": True}

@router.get("/api/projects/{pid}/vault")
def get_vault_overview(pid: int):
    """Where everything for this project actually lives on disk, plus every
    script/log/output bundled via a Computational Record so far — across
    the project's default vault and any additional named vaults."""
    db, username = _db_for_project(pid)
    _ensure_default_vault(db, pid)
    vault_rows = db.execute("SELECT * FROM vaults WHERE project_id=?", (pid,)).fetchall()
    entry_titles = {r["id"]: r["title"] for r in db.execute(
        "SELECT id, title FROM entries WHERE project_id=?", (pid,)
    ).fetchall()}
    files = []
    size_bytes = 0
    vaults_out = []
    for vrow in vault_rows:
        vdir = _vault_dir_for_row(username, vrow)
        size_bytes += _dir_size_bytes(vdir)
        vaults_out.append({"id": vrow["id"], "name": vrow["name"], "is_default": bool(vrow["is_default"]), "path": str(vdir)})
        if not vrow["is_default"]: continue  # job bundles only ever live in the default vault
        for f in _vault_files(vdir):
            eid = int(f["entry_id"])
            files.append({**f, "entry_title": entry_titles.get(eid, f"Entry {eid}")})
    return {"vaults": vaults_out, "files": files, "size_bytes": size_bytes}

@router.get("/api/users/{username}/vaults/sizes")
def get_all_vault_sizes(username: str):
    """Vault size per project (sum across all of a project's vaults), for a
    data-dir-wide overview."""
    db, _ = _get_user_db_and_id(username)
    out = {}
    for r in db.execute("SELECT id FROM projects").fetchall():
        pid = r["id"]
        _ensure_default_vault(db, pid)
        total = sum(_dir_size_bytes(_vault_dir_for_row(username, vr))
                    for vr in db.execute("SELECT * FROM vaults WHERE project_id=?", (pid,)).fetchall())
        out[pid] = total
    return out

@router.post("/api/entries/{eid}/jobs/{bundle_id}/upload")
async def upload_job_bundle_file(eid: int, bundle_id: str, file: UploadFile = File(...), tag: str = Form('job-output')):
    if not re.fullmatch(r"[A-Za-z0-9_-]+", bundle_id): raise HTTPException(400, "Invalid bundle id")
    db, username = _db_for("entries", eid)
    row = db.execute("SELECT project_id, locked_at FROM entries WHERE id=?", (eid,)).fetchone()
    if row["locked_at"]: raise HTTPException(423, "Entry is locked (signed off) and can no longer be changed")
    project_id = row["project_id"]
    vault = get_vault_dir(username, project_id)
    job_dir = vault / "entries" / str(eid) / "jobs" / bundle_id
    job_dir.mkdir(parents=True, exist_ok=True)
    fname = safe_filename(file.filename)
    dest = job_dir / fname
    raw = await file.read()

    # Content-addressable dedup: store bytes once under blobs/<sha256>
    digest = hashlib.sha256(raw).hexdigest()
    blobs = vault / "blobs"
    blobs.mkdir(parents=True, exist_ok=True)
    blob_path = blobs / digest
    if not blob_path.exists():
        tmp = blobs / f".{digest}.part"  # a cut-off write must never sit under the final hash name
        tmp.write_bytes(raw)
        os.replace(tmp, blob_path)
    if dest.exists() or dest.is_symlink(): dest.unlink()
    try:
        dest.symlink_to(blob_path)
    except OSError:
        shutil.copyfile(blob_path, dest)

    parsed = {}
    if tag == 'job-script':
        try: parsed = _parse_sbatch_script(raw.decode('utf-8', errors='ignore'))
        except Exception: pass
    elif tag == 'job-log':
        try: parsed = _parse_job_log(raw.decode('utf-8', errors='ignore'))
        except Exception: pass

    _write_vault_metadata(username, project_id)
    return {"name": file.filename, "path": str(dest),
            "size": len(raw),
            "type": file.content_type or "application/octet-stream",
            "bundle_id": bundle_id, "parsed": parsed}

@router.get("/api/entries/{eid}/jobs/{bundle_id}/{fname}")
def download_job_bundle_file(eid: int, bundle_id: str, fname: str):
    db, username = _db_for("entries", eid)
    row = db.execute("SELECT project_id FROM entries WHERE id=?", (eid,)).fetchone()
    p = get_vault_dir(username, row["project_id"]) / "entries" / str(eid) / "jobs" / bundle_id / safe_filename(fname)
    if not p.exists(): raise HTTPException(404)
    return FileResponse(str(p), filename=fname)

@router.post("/api/users/{username}/vaults/sync")
def sync_vaults(username: str):
    """Safe, additive: copies existing entry attachments into their project's
    vault. Never touches or deletes the originals — fully reversible."""
    db, uid = _get_user_db_and_id(username)
    entries = db.execute("SELECT id,project_id FROM entries WHERE project_id IN (SELECT id FROM projects WHERE user_id=?)", (uid,)).fetchall()
    copied = 0
    for e in entries:
        src_dir = get_upload_dir(username) / str(e["id"])
        if not src_dir.exists(): continue
        dest_dir = get_vault_dir(username, e["project_id"]) / "entries" / str(e["id"]) / "attachments"
        dest_dir.mkdir(parents=True, exist_ok=True)
        for f in src_dir.iterdir():
            if not f.is_file(): continue
            dest = dest_dir / f.name
            if not dest.exists():
                shutil.copyfile(f, dest)
                copied += 1
    return {"copied": copied}
