import json, os, secrets
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from models import *
from database import *
from database import _load_config, _save_config

router = APIRouter()

# ── Setup / Status ────────────────────────────────────────────────────────────
@router.get("/api/setup/status")
def setup_status():
    users = list_known_users()
    cfg = _load_config()
    valid = [u for u in users if not u.get("missing")]
    has_users = len(valid) > 0
    default_dir = valid[0].get("data_dir", "") if has_users else ""
    return {
        "configured": has_users or bool(cfg.get("system_data_dir")),
        "has_users": has_users,
        "users": users,
        "data_dir": default_dir
    }

@router.post("/api/setup/init")
def init_setup_path(body: dict):
    path = body.get("data_dir", "").strip()
    if not path: raise HTTPException(400, "Path required")
    cfg = _load_config()
    cfg["system_data_dir"] = path
    _save_config(cfg)
    return {"ok": True}

@router.get("/api/setup/scan")
def scan_for_dbs(path: str):
    """Scan a directory for existing *.db files (LaBook databases)."""
    results = scan_directory_for_dbs(path)
    return {"databases": results, "path": path}

def _places():
    """Shortcuts for the folder picker: home folders, the computer root and every mounted drive."""
    import os
    from pathlib import Path
    home = Path.home()
    out = [("Home", home)] + [(n, home / n) for n in ("Desktop", "Documents", "Downloads")]
    if os.name == "nt":
        out += [(f"{c}:", Path(f"{c}:/")) for c in "CDEFGHIJKLMNOPQRSTUVWXYZ"]
    else:
        out.append(("Computer", Path("/")))
        for root in ("/Volumes", "/media", "/mnt"):  # external disks, USB sticks, network shares
            try:
                out += [(p.name, p) for p in sorted(Path(root).iterdir()) if p.is_dir() and not p.is_symlink() and not p.name.startswith(".")]
            except OSError:
                pass
    return [{"name": n, "path": str(p)} for n, p in out if p.exists()]

@router.get("/api/setup/browse")
def browse_folders(path: str = ""):
    """List sub-folders of `path` (default: Desktop) for the folder picker. The browser
    can't hand us a real path, so the picker browses on the backend instead."""
    from pathlib import Path
    d = Path(path).expanduser().resolve() if path.strip() else Path.home() / "Desktop"
    try:
        while not d.is_dir() and d != d.parent:  # typed/stale path: open the nearest folder that exists
            d = d.parent
        entries = sorted(d.iterdir(), key=lambda e: e.name.lower())
    except PermissionError:
        raise HTTPException(403, f"No permission to read {d}. On macOS allow LaBook under System Settings > Privacy & Security > Files and Folders (or Full Disk Access).")

    def is_dir(e):
        try: return e.is_dir()
        except OSError: return False
    return {"path": str(d), "parent": str(d.parent) if d.parent != d else "",
            "dirs": [e.name for e in entries if not e.name.startswith(".") and is_dir(e)],
            "dbs": [e.name for e in entries if e.suffix == ".db"], "places": _places()}

@router.post("/api/setup/mkdir")
def make_folder(body: dict):
    from pathlib import Path
    name = (body.get("name") or "").strip()
    if not name or "/" in name or name in (".", ".."):
        raise HTTPException(400, "Invalid folder name")
    d = Path(body.get("path", "")).expanduser().resolve() / name
    d.mkdir(parents=False, exist_ok=True)
    return {"path": str(d)}

@router.delete("/api/users/{name}")
def forget_user(name: str):
    """Drop a profile whose .db file is gone from the login list. The file itself is never touched."""
    if get_user(name):
        raise HTTPException(400, "This database exists; refusing to remove it")
    cfg = _load_config()
    cfg.get("users", {}).pop(name, None)
    _save_config(cfg)
    return {"ok": True}

@router.get("/api/users")
def list_users():
    return list_known_users()

# ── Mobile scanning toggle ──────────────────────────────────────────────────
# Off by default: the LAN/HTTPS frontend instance (needed for camera access,
# e.g. barcode scanning) only starts if this is on, so desktop-only users
# never see a self-signed certificate warning. Takes effect after restarting
# LaBook (start.sh reads this at launch).
@router.get("/api/setup/mobile-scanning")
def get_mobile_scanning():
    cfg = _load_config()
    return {"enabled": cfg.get("mobile_scanning_enabled", False), "secure": cfg.get("phone_secure", False)}

@router.post("/api/setup/mobile-scanning")
def set_mobile_scanning(body: dict):
    cfg = _load_config()
    if "secure" in body:  # mode only: False = Vite dev server on 5174 (default), True = backend HTTPS on 8443
        cfg["phone_secure"] = bool(body["secure"])
    if "enabled" in body:
        cfg["mobile_scanning_enabled"] = bool(body["enabled"])
    # Pairing token for the QR code: new on every enable, gone on disable.
    if cfg.get("mobile_scanning_enabled"):
        if not cfg.get("phone_token") or "enabled" in body:
            cfg["phone_token"] = secrets.token_urlsafe(24)
    else:
        cfg.pop("phone_token", None)
    _save_config(cfg)
    return {"enabled": cfg.get("mobile_scanning_enabled", False), "secure": cfg.get("phone_secure", False)}


# ── Backup ───────────────────────────────────────────────────────────────────
@router.get("/api/backup/status")
def backup_status():
    """Age of the newest LaBook-backup-*.zip in ~/Downloads (None if there is none)."""
    from datetime import datetime
    from pathlib import Path
    zips = list((Path.home() / "Downloads").glob("LaBook-backup-*.zip"))
    if not zips:
        return {"last_backup": None, "days_ago": None}
    t = datetime.fromtimestamp(max(z.stat().st_mtime for z in zips))
    return {"last_backup": t.isoformat(), "days_ago": (datetime.now() - t).days}


def _rename(src, dst):
    """Path.rename with retries: on Windows a folder with files that another process (antivirus, indexer, an open
    database handle) still holds fails with 'Access is denied' for a moment."""
    import gc, time
    for attempt in range(12):
        try: return src.rename(dst)
        except PermissionError:
            if attempt == 11: raise HTTPException(409, f"Could not move {src.name}: a file in it is in use. Close other LaBook windows and try again; nothing was changed.")
            gc.collect(); time.sleep(0.5)  # gc releases SQLite connections that were dropped without close()


def _write_backup(out):
    """One ZIP: user list + every user's data folder + the shared lab.db (inventory). .db files
    go through sqlite3's backup API so a write in progress can't produce a torn copy.
    The config is reduced to the user list: API key and share/phone tokens stay out of the ZIP."""
    import sqlite3, tempfile, zipfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        users = _load_config().get("users", {})
        if CONFIG_PATH.exists():  # absent on a fresh install
            z.writestr("labook.config.json", json.dumps({"users": users}))
        if LAB_DB_PATH.exists():
            copy = Path(tmp) / "lab-copy.db"
            src, dst = sqlite3.connect(LAB_DB_PATH), sqlite3.connect(copy)
            src.backup(dst); src.close(); dst.close()
            z.write(copy, "lab.db"); copy.unlink()
        for user, d in users.items():
            root = Path(d)
            for f in root.rglob("*"):
                if not f.is_file():
                    continue
                arc = f"{user}/{f.relative_to(root)}"
                if f.suffix == ".db" and f.read_bytes()[:16] == b"SQLite format 3\x00":
                    copy = Path(tmp) / "copy.db"
                    src, dst = sqlite3.connect(f), sqlite3.connect(copy)
                    src.backup(dst); src.close(); dst.close()
                    z.write(copy, arc); copy.unlink()
                else:  # other files, and .db files that aren't SQLite (the backup API would fail the whole ZIP)
                    z.write(f, arc)

@router.post("/api/backup")
def save_backup():
    """Writes the backup ZIP to ~/Downloads. Saved server-side because the
    desktop webview can't be relied on for browser-style downloads."""
    from datetime import datetime
    from pathlib import Path
    out_dir = Path.home() / "Downloads"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / f"LaBook-backup-{datetime.now():%Y-%m-%d_%H%M}.zip"
    _write_backup(out)
    return {"path": str(out)}


MAX_RESTORE_UPLOAD = 4 << 30     # 4 GiB zip
MAX_RESTORE_UNPACKED = 20 << 30  # 20 GiB unpacked (zip-bomb guard)
MAX_RESTORE_FILES = 200_000

def _restore_plan(z):
    """Validates a backup ZIP (from save_backup) and returns ({user: arc-prefix}, [{name, target, exists}]).
    Raises 400 on anything that isn't a LaBook backup or could write outside the target folders."""
    from pathlib import Path, PurePosixPath
    bad = lambda msg: HTTPException(400, f"Not a valid LaBook backup: {msg}")
    infos = z.infolist()
    if len(infos) > MAX_RESTORE_FILES: raise bad("too many files")
    if sum(i.file_size for i in infos) > MAX_RESTORE_UNPACKED: raise bad("too large when unpacked")
    try:
        users = json.loads(z.read("labook.config.json"))["users"]
        assert isinstance(users, dict) and users and all(isinstance(v, str) for v in users.values())
    except Exception:
        raise bad("labook.config.json missing or unreadable")
    for u in users:
        if u.startswith(".") or safe_filename(u) != u:
            raise bad(f"bad user name {u!r}")
    names = set()
    for i in infos:
        n = i.filename
        parts = PurePosixPath(n).parts
        if "\\" in n or ":" in n or n.startswith("/") or any(p in ("", ".", "..") for p in parts):
            raise bad(f"unsafe path {n!r}")
        if n not in ("labook.config.json", "lab.db") and parts[0] not in users:
            raise bad(f"unexpected entry {n!r}")
        names.add(n)
    if "lab.db" in names and z.open("lab.db").read(16) != b"SQLite format 3\x00":
        raise bad("lab.db is not a SQLite database")
    cur = _load_config().get("users", {})
    home = HOME.resolve()
    plan, seen = [], {}
    for u, backup_dir in users.items():
        db = f"{u}/{u}.db"
        if db not in names or z.open(db).read(16) != b"SQLite format 3\x00":
            raise bad(f"{db} missing or not a SQLite database")
        target = Path(cur.get(u) or backup_dir).expanduser()
        # A new user's folder would come from the ZIP (attacker-controlled), so it always goes to a fixed place.
        if u not in cur:
            target = HOME / "restored" / u
        if not target.is_absolute(): raise bad(f"data folder of {u} is not an absolute path")
        target = target.resolve()
        if target == home or target in home.parents or target == Path.home().resolve() or target == Path(target.anchor):
            raise HTTPException(400, f"Refusing to replace {target}: it is not a dedicated data folder")
        if str(target) in seen:  # users sharing one data folder: each backup copy holds the whole folder
            continue
        if u not in cur and target.exists():
            raise HTTPException(400, f"{target} already exists and does not belong to {u}; nothing was restored")
        seen[str(target)] = u
        plan.append({"name": u, "target": str(target), "exists": target.exists()})
    return users, plan

@router.post("/api/backup/restore")
def restore_backup(file: UploadFile = File(...), confirm: bool = Form(False)):
    """Restores a backup ZIP. confirm=false only validates and returns the plan.
    confirm=true: safety backup of the current data to ~/Downloads, unpack into a
    staging folder next to each target, then swap folders. The replaced folders
    are kept as <folder>.before-restore-<time>; on any error nothing is changed."""
    import shutil, sqlite3, zipfile
    from datetime import datetime
    from pathlib import Path
    file.file.seek(0, 2)
    if file.file.tell() > MAX_RESTORE_UPLOAD: raise HTTPException(400, "Backup file is too large")
    file.file.seek(0)
    try: z = zipfile.ZipFile(file.file)
    except zipfile.BadZipFile: raise HTTPException(400, "Not a valid LaBook backup: not a ZIP file")
    with z:
        users, plan = _restore_plan(z)
        if not confirm:
            return {"users": plan}
        stamp = f"{datetime.now():%Y-%m-%d_%H%M%S}"
        safety = Path.home() / "Downloads" / f"LaBook-backup-{stamp}-before-restore.zip"
        safety.parent.mkdir(exist_ok=True)
        _write_backup(safety)
        staged, swapped = [], []
        lab_stage = HOME / f".lab.db.restoring-{stamp}"
        try:
            for p in plan:
                target, u = Path(p["target"]), p["name"]
                stage = target.parent / f".{target.name}.restoring-{stamp}"
                stage.mkdir(parents=True)
                staged.append(stage)
                written = 0
                for i in z.infolist():
                    if i.is_dir() or not i.filename.startswith(u + "/"):
                        continue
                    dest = stage / i.filename[len(u) + 1:]
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with z.open(i) as src, open(dest, "wb") as dst:
                        shutil.copyfileobj(src, dst)
                    written += i.file_size
                    if written > MAX_RESTORE_UNPACKED: raise HTTPException(400, "Backup too large when unpacked")
                con = sqlite3.connect(stage / f"{u}.db")
                try: con.execute("SELECT 1 FROM users LIMIT 1").fetchall()
                except sqlite3.Error: raise HTTPException(400, f"Not a valid LaBook backup: {u}.db has no users table")
                finally: con.close()
            if "lab.db" in z.namelist():
                with z.open("lab.db") as src, open(lab_stage, "wb") as dst:
                    shutil.copyfileobj(src, dst)
            for p, stage in zip(plan, staged):
                target = Path(p["target"])
                old = target.with_name(f"{target.name}.before-restore-{stamp}")
                had = target.exists()
                if had: _rename(target, old)
                swapped.append((target, old if had else None, stage))
                _rename(stage, target)
            if lab_stage.exists(): os.replace(lab_stage, LAB_DB_PATH)  # last step: nothing after it can fail
        except BaseException:
            lab_stage.unlink(missing_ok=True)
            for target, old, stage in reversed(swapped):  # put the original folders back
                if not stage.exists() and target.exists():  # stage already moved into place
                    shutil.rmtree(target)
                if old is not None: _rename(old, target)
            for stage in staged:
                shutil.rmtree(stage, ignore_errors=True)
            raise
    cfg = _load_config()
    for u, d in users.items():
        cfg.setdefault("users", {}).setdefault(u, d)  # existing users keep their current folder
    _save_config(cfg)
    return {"users": plan, "safety_backup": str(safety),
            "kept": [str(o) for _, o, _ in swapped if o is not None]}
