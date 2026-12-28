import time
from fastapi import APIRouter, HTTPException, Request
from pathlib import Path
from models import *
from database import *
from database import _load_config

router = APIRouter()

# ── Auth ──────────────────────────────────────────────────────────────────────
@router.post("/api/auth/register", response_model=UserOut)
def register(body: UserCreate):
    name = body.name.strip()
    data_dir = body.data_dir.strip() if body.data_dir else _load_config().get("system_data_dir", "")
    if not name or not data_dir:
        raise HTTPException(400, "Name and data directory required")
    if name.startswith(".") or any(ch in name for ch in '/\\:\0'):  # the name becomes a file name
        raise HTTPException(400, "Name must not contain / \\ : or start with a dot")
    path_obj = Path(data_dir).expanduser().resolve()
    for u in _load_config().get("users", {}):  # file systems ignore case: ANDY would open Andy's database
        if u != name and u.lower() == name.lower(): raise HTTPException(409, f"The name '{u}' is already used. Names are not case-sensitive.")
    known = get_user_data_dir(name)
    if known and known.resolve() != path_obj:  # a second folder must not silently replace the first one
        raise HTTPException(409, f"The name '{name}' is already used by the database in {known}. Choose another name.")
    path_obj.mkdir(parents=True, exist_ok=True)
    return create_user(name, body.pin, str(path_obj))

# Login lockout, in memory (reset on restart): after MAX_FAILS wrong PINs per user
# or per client IP, wait LOCK_BASE s, doubling with each further failure (capped).
MAX_FAILS, LOCK_BASE, LOCK_MAX = 5, 30, 15 * 60
_fails: dict[tuple, list] = {}  # key -> [failures, locked_until (monotonic)]

def _lock_check(keys):
    wait = max((_fails.get(k, [0, 0])[1] - time.monotonic() for k in keys), default=0)
    if wait > 0:
        raise HTTPException(429, f"Too many wrong PINs. Try again in {int(wait) + 1} s.",
                            headers={"Retry-After": str(int(wait) + 1)})

def _lock_fail(keys):
    for k in keys:
        f = _fails.setdefault(k, [0, 0])
        f[0] += 1
        if f[0] >= MAX_FAILS:
            f[1] = time.monotonic() + min(LOCK_BASE * 2 ** (f[0] - MAX_FAILS), LOCK_MAX)

@router.post("/api/auth/login")
def login(body: UserLogin, request: Request):
    name = body.name.strip()
    keys = [("user", name), ("ip", request.client.host if request.client else "")]
    _lock_check(keys)
    user = get_user(name)
    if not user:
        d = get_user_data_dir(name)
        raise HTTPException(401, f"Database not found: {d / (name + '.db')}" if d else "Unknown user")
    init_db_for_user(name)  # idempotent — picks up schema changes for existing users
    db = get_db(name)
    row = db.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone()
    if not row: raise HTTPException(401, "User not found in database")
    if not verify_pin(body.pin or "", row["pin_hash"]):
        _lock_fail(keys)
        raise HTTPException(401, "Wrong PIN")
    for k in keys:
        _fails.pop(k, None)
    if pin_hash_is_legacy(row["pin_hash"]):  # upgrade unsalted SHA-256 in place
        db.execute("UPDATE users SET pin_hash=? WHERE id=?", (hash_pin(body.pin), row["id"]))
        db.commit()
    return {
        "id": row["id"], "name": row["name"],
        "has_pin": bool(row["pin_hash"]),
        "data_dir": str(get_user_data_dir(name))
    }
