from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *

router = APIRouter()

# ── Stock Solutions (shared lab-wide, not per-user) ─────────────────────────────
@router.get("/api/stocks", response_model=list[StockOut])
def list_stocks():
    db = get_lab_db()
    return [dict(r) for r in db.execute("SELECT * FROM stock_solutions ORDER BY name").fetchall()]

@router.post("/api/stocks", response_model=StockOut)
def create_stock(item: StockCreate):
    db = get_lab_db()
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO stock_solutions
        (name,concentration,solvent,volume,storage_location,owner,shared,prepared_date,expiry_date,notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (item.name, item.concentration, item.solvent, item.volume, item.storage_location,
         item.owner, int(item.shared), item.prepared_date, item.expiry_date, item.notes, now, now))
    db.commit()
    row = db.execute("SELECT * FROM stock_solutions WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/stocks/{sid}", response_model=StockOut)
def update_stock(sid: int, item: StockCreate):
    db = get_lab_db()
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE stock_solutions SET name=?,concentration=?,solvent=?,volume=?,storage_location=?,
        owner=?,shared=?,prepared_date=?,expiry_date=?,notes=?,updated_at=? WHERE id=?""",
        (item.name, item.concentration, item.solvent, item.volume, item.storage_location,
         item.owner, int(item.shared), item.prepared_date, item.expiry_date, item.notes, now, sid))
    db.commit()
    row = db.execute("SELECT * FROM stock_solutions WHERE id=?", (sid,)).fetchone()
    if not row: raise HTTPException(404)
    return dict(row)

@router.delete("/api/stocks/{sid}")
def delete_stock(sid: int):
    db = get_lab_db()
    db.execute("DELETE FROM stock_solutions WHERE id=?", (sid,))
    db.commit()
    return {"ok": True}
