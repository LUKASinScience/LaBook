from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

GRID_SLOTS = 4  # physical fact: a standard cryo-EM grid box holds 4 grids

def _db_for_box(bid: int):
    return _db_for("grid_boxes", bid)

def _db_for_grid(gid: int):
    return _db_for("grids", gid)

def _bool_row(d):
    d["screened"] = bool(d["screened"])
    d["data_acquired"] = bool(d["data_acquired"])
    d["discarded"] = bool(d["discarded"])
    return d

def _box_out(db, row):
    d = dict(row)
    d["grids"] = [_bool_row(dict(r)) for r in db.execute(
        "SELECT * FROM grids WHERE box_id=? ORDER BY slot", (d["id"],)
    ).fetchall()]
    return d

# ── Grid Boxes ────────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/grid-boxes")
def list_grid_boxes(pid: int):
    db, _ = _db_for_project(pid)
    rows = db.execute("SELECT * FROM grid_boxes WHERE project_id=? ORDER BY puck_name, box_name", (pid,)).fetchall()
    return [_box_out(db, r) for r in rows]

@router.post("/api/projects/{pid}/grid-boxes")
def create_grid_box(pid: int, b: GridBoxCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO grid_boxes (project_id,puck_name,box_name,owner,notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?)""", (pid, b.puck_name, b.box_name, b.owner, b.notes, now, now))
    box_id = cur.lastrowid
    for slot in range(1, GRID_SLOTS + 1):
        db.execute("INSERT INTO grids (box_id,slot,updated_at) VALUES (?,?,?)", (box_id, slot, now))
    db.commit()
    row = db.execute("SELECT * FROM grid_boxes WHERE id=?", (box_id,)).fetchone()
    return _box_out(db, row)

@router.put("/api/grid-boxes/{bid}")
def update_grid_box(bid: int, b: GridBoxCreate):
    db, _ = _db_for_box(bid)
    now = datetime.utcnow().isoformat()
    db.execute("UPDATE grid_boxes SET puck_name=?,box_name=?,owner=?,notes=?,updated_at=? WHERE id=?",
               (b.puck_name, b.box_name, b.owner, b.notes, now, bid))
    db.commit()
    row = db.execute("SELECT * FROM grid_boxes WHERE id=?", (bid,)).fetchone()
    return _box_out(db, row)

@router.delete("/api/grid-boxes/{bid}")
def delete_grid_box(bid: int):
    db, _ = _db_for_box(bid)
    db.execute("DELETE FROM grid_boxes WHERE id=?", (bid,))
    db.commit()
    return {"ok": True}

# ── Grids (slots within a box) ─────────────────────────────────────────────────
@router.put("/api/grids/{gid}", response_model=GridOut)
def update_grid(gid: int, g: GridCreate):
    db, _ = _db_for_grid(gid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE grids SET sample_id=?,sample_name=?,grid_type=?,glow_discharge=?,
        freezing_instrument=?,freezing_settings=?,screened=?,data_acquired=?,acquisition_date=?,
        data_location=?,data_name=?,discarded=?,comments=?,updated_at=? WHERE id=?""",
        (g.sample_id, g.sample_name, g.grid_type, g.glow_discharge, g.freezing_instrument,
         g.freezing_settings, int(g.screened), int(g.data_acquired), g.acquisition_date,
         g.data_location, g.data_name, int(g.discarded), g.comments, now, gid))
    db.commit()
    row = dict(db.execute("SELECT * FROM grids WHERE id=?", (gid,)).fetchone())
    return _bool_row(row)
