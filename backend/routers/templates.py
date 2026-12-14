from fastapi import APIRouter, HTTPException
import json
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _get_user_db_and_id

router = APIRouter()

# ── Activity Templates ────────────────────────────────────────────────────────
@router.get("/api/users/{username}/templates")
def list_templates(username: str):
    db, uid = _get_user_db_and_id(username)
    rows = db.execute("SELECT * FROM activity_templates WHERE user_id=? ORDER BY name", (uid,)).fetchall()
    return [dict(r) | {"fields": json.loads(r["fields"])} for r in rows]

@router.post("/api/users/{username}/templates")
def create_template(username: str, tpl: dict):
    db, uid = _get_user_db_and_id(username)
    now = datetime.utcnow().isoformat()
    cur = db.execute(
        "INSERT INTO activity_templates (user_id,name,activity_type,fields,created_at) VALUES (?,?,?,?,?)",
        (uid, tpl["name"], tpl.get("activity_type", "Custom"), json.dumps(tpl.get("fields", {})), now)
    )
    db.commit()
    row = db.execute("SELECT * FROM activity_templates WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row) | {"fields": json.loads(row["fields"])}

@router.delete("/api/templates/{tid}")
def delete_template(tid: int):
    db, _ = _db_for("activity_templates", tid)
    db.execute("DELETE FROM activity_templates WHERE id=?", (tid,))
    db.commit()
    return {"ok": True}
