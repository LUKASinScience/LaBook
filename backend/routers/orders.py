from fastapi import APIRouter, HTTPException
import json, io
import httpx
from fastapi.responses import StreamingResponse
from models import *
from database import *
from database import _get_user_db_and_id, _protocol_materials, _load_config

router = APIRouter()

def _inventory_rows():
    """Stock to compare against: the host's in shared-inventory client mode, else our own lab.db."""
    remote = _load_config().get("lab_db_remote")
    if not remote:
        return get_lab_db().execute("SELECT name,cat_number,quantity FROM inventory_items").fetchall()
    try:
        r = httpx.get(remote["url"].rstrip("/") + "/api/inventory", headers={"x-lab-token": remote["token"]},
                      timeout=httpx.Timeout(15.0, connect=3.0), verify=False)  # same trust as lab_share.proxy_to_host
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Shared inventory host unreachable")

# ── Order List ────────────────────────────────────────────────────────────────
def _build_order_list(username: str) -> list[dict]:
    db, uid = _get_user_db_and_id(username)
    project_ids = [r["id"] for r in db.execute("SELECT id FROM projects WHERE user_id=?", (uid,)).fetchall()]
    protocol_cache = {}
    items = []
    for project_id in project_ids:
        entries = db.execute(
            "SELECT id,title,protocol_ids FROM entries WHERE project_id=?", (project_id,)
        ).fetchall()
        for e in entries:
            for pid in json.loads(e["protocol_ids"] or "[]"):
                if pid not in protocol_cache:
                    prow = db.execute("SELECT id,title FROM protocols WHERE id=?", (pid,)).fetchone()
                    protocol_cache[pid] = (prow, _protocol_materials(db, pid)) if prow else None
                cached = protocol_cache[pid]
                if not cached: continue
                prow, materials = cached
                for m in materials:
                    items.append({
                        "name": m["name"], "vendor": m["vendor"], "cat_number": m["cat_number"],
                        "size": m["size"], "quantity": m["quantity"], "storage": m["storage"], "notes": m["notes"],
                        "protocol_id": prow["id"], "protocol_title": prow["title"],
                        "entry_id": e["id"], "entry_title": e["title"], "project_id": project_id,
                        "missing": False,
                    })

    inv_rows = _inventory_rows()
    inv_by_cat = {r["cat_number"].strip().lower(): r["quantity"] for r in inv_rows if r["cat_number"]}
    inv_by_name = {r["name"].strip().lower(): r["quantity"] for r in inv_rows if r["name"]}
    for it in items:
        cat_key = it["cat_number"].strip().lower()
        name_key = it["name"].strip().lower()
        qty = inv_by_cat.get(cat_key) if cat_key else None
        if qty is None:
            qty = inv_by_name.get(name_key)
        it["missing"] = qty is None or qty <= 0
    return items

@router.get("/api/users/{username}/order-list", response_model=list[OrderListItem])
def get_order_list(username: str):
    return _build_order_list(username)

@router.get("/api/users/{username}/order-list/export")
def export_order_list(username: str):
    import openpyxl
    from openpyxl.utils import get_column_letter
    items = [it for it in _build_order_list(username) if it["missing"]]
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Order Template"
    headers = ["Name", "Vendor", "Cat#", "Size/Unit", "Quantity to Order",
               "For Experiment", "Priority", "Notes", "Price est. (CHF)", "Ordered?"]
    ws.append(headers)
    for it in items:
        size_unit = " / ".join(x for x in [it["size"], it["quantity"]] if x)
        ws.append([it["name"], it["vendor"], it["cat_number"], size_unit, "",
                   it["entry_title"], "", it["notes"], "", "No"])
    for i, h in enumerate(headers, start=1):
        ws.column_dimensions[get_column_letter(i)].width = max(12, len(h) + 2)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="order_list.xlsx"'})
