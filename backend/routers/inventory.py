from fastapi import APIRouter, HTTPException, UploadFile, File
import math
from fastapi.responses import PlainTextResponse
from datetime import datetime
import csv, io, re
from models import *
from database import *

router = APIRouter()

# ── Inventory (shared lab-wide, not per-user) ────────────────────────────────────
@router.get("/api/inventory", response_model=list[InventoryOut])
def list_inventory():
    db = get_lab_db()
    return [dict(r) for r in db.execute("SELECT * FROM inventory_items ORDER BY name").fetchall()]

@router.post("/api/inventory", response_model=InventoryOut)
def create_inventory_item(item: InventoryCreate):
    db = get_lab_db()
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO inventory_items (name,vendor,cat_number,quantity,unit,notes,barcode,updated_at)
        VALUES (?,?,?,?,?,?,?,?)""",
        (item.name, item.vendor, item.cat_number, item.quantity, item.unit, item.notes, item.barcode, now))
    db.commit()
    row = db.execute("SELECT * FROM inventory_items WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/inventory/{iid}", response_model=InventoryOut)
def update_inventory_item(iid: int, item: InventoryCreate):
    db = get_lab_db()
    now = datetime.utcnow().isoformat()
    db.execute("""UPDATE inventory_items SET name=?,vendor=?,cat_number=?,quantity=?,unit=?,notes=?,barcode=?,updated_at=?
        WHERE id=?""",
        (item.name, item.vendor, item.cat_number, item.quantity, item.unit, item.notes, item.barcode, now, iid))
    db.commit()
    row = db.execute("SELECT * FROM inventory_items WHERE id=?", (iid,)).fetchone()
    if not row: raise HTTPException(404)
    return dict(row)

@router.delete("/api/inventory/{iid}")
def delete_inventory_item(iid: int):
    db = get_lab_db()
    db.execute("DELETE FROM inventory_items WHERE id=?", (iid,))
    db.commit()
    return {"ok": True}

_GS1_AI_RE = re.compile(r'\((\d{2,4})\)([^(]+)')

def _parse_gs1_128(raw: str) -> dict:
    """Parse a GS1-128 barcode's Application Identifiers, if present.
    Most reagent vendors (Thermo Fisher, Cytiva, Promega, Cell Signaling, ...)
    print (01)=GTIN, (10)=batch/lot, (17)=expiry (YYMMDD). GTIN is the stable
    part to match on — lot/expiry vary bottle to bottle."""
    out = {}
    for ai, val in _GS1_AI_RE.findall(raw):
        val = val.strip()
        if ai == '01': out['gtin'] = val[:14]
        elif ai == '10': out['lot'] = val
        elif ai == '17' and len(val) == 6:
            out['expiry'] = f"20{val[0:2]}-{val[2:4]}-{val[4:6]}"
    return out

@router.get("/api/inventory/scan/{code}")
def scan_inventory_barcode(code: str):
    """Look up an item by scanned barcode. GS1-128 codes are parsed for their
    GTIN (stable across lots); anything else is matched on the raw scanned
    string, which is how a plain Code128 catalog-number barcode is stored."""
    parsed = _parse_gs1_128(code)
    key = parsed.get('gtin', code)
    db = get_lab_db()
    row = db.execute("SELECT * FROM inventory_items WHERE barcode=?", (key,)).fetchone()
    if not row:  # a catalog-number barcode, or the same code without leading zeros (EAN-13 vs UPC-A)
        row = db.execute("SELECT * FROM inventory_items WHERE cat_number=? OR ltrim(barcode,'0')=ltrim(?,'0')",
                         (key, key)).fetchone()
    return {"match": dict(row) if row else None, "barcode": key, "parsed": parsed,
            "suggestion": None if row else _lookup_product(key)}

def _lookup_product(code: str):
    """Name/brand of an unknown product from public barcode databases (only the number is sent).
    Lab reagents are often not listed: then None and the user fills the form by hand."""
    if not code.isdigit() or not 8 <= len(code) <= 14:
        return None
    import httpx
    try:
        r = httpx.get("https://api.upcitemdb.com/prod/trial/lookup", params={"upc": code}, timeout=4.0)
        item = (r.json().get("items") or [None])[0] if r.status_code == 200 else None
        if item and item.get("title"):
            return {"name": item["title"][:200], "vendor": item.get("brand") or "", "source": "UPCitemdb"}
    except Exception:
        pass
    try:
        r = httpx.get(f"https://world.openfoodfacts.org/api/v2/product/{code}.json",
                      params={"fields": "product_name,brands"}, timeout=4.0)
        prod = r.json().get("product") if r.status_code == 200 else None
        if prod and prod.get("product_name"):
            return {"name": prod["product_name"][:200], "vendor": (prod.get("brands") or "").split(",")[0].strip(), "source": "Open Food Facts"}
    except Exception:
        pass
    return None

@router.get("/api/inventory/export", response_class=PlainTextResponse)
def export_inventory():
    db = get_lab_db()
    rows = db.execute("SELECT name,vendor,cat_number,quantity,unit,barcode,notes FROM inventory_items ORDER BY name").fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(['name', 'vendor', 'cat_number', 'quantity', 'unit', 'barcode', 'notes'])
    for r in rows:
        w.writerow([r['name'], r['vendor'], r['cat_number'], r['quantity'], r['unit'], r['barcode'], r['notes']])
    return PlainTextResponse(buf.getvalue(), media_type='text/csv',
        headers={'Content-Disposition': 'attachment; filename="inventory.csv"'})

@router.post("/api/inventory/import")
async def import_inventory(file: UploadFile = File(...)):
    """Upsert inventory rows from a .csv or .xlsx with a header row containing at least 'name'.
    Recognized headers: name, vendor, cat_number (or cat#/catalog number), quantity, unit."""
    raw = await file.read()
    if (file.filename or '').lower().endswith('.csv'):
        try: text = raw.decode('utf-8-sig')
        except UnicodeDecodeError: raise HTTPException(400, "The CSV must be UTF-8 text (in Excel: Save as CSV UTF-8)")
        try: dialect = csv.Sniffer().sniff(text[:2048], delimiters=',;\t')  # German Excel writes ';'
        except csv.Error: dialect = csv.excel
        rows = list(csv.reader(io.StringIO(text), dialect))
    else:
        import openpyxl, io as _io
        try:
            wb = openpyxl.load_workbook(_io.BytesIO(raw), data_only=True)
        except Exception as e:
            raise HTTPException(400, f"Could not read file as .xlsx: {e}")
        rows = list(wb.active.iter_rows(values_only=True))
    if not rows:
        return {"imported": 0}

    header = [str(h or '').strip().lower() for h in rows[0]]
    def col(*names):
        for n in names:
            if n in header: return header.index(n)
        return None
    idx_name, idx_vendor, idx_unit = col('name'), col('vendor'), col('unit')
    idx_cat = col('cat_number', 'cat#', 'catalog number', 'catalog_number')
    idx_qty = col('quantity', 'amount')
    idx_barcode, idx_notes = col('barcode'), col('notes')
    if idx_name is None:
        raise HTTPException(400, "Column 'name' not found in header row")

    db = get_lab_db()
    now = datetime.utcnow().isoformat()
    imported = 0
    for r in rows[1:]:
        if not r: continue
        r = list(r) + [''] * (len(rows[0]) - len(r))  # short rows count as empty cells
        name = str(r[idx_name] or '').strip()
        if not name: continue
        vendor = str(r[idx_vendor] or '').strip() if idx_vendor is not None else ''
        cat_number = str(r[idx_cat] or '').strip() if idx_cat is not None else ''
        unit = str(r[idx_unit] or '').strip() if idx_unit is not None else ''
        try:
            quantity = float(str(r[idx_qty]).replace(',', '.')) if idx_qty is not None and r[idx_qty] not in (None, '') else 0
            if not math.isfinite(quantity): quantity = 0  # nan / inf would make the whole list unreadable
        except (TypeError, ValueError):
            quantity = 0

        existing = None
        if cat_number:
            existing = db.execute("SELECT id FROM inventory_items WHERE lower(cat_number)=?", (cat_number.lower(),)).fetchone()
        if not existing:
            existing = db.execute("SELECT id FROM inventory_items WHERE lower(name)=?", (name.lower(),)).fetchone()

        if existing:
            iid = existing["id"]
            db.execute("""UPDATE inventory_items SET name=?,vendor=?,cat_number=?,quantity=?,unit=?,updated_at=?
                WHERE id=?""", (name, vendor, cat_number, quantity, unit, now, iid))
        else:
            iid = db.execute("""INSERT INTO inventory_items (name,vendor,cat_number,quantity,unit,notes,updated_at)
                VALUES (?,?,?,?,?,?,?)""", (name, vendor, cat_number, quantity, unit, '', now)).lastrowid
        for idx, colname in ((idx_barcode, 'barcode'), (idx_notes, 'notes')):  # only when the file has the column
            if idx is not None and idx < len(r):
                db.execute(f"UPDATE inventory_items SET {colname}=? WHERE id=?", (str(r[idx] or '').strip(), iid))
        imported += 1
    db.commit()
    return {"imported": imported}
