from fastapi import APIRouter, HTTPException
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

def _db_for_cell_line(clid: int):
    return _db_for("cell_lines", clid)

def _db_for_media(mid: int):
    return _db_for("media_stocks", mid)

# ── Cell Lines ────────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/cell-lines", response_model=list[CellLineOut])
def list_cell_lines(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM cell_lines WHERE project_id=? ORDER BY updated_at DESC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/cell-lines", response_model=CellLineOut)
def create_cell_line(pid: int, c: CellLineCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO cell_lines
        (project_id,parent_cell_line_id,name,source,species,vector_construct,cellosaurus_id,storage_location,current_passage,status,notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (pid, c.parent_cell_line_id, c.name, c.source, c.species, c.vector_construct, c.cellosaurus_id, c.storage_location,
         c.current_passage, c.status, c.notes, now, now))
    db.commit()
    row = db.execute("SELECT * FROM cell_lines WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/cell-lines/{clid}", response_model=CellLineOut)
def update_cell_line(clid: int, c: CellLineCreate):
    db, _ = _db_for_cell_line(clid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE cell_lines SET parent_cell_line_id=?,name=?,source=?,species=?,vector_construct=?,cellosaurus_id=?,
        storage_location=?,current_passage=?,status=?,notes=?,updated_at=? WHERE id=?""",
        (c.parent_cell_line_id, c.name, c.source, c.species, c.vector_construct, c.cellosaurus_id, c.storage_location,
         c.current_passage, c.status, c.notes, now, clid))
    db.commit()
    row = db.execute("SELECT * FROM cell_lines WHERE id=?", (clid,)).fetchone()
    return dict(row)

@router.delete("/api/cell-lines/{clid}")
def delete_cell_line(clid: int):
    db, _ = _db_for_cell_line(clid)
    null_refs(db, "cell_lines", clid)
    db.execute("DELETE FROM cell_lines WHERE id=?", (clid,))
    db.commit()
    return {"ok": True}

# ── Cell Line Events (seeding / splitting) ─────────────────────────────────────
@router.get("/api/cell-lines/{clid}/events", response_model=list[CellLineEventOut])
def list_cell_line_events(clid: int):
    db, _ = _db_for_cell_line(clid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM cell_line_events WHERE cell_line_id=? ORDER BY date DESC, id DESC", (clid,)
    ).fetchall()]

@router.post("/api/cell-lines/{clid}/events", response_model=CellLineEventOut)
def create_cell_line_event(clid: int, e: CellLineEventCreate):
    db, _ = _db_for_cell_line(clid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO cell_line_events
        (cell_line_id,event_type,date,vessel_type,passage_from,passage_to,splitting_ratio,
         seeding_density_target,cell_count_actual,viability_pct,media_id,volume_ml,entry_id,protocol_id,
         counter_method,total_conc_cells_ml,live_conc_cells_ml,dead_conc_cells_ml,avg_diameter_um,cell_count_notes,
         freezing_method,freezing_media,cryovial_count,cells_per_vial,volume_per_vial_ml,storage_location,
         notes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (clid, e.event_type, e.date, e.vessel_type, e.passage_from, e.passage_to, e.splitting_ratio,
         e.seeding_density_target, e.cell_count_actual, e.viability_pct, e.media_id, e.volume_ml,
         e.entry_id, e.protocol_id, e.counter_method, e.total_conc_cells_ml, e.live_conc_cells_ml,
         e.dead_conc_cells_ml, e.avg_diameter_um, e.cell_count_notes, e.freezing_method, e.freezing_media,
         e.cryovial_count, e.cells_per_vial, e.volume_per_vial_ml, e.storage_location, e.notes, now))
    if e.passage_to is not None:
        db.execute("UPDATE cell_lines SET current_passage=?, updated_at=? WHERE id=?", (e.passage_to, now, clid))
    db.commit()
    row = db.execute("SELECT * FROM cell_line_events WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.delete("/api/cell-line-events/{eid}")
def delete_cell_line_event(eid: int):
    db, _ = _db_for("cell_line_events", eid)
    db.execute("DELETE FROM cell_line_events WHERE id=?", (eid,))
    db.commit()
    return {"ok": True}

# ── Mycoplasma Tests ────────────────────────────────────────────────────────────
@router.get("/api/cell-lines/{clid}/mycoplasma-tests", response_model=list[MycoplasmaTestOut])
def list_mycoplasma_tests(clid: int):
    db, _ = _db_for_cell_line(clid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM cell_line_mycoplasma_tests WHERE cell_line_id=? ORDER BY date DESC, id DESC", (clid,)
    ).fetchall()]

@router.post("/api/cell-lines/{clid}/mycoplasma-tests", response_model=MycoplasmaTestOut)
def create_mycoplasma_test(clid: int, t: MycoplasmaTestCreate):
    db, _ = _db_for_cell_line(clid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO cell_line_mycoplasma_tests
        (cell_line_id,date,result,method,notes,created_at) VALUES (?,?,?,?,?,?)""",
        (clid, t.date, t.result, t.method, t.notes, now))
    db.commit()
    row = db.execute("SELECT * FROM cell_line_mycoplasma_tests WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

# ── Media Stocks ──────────────────────────────────────────────────────────────
def _media_out(db, row):
    d = dict(row)
    d["additives"] = [dict(r) for r in db.execute(
        "SELECT name, concentration, unit FROM media_additives WHERE media_id=?", (d["id"],)
    ).fetchall()]
    return d

@router.get("/api/projects/{pid}/media-stocks", response_model=list[MediaStockOut])
def list_media_stocks(pid: int):
    db, _ = _db_for_project(pid)
    rows = db.execute("SELECT * FROM media_stocks WHERE project_id=? ORDER BY updated_at DESC", (pid,)).fetchall()
    return [_media_out(db, r) for r in rows]

@router.post("/api/projects/{pid}/media-stocks", response_model=MediaStockOut)
def create_media_stock(pid: int, m: MediaStockCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO media_stocks
        (project_id,name,base_media,storage_location,prepared_date,expiry_date,
         volume_total_ml,volume_remaining_ml,status,notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (pid, m.name, m.base_media, m.storage_location, m.prepared_date, m.expiry_date,
         m.volume_total_ml, m.volume_remaining_ml, m.status, m.notes, now, now))
    mid = cur.lastrowid
    for a in m.additives:
        db.execute("INSERT INTO media_additives (media_id,name,concentration,unit) VALUES (?,?,?,?)",
                   (mid, a.name, a.concentration, a.unit))
    db.commit()
    row = db.execute("SELECT * FROM media_stocks WHERE id=?", (mid,)).fetchone()
    return _media_out(db, row)

@router.put("/api/media-stocks/{mid}", response_model=MediaStockOut)
def update_media_stock(mid: int, m: MediaStockCreate):
    db, _ = _db_for_media(mid)
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE media_stocks SET name=?,base_media=?,storage_location=?,prepared_date=?,
        expiry_date=?,volume_total_ml=?,volume_remaining_ml=?,status=?,notes=?,updated_at=? WHERE id=?""",
        (m.name, m.base_media, m.storage_location, m.prepared_date, m.expiry_date,
         m.volume_total_ml, m.volume_remaining_ml, m.status, m.notes, now, mid))
    db.execute("DELETE FROM media_additives WHERE media_id=?", (mid,))
    for a in m.additives:
        db.execute("INSERT INTO media_additives (media_id,name,concentration,unit) VALUES (?,?,?,?)",
                   (mid, a.name, a.concentration, a.unit))
    db.commit()
    row = db.execute("SELECT * FROM media_stocks WHERE id=?", (mid,)).fetchone()
    return _media_out(db, row)

@router.delete("/api/media-stocks/{mid}")
def delete_media_stock(mid: int):
    db, _ = _db_for_media(mid)
    null_refs(db, "media_stocks", mid)
    db.execute("DELETE FROM media_stocks WHERE id=?", (mid,))
    db.commit()
    return {"ok": True}
