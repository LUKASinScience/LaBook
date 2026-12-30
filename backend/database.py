import sqlite3, json, os, hashlib, hmac, socket, contextvars, sys
from urllib.parse import quote
from pathlib import Path
from datetime import datetime
from fastapi import HTTPException


def content_disposition(kind: str, name: str) -> str:
    """Header value that survives non-Latin-1 characters and quotes in titles (RFC 5987)."""
    return f"{kind}; filename*=UTF-8''{quote(name, safe='')}"

def safe_filename(name: str) -> str:
    """Last path component only, spaces -> '_'. Blocks '../' and absolute paths in uploads/downloads."""
    n = Path((name or "").replace("\\", "/")).name.replace(" ", "_")
    if n in ("", ".", ".."):
        raise HTTPException(400, "Invalid file name")
    if len(n) > 150:  # file systems refuse names near 255 bytes
        stem, ext = os.path.splitext(n)
        n = stem[:150 - len(ext[:20])] + ext[:20]
    return n

# ── Config ────────────────────────────────────────────────────────────────────
# Desktop app: LABOOK_HOME is a per-user writable folder (the app bundle isn't).
HOME = Path(os.environ.get("LABOOK_HOME") or Path(__file__).parent)
HOME.mkdir(parents=True, exist_ok=True)
CONFIG_PATH = HOME / "labook.config.json"

def _load_config() -> dict:
    if CONFIG_PATH.exists():
        try: return json.loads(CONFIG_PATH.read_text())
        except Exception: pass
    return {"users": {}}

def _save_config(cfg: dict):
    # holds API key and share/phone tokens: owner-only (no effect on Windows)
    fd = os.open(CONFIG_PATH, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f: f.write(json.dumps(cfg, indent=2))
    os.chmod(CONFIG_PATH, 0o600)

# Per request: which user the browser is working as (cookie lb_user) and the DB
# connections opened meanwhile. IDs restart at 1 in every user DB, so an id lookup
# must only search the current user's DB; the connections are closed afterwards
# (an open one with a failed write keeps the database locked).
request_user = contextvars.ContextVar("request_user", default=None)
request_conns = contextvars.ContextVar("request_conns", default=None)

def get_all_known_users(all_users: bool = False) -> list[str]:
    users = list(_load_config().get("users", {}).keys())
    cur = request_user.get()
    return [cur] if cur in users and not all_users else users

def close_request_conns(conns):
    for c in conns or []:
        try:
            c.rollback()
            c.close()
        except Exception: pass

def null_refs(db, table: str, rid: int):
    """Detach rows that point at table.rid without ON DELETE (set the reference to NULL) so the delete can't hit a foreign-key error."""
    for t in [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]:
        for fk in db.execute(f'PRAGMA foreign_key_list("{t}")').fetchall():
            if fk["table"] == table and fk["on_delete"] == "NO ACTION":
                db.execute(f'UPDATE "{t}" SET "{fk["from"]}"=NULL WHERE "{fk["from"]}"=?', (rid,))

def get_user_data_dir(username: str) -> Path | None:
    cfg = _load_config()
    d = cfg.get("users", {}).get(username)
    return Path(d) if d else None

def set_user_data_dir(username: str, data_dir: str):
    cfg = _load_config()
    cfg.setdefault("users", {})[username] = data_dir
    _save_config(cfg)

def get_db_path(username: str) -> Path:
    d = get_user_data_dir(username)
    if not d:
        raise ValueError(f"No data directory configured for user '{username}'")
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{username}.db"   # ← named after user

def get_protocols_dir(username: str) -> Path:
    """Returns path to the protocols folder — users can drop .md/.pdf files here."""    
    d = get_user_data_dir(username)
    if not d:
        raise ValueError(f"No data directory configured for user '{username}'")
    p = d / "protocols"
    p.mkdir(parents=True, exist_ok=True)
    return p

def get_upload_dir(username: str) -> Path:
    d = get_user_data_dir(username)
    if not d:
        raise ValueError(f"No data directory configured for user '{username}'")
    upload = d / "uploads" / username
    upload.mkdir(parents=True, exist_ok=True)
    return upload

def get_vault_dir(username: str, project_id: int, vault_id: int = None, is_default: bool = True) -> Path:
    """Folder for a project's vault. The default vault keeps the legacy
    `vaults/{project_id}/` path (so existing files/job-bundle uploads never
    move); additional named vaults each get their own `v{vault_id}` subfolder."""
    d = get_user_data_dir(username)
    if not d:
        raise ValueError(f"No data directory configured for user '{username}'")
    vault = d / "vaults" / str(project_id)
    if not is_default and vault_id is not None:
        vault = vault / f"v{vault_id}"
    vault.mkdir(parents=True, exist_ok=True)
    return vault

def get_db(username: str):
    path = get_db_path(username)
    conn = sqlite3.connect(str(path), check_same_thread=False)  # the request thread opens it, the event loop closes it
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conns = request_conns.get()
    if conns is not None: conns.append(conn)
    return conn

def init_db_for_user(username: str):
    db = get_db(username)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS users (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL UNIQUE,
        pin_hash   TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS projects (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name           TEXT NOT NULL,
        description    TEXT DEFAULT '',
        color          TEXT DEFAULT '#1d4ed8',
        notion_page_id TEXT DEFAULT '',
        created_at     TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entries (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title         TEXT NOT NULL,
        entry_date    TEXT NOT NULL,
        experiment_id TEXT DEFAULT '',
        conductors    TEXT DEFAULT '',
        supervisor    TEXT DEFAULT '',
        storage_path  TEXT DEFAULT '',
        software      TEXT DEFAULT '',
        notes         TEXT DEFAULT '',
        activities           TEXT DEFAULT '[]',
        attachments          TEXT DEFAULT '[]',
        paper_ids            TEXT DEFAULT '[]',
        protocol_ids         TEXT DEFAULT '[]',
        protocol_deviations  TEXT DEFAULT '{}',
        protocol_details     TEXT DEFAULT '{}',
        created_at           TEXT NOT NULL,
        updated_at           TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS papers (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title      TEXT NOT NULL,
        authors    TEXT DEFAULT '',
        journal    TEXT DEFAULT '',
        year       TEXT DEFAULT '',
        doi        TEXT DEFAULT '',
        url        TEXT DEFAULT '',
        notes      TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS protocols (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title           TEXT NOT NULL,
        activity_type   TEXT DEFAULT '',
        author          TEXT DEFAULT '',
        date            TEXT DEFAULT '',
        version         INTEGER DEFAULT 1,
        verified_by     TEXT DEFAULT '',
        verified_date   TEXT DEFAULT '',
        verification_note TEXT DEFAULT '',
        tags            TEXT DEFAULT '',
        content         TEXT DEFAULT '',
        file_type       TEXT DEFAULT 'md',
        created_at      TEXT NOT NULL,
        updated_at      TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity_templates (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        activity_type TEXT NOT NULL DEFAULT 'Custom',
        fields        TEXT DEFAULT '{}',
        created_at    TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS protocol_materials (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        protocol_id INTEGER NOT NULL REFERENCES protocols(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        vendor      TEXT DEFAULT '',
        cat_number  TEXT DEFAULT '',
        size        TEXT DEFAULT '',
        quantity    TEXT DEFAULT '',
        storage     TEXT DEFAULT '',
        notes       TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS planned_experiments (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id         INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title              TEXT NOT NULL,
        planned_date       TEXT NOT NULL,
        notes              TEXT DEFAULT '',
        protocol_ids       TEXT DEFAULT '[]',
        status             TEXT NOT NULL DEFAULT 'planned',
        converted_entry_id INTEGER,
        created_at         TEXT NOT NULL,
        updated_at         TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS vaults (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        description TEXT DEFAULT '',
        is_default  INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS samples (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id       INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        parent_sample_id INTEGER REFERENCES samples(id),
        name             TEXT NOT NULL,
        sample_type      TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        status           TEXT NOT NULL DEFAULT 'available',
        source_entry_id  INTEGER,
        expiry_date      TEXT DEFAULT '',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cell_lines (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id       INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        parent_cell_line_id INTEGER REFERENCES cell_lines(id),
        name             TEXT NOT NULL,
        source           TEXT DEFAULT '',
        species          TEXT DEFAULT '',
        vector_construct TEXT DEFAULT '',
        cellosaurus_id   TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        current_passage  INTEGER DEFAULT 0,
        status           TEXT NOT NULL DEFAULT 'active',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS media_stocks (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id          INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name                TEXT NOT NULL,
        base_media          TEXT DEFAULT '',
        storage_location    TEXT DEFAULT '',
        prepared_date       TEXT DEFAULT '',
        expiry_date         TEXT DEFAULT '',
        volume_total_ml     REAL DEFAULT 0,
        volume_remaining_ml REAL DEFAULT 0,
        status              TEXT NOT NULL DEFAULT 'available',
        notes               TEXT DEFAULT '',
        created_at          TEXT NOT NULL,
        updated_at          TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS media_additives (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        media_id      INTEGER NOT NULL REFERENCES media_stocks(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        concentration TEXT DEFAULT '',
        unit          TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS cell_line_events (
        id                     INTEGER PRIMARY KEY AUTOINCREMENT,
        cell_line_id           INTEGER NOT NULL REFERENCES cell_lines(id) ON DELETE CASCADE,
        event_type             TEXT NOT NULL DEFAULT 'splitting',
        date                   TEXT NOT NULL,
        vessel_type            TEXT DEFAULT '',
        passage_from           INTEGER,
        passage_to             INTEGER,
        splitting_ratio        TEXT DEFAULT '',
        seeding_density_target TEXT DEFAULT '',
        cell_count_actual      TEXT DEFAULT '',
        viability_pct          REAL,
        media_id               INTEGER REFERENCES media_stocks(id),
        volume_ml              REAL,
        entry_id               INTEGER,
        protocol_id            INTEGER REFERENCES protocols(id),
        counter_method          TEXT DEFAULT '',
        total_conc_cells_ml     REAL,
        live_conc_cells_ml      REAL,
        dead_conc_cells_ml      REAL,
        avg_diameter_um         REAL,
        cell_count_notes        TEXT DEFAULT '',
        freezing_method         TEXT DEFAULT '',
        freezing_media          TEXT DEFAULT '',
        cryovial_count          INTEGER,
        cells_per_vial          REAL,
        volume_per_vial_ml      REAL,
        storage_location        TEXT DEFAULT '',
        notes                  TEXT DEFAULT '',
        created_at             TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cell_line_mycoplasma_tests (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        cell_line_id  INTEGER NOT NULL REFERENCES cell_lines(id) ON DELETE CASCADE,
        date          TEXT NOT NULL,
        result        TEXT NOT NULL DEFAULT 'pending',
        method        TEXT DEFAULT '',
        notes         TEXT DEFAULT '',
        created_at    TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cluster_nodes (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        label       TEXT DEFAULT '',
        notes       TEXT DEFAULT '',
        created_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cluster_runs (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id   INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        tool         TEXT NOT NULL DEFAULT '',
        node_id      INTEGER REFERENCES cluster_nodes(id),
        entry_id     INTEGER,
        started_at   TEXT DEFAULT '',
        finished_at  TEXT DEFAULT '',
        status       TEXT NOT NULL DEFAULT 'running',
        exit_info    TEXT DEFAULT '',
        notes        TEXT DEFAULT '',
        created_at   TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS grid_boxes (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        puck_name   TEXT NOT NULL DEFAULT '',
        box_name    TEXT NOT NULL,
        owner       TEXT DEFAULT '',
        notes       TEXT DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS grids (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        box_id              INTEGER NOT NULL REFERENCES grid_boxes(id) ON DELETE CASCADE,
        slot                INTEGER NOT NULL,
        sample_id           INTEGER REFERENCES samples(id),
        sample_name         TEXT DEFAULT '',
        grid_type           TEXT DEFAULT '',
        glow_discharge      TEXT DEFAULT '',
        freezing_instrument TEXT DEFAULT '',
        freezing_settings   TEXT DEFAULT '',
        screened            INTEGER NOT NULL DEFAULT 0,
        data_acquired       INTEGER NOT NULL DEFAULT 0,
        acquisition_date    TEXT DEFAULT '',
        data_location       TEXT DEFAULT '',
        data_name           TEXT DEFAULT '',
        discarded           INTEGER NOT NULL DEFAULT 0,
        comments            TEXT DEFAULT '',
        updated_at          TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bench_log_entries (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id      INTEGER REFERENCES entries(id),
        protocol_id   INTEGER REFERENCES protocols(id),
        sample_id     INTEGER REFERENCES samples(id),
        title         TEXT DEFAULT '',
        text          TEXT NOT NULL DEFAULT '',
        activity_type TEXT DEFAULT '',
        logged_at     TEXT NOT NULL,
        ended_at      TEXT DEFAULT '',
        created_at    TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inbox_items (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        kind       TEXT NOT NULL,
        text       TEXT DEFAULT '',
        filename   TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        entry_id   INTEGER REFERENCES entries(id)
    );
    CREATE TABLE IF NOT EXISTS resources (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        notes      TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS bookings (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
        start       TEXT NOT NULL,
        "end"       TEXT NOT NULL,
        title       TEXT DEFAULT '',
        entry_id    INTEGER REFERENCES entries(id),
        created_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chrom_protocols (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        protein_seq TEXT DEFAULT '',
        column_name TEXT DEFAULT '',
        fingerprint TEXT DEFAULT '{}',
        created_at  TEXT NOT NULL
    );
    -- shortcut: run/analysis/comparison stored as JSON text, fine for single runs; move raw series to files if it grows
    CREATE TABLE IF NOT EXISTS chrom_runs (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id   INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id     INTEGER REFERENCES entries(id) ON DELETE SET NULL,
        protocol_id  INTEGER REFERENCES chrom_protocols(id) ON DELETE SET NULL,
        name         TEXT NOT NULL,
        source_name  TEXT DEFAULT '',
        protein_seq  TEXT DEFAULT '',
        settings     TEXT DEFAULT '{}',
        run          TEXT DEFAULT '{}',
        analysis     TEXT DEFAULT '{}',
        comparison   TEXT DEFAULT '{}',
        created_at   TEXT NOT NULL
    );
    -- purification workflow per entry; IF NOT EXISTS also adds them to existing DBs on login
    CREATE TABLE IF NOT EXISTS purif_workflows (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id    INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        protein_seq TEXT DEFAULT '',
        created_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS purif_steps (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        workflow_id        INTEGER NOT NULL REFERENCES purif_workflows(id) ON DELETE CASCADE,
        position           INTEGER NOT NULL DEFAULT 0,
        strategy_step      TEXT DEFAULT '',
        column_name        TEXT DEFAULT '',
        buffer             TEXT DEFAULT '',
        chrom_run_id       INTEGER REFERENCES chrom_runs(id) ON DELETE SET NULL,
        pool_id            INTEGER,
        volume_ml          REAL,
        protein_mg         REAL,
        specific_activity  REAL,
        sds_purity_pct     REAL,
        note               TEXT DEFAULT '',
        created_at         TEXT NOT NULL
    );
    -- test after a purification step (SDS-PAGE, DLS, endotoxin ...); status open/pass/fail/skipped
    CREATE TABLE IF NOT EXISTS purif_checks (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        step_id     INTEGER NOT NULL REFERENCES purif_steps(id) ON DELETE CASCADE,
        kind        TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'open',
        value       REAL,
        unit        TEXT DEFAULT '',
        limit_min   REAL,
        limit_max   REAL,
        note        TEXT DEFAULT '',
        trigger     TEXT DEFAULT '',
        required    INTEGER NOT NULL DEFAULT 0,
        skip_reason TEXT DEFAULT '',
        skipped_by  TEXT DEFAULT '',
        skipped_at  TEXT DEFAULT '',
        file_name   TEXT DEFAULT '',
        file_path   TEXT DEFAULT '',
        file_sha256 TEXT DEFAULT '',
        created_at  TEXT NOT NULL
    );
    """)
    # reference purification: a workflow can be marked as reference, new ones start from it
    for tbl, col in (("papers", "methods_text TEXT NOT NULL DEFAULT ''"),
                     ("purif_workflows", "is_reference INTEGER NOT NULL DEFAULT 0"),
                     ("purif_workflows", "reference_id INTEGER"),
                     ("purif_workflows", "reference_protocol_id INTEGER"),
                     ("purif_steps", "ref_fingerprint TEXT NOT NULL DEFAULT ''"),
                     ("protocols", "purif_spec TEXT NOT NULL DEFAULT ''"),
                     ("purif_workflows", "lysis_method TEXT NOT NULL DEFAULT ''"),
                     ("purif_workflows", "lysis_note TEXT NOT NULL DEFAULT ''"),
                     ("purif_steps", "ref_step_id INTEGER")):
        try: db.execute(f"ALTER TABLE {tbl} ADD COLUMN {col}")
        except Exception: pass
    # Add columns if missing (migration for existing DBs)
    for col, defval in [
        ('protocol_ids', '[]'),
        ('protocol_deviations', '{}'),
        ('protocol_details', '{}'),
        ('status', ''), ('locked_at', ''), ('locked_hash', ''),
    ]:
        try:
            db.execute(f"ALTER TABLE entries ADD COLUMN {col} TEXT DEFAULT '{defval}'")
        except Exception: pass
    for col, defval in [('investigators', '')]:
        try:
            db.execute(f"ALTER TABLE projects ADD COLUMN {col} TEXT DEFAULT '{defval}'")
        except Exception: pass
    for col, defval in [('source_citation', ''), ('source_url', '')]:
        try:
            db.execute(f"ALTER TABLE protocols ADD COLUMN {col} TEXT DEFAULT '{defval}'")
        except Exception: pass
    try:
        db.execute("ALTER TABLE planned_experiments ADD COLUMN cell_line_id INTEGER REFERENCES cell_lines(id)")
    except Exception: pass
    try:
        db.execute("ALTER TABLE cell_lines ADD COLUMN parent_cell_line_id INTEGER REFERENCES cell_lines(id)")
    except Exception: pass
    try:
        db.execute("ALTER TABLE samples ADD COLUMN parent_sample_id INTEGER REFERENCES samples(id)")
    except Exception: pass
    for col, defval in [
        ('protocol_id', None),
        ('sample_id', None),
        ('activity_type', ''),
        ('ended_at', ''),
    ]:
        try:
            if defval is None:
                db.execute(f"ALTER TABLE bench_log_entries ADD COLUMN {col} INTEGER")
            else:
                db.execute(f"ALTER TABLE bench_log_entries ADD COLUMN {col} TEXT DEFAULT '{defval}'")
        except Exception: pass
    cell_line_event_cols = [
        ('protocol_id', 'INTEGER REFERENCES protocols(id)'),
        ('counter_method', "TEXT DEFAULT ''"),
        ('total_conc_cells_ml', 'REAL'),
        ('live_conc_cells_ml', 'REAL'),
        ('dead_conc_cells_ml', 'REAL'),
        ('avg_diameter_um', 'REAL'),
        ('cell_count_notes', "TEXT DEFAULT ''"),
        ('freezing_method', "TEXT DEFAULT ''"),
        ('freezing_media', "TEXT DEFAULT ''"),
        ('cryovial_count', 'INTEGER'),
        ('cells_per_vial', 'REAL'),
        ('volume_per_vial_ml', 'REAL'),
        ('storage_location', "TEXT DEFAULT ''"),
    ]
    added_cell_count_notes = False
    for col, coltype in cell_line_event_cols:
        try:
            db.execute(f"ALTER TABLE cell_line_events ADD COLUMN {col} {coltype}")
            if col == 'cell_count_notes':
                added_cell_count_notes = True
        except Exception: pass
    if added_cell_count_notes:
        # one-time migration: preserve old free-text counts before the structured fields existed
        db.execute("UPDATE cell_line_events SET cell_count_notes=cell_count_actual WHERE cell_count_actual!=''")
    try:
        db.execute("ALTER TABLE planned_experiments ADD COLUMN migrated_entry_id INTEGER")
    except Exception: pass
    db.commit()
    _migrate_planned_to_activities(db, username)

def _migrate_planned_to_activities(db, username: str):
    """One source for planning: each open placeholder becomes an entry with one planned activity.
    Placeholders are only flagged (migrated_entry_id), never deleted; the DB file is copied first.
    Repeat placeholders need nothing special: repeats were always stored as independent rows."""
    rows = db.execute("""SELECT p.*, c.name AS cell_line_name FROM planned_experiments p
        LEFT JOIN cell_lines c ON c.id = p.cell_line_id
        WHERE p.status != 'done' AND p.migrated_entry_id IS NULL ORDER BY p.id""").fetchall()
    if not rows: return
    backup = get_db_path(username).with_name(f"{username}.db.pre-planning-migration")
    if not backup.exists():  # keep the first (oldest) copy if a later run migrates more rows
        dst = sqlite3.connect(str(backup))
        try: db.backup(dst)
        finally: dst.close()
    now = datetime.utcnow().isoformat()
    with db:  # one transaction: all placeholders migrate, or none
        for p in rows:
            pids = json.loads(p["protocol_ids"] or "[]")
            details = {"Notes": p["notes"] or ""}
            if p["cell_line_name"]: details["Cell Line"] = p["cell_line_name"]
            act = {"type": "Cell Culture" if p["cell_line_id"] else "Experiment", "date": p["planned_date"],
                   "status": "planned", "details": details, "files": [], "paper_ids": [],
                   "protocol_id": pids[0] if pids else None, "cell_line_id": p["cell_line_id"]}
            cur = db.execute("""INSERT INTO entries
                (project_id,title,entry_date,experiment_id,conductors,supervisor,
                 storage_path,software,notes,activities,attachments,paper_ids,
                 protocol_ids,protocol_deviations,protocol_details,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (p["project_id"], p["title"], p["planned_date"], '', '', '', '', '', p["notes"] or '',
                 json.dumps([act]), '[]', '[]', json.dumps(pids), '{}', '{}', now, now))
            db.execute("UPDATE planned_experiments SET migrated_entry_id=?, updated_at=? WHERE id=?",
                       (cur.lastrowid, now, p["id"]))

# ── Shared lab DB (inventory — not per-user) ────────────────────────────────────
LAB_DB_PATH = HOME / "lab.db"

def get_lab_db():
    conn = sqlite3.connect(str(LAB_DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS inventory_items (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL,
        vendor     TEXT DEFAULT '',
        cat_number TEXT DEFAULT '',
        quantity   REAL DEFAULT 0,
        unit       TEXT DEFAULT '',
        notes      TEXT DEFAULT '',
        updated_at TEXT NOT NULL
    )""")
    try:
        conn.execute("ALTER TABLE inventory_items ADD COLUMN barcode TEXT DEFAULT ''")
    except Exception: pass
    conn.execute("""CREATE TABLE IF NOT EXISTS stock_solutions (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        name             TEXT NOT NULL,
        concentration    TEXT DEFAULT '',
        solvent          TEXT DEFAULT '',
        volume           TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        owner            TEXT DEFAULT '',
        shared           INTEGER NOT NULL DEFAULT 1,
        prepared_date    TEXT DEFAULT '',
        expiry_date      TEXT DEFAULT '',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    )""")
    conn.commit()
    return conn

# ── DB Discovery ──────────────────────────────────────────────────────────────
def scan_directory_for_dbs(directory: str) -> list[dict]:
    """Scan a directory for *.db files and return info about each."""
    d = Path(directory).expanduser().resolve()
    if not d.exists() or not d.is_dir():
        return []
    results = []
    for db_file in sorted(d.glob("*.db")):
        username = db_file.stem  # filename without extension = username
        info = {"username": username, "db_path": str(db_file), "has_data": False, "project_count": 0}
        try:
            conn = sqlite3.connect(str(db_file))
            conn.row_factory = sqlite3.Row
            # Check if it's a valid LaBook DB
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
            if "users" in tables and "projects" in tables:
                row = conn.execute("SELECT name FROM users WHERE name=?", (username,)).fetchone()
                if row:
                    pc = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
                    info["has_data"] = pc > 0
                    info["project_count"] = pc
                    info["confirmed"] = True
                else:
                    info["confirmed"] = False
            conn.close()
        except Exception:
            info["confirmed"] = False
        results.append(info)
    return results

# ── Auth helpers ──────────────────────────────────────────────────────────────
def _scrypt(pin: str, salt: bytes) -> str:
    return hashlib.scrypt(pin.encode(), salt=salt, n=2**14, r=8, p=1).hex()

def hash_pin(pin: str) -> str:
    """Salted scrypt as 'scrypt$<salt hex>$<hash hex>'; '' means no PIN."""
    if not pin: return ''
    salt = os.urandom(16)
    return f"scrypt${salt.hex()}${_scrypt(pin, salt)}"

def pin_hash_is_legacy(stored_hash: str) -> bool:
    """Old installs stored unsalted SHA-256; login re-hashes those."""
    return bool(stored_hash) and not stored_hash.startswith("scrypt$")

def verify_pin(pin: str, stored_hash: str) -> bool:
    if not stored_hash: return True
    if pin_hash_is_legacy(stored_hash):
        return hmac.compare_digest(hashlib.sha256((pin or "").encode()).hexdigest(), stored_hash)
    try:
        _, salt, h = stored_hash.split("$")
        return hmac.compare_digest(_scrypt(pin or "", bytes.fromhex(salt)), h)
    except ValueError:
        return False

def _user_row(row) -> dict:
    r = dict(row)
    r['has_pin'] = bool(r.pop('pin_hash', ''))
    return r

def create_user(username: str, pin: str, data_dir: str) -> dict:
    set_user_data_dir(username, data_dir)
    init_db_for_user(username)
    db = get_db(username)
    now = datetime.utcnow().isoformat()
    row = db.execute("SELECT * FROM users WHERE name=?", (username.strip(),)).fetchone()
    if not row:
        db.execute("INSERT INTO users (name, pin_hash, created_at) VALUES (?,?,?)",
                   (username.strip(), hash_pin(pin), now))
        db.commit()
        row = db.execute("SELECT * FROM users WHERE name=?", (username.strip(),)).fetchone()
    result = _user_row(row)
    result['data_dir'] = data_dir
    return result

def get_user(username: str) -> dict | None:
    d = get_user_data_dir(username)
    if not d or not (d / f"{username}.db").is_file():
        return None  # don't let get_db() create an empty folder/db for a profile whose file is gone
    try:
        db = get_db(username)
        row = db.execute("SELECT * FROM users WHERE name=?", (username.strip(),)).fetchone()
        if not row: return None
        result = _user_row(row)
        result['data_dir'] = str(get_user_data_dir(username))
        return result
    except Exception:
        return None

def list_known_users() -> list[dict]:
    users = []
    for name in get_all_known_users(all_users=True):
        u = get_user(name)
        if u:
            users.append(u)
        else:
            d = get_user_data_dir(name)
            users.append({"name": name, "has_pin": False, "id": None, "missing": True, "data_dir": str(d or "")})
    return users

# ── Shared route helpers (used by multiple routers) ─────────────────────────
def _get_user_db_and_id(username: str):
    try: db = get_db(username)
    except ValueError: raise HTTPException(404, f"User '{username}' not found")
    
    row = db.execute("SELECT id FROM users WHERE name=?", (username,)).fetchone()
    if not row: raise HTTPException(404, f"User '{username}' not found in database")
    return db, row["id"]

def _db_for(table: str, rid: int, detail: str = None):
    """(db, username) of the first user DB holding this id (only the logged-in user's DB, if there is one).
    `table` is always a literal from our own code. Unreadable DBs are skipped; errors after the lookup surface."""
    for username in get_all_known_users():
        try:
            db = get_db(username)
            if db.execute(f"SELECT 1 FROM {table} WHERE id=?", (rid,)).fetchone():
                return db, username
        except (sqlite3.Error, OSError, ValueError, OverflowError): continue  # OverflowError: an id beyond 64 bit
    raise HTTPException(404, detail)

def _db_for_project(pid: int):
    return _db_for("projects", pid, f"Project {pid} not found")

def _db_for_entry(eid: int):
    return _db_for("entries", eid)

def _protocol_materials(db, pid: int):
    return [dict(r) for r in db.execute(
        "SELECT id,name,vendor,cat_number,size,quantity,storage,notes FROM protocol_materials WHERE protocol_id=? ORDER BY id",
        (pid,)
    ).fetchall()]

def get_lan_ip() -> dict:
    """This machine's LAN IP, for the sidebar QR code — lets a phone on the
    same WiFi open LaBook without typing an address. Works without an actual
    connection: UDP sockets don't send packets until you write to them."""
    if sys.platform == "darwin":
        # With a VPN on, the default route is the tunnel; the phone needs the WiFi/Ethernet address.
        import subprocess
        for iface in ("en0", "en1"):
            try:
                ip = subprocess.run(["ipconfig", "getifaddr", iface], capture_output=True, text=True, timeout=2).stdout.strip()
            except Exception:
                ip = ""
            if ip:
                return {"ip": ip}
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
    except Exception:
        ip = None
    finally:
        s.close()
    return {"ip": ip}