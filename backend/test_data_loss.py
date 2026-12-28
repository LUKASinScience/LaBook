"""Data-loss bugs: ids restart at 1 per user DB, delete with references, signed-off entries, same-named attachments."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config; set before importing main
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def setup_users():
    for u in ("Andy", "Serhat"):
        d = os.path.join(_tmp, u); os.makedirs(d)
        assert c.post("/api/auth/register", json={"name": u, "pin": "", "data_dir": d}).status_code == 200

def as_user(u): c.cookies.clear(); c.cookies.set("lb_user", u)

def mk_entry(pid, title="E"):
    r = c.post(f"/api/projects/{pid}/entries", json={"title": title, "entry_date": "2026-01-01"}); assert r.status_code == 200, r.text
    return r.json()["id"]

def count(user, table):
    db = database.get_db(user)
    try: return db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    finally: db.close()

def test_users_do_not_collide():
    setup_users()
    pa = c.post("/api/users/Andy/projects", json={"name": "A"}).json()["id"]
    pb = c.post("/api/users/Serhat/projects", json={"name": "B"}).json()["id"]
    assert pa == pb == 1  # same id in both DBs
    as_user("Serhat"); mk_entry(pb, "Serhat entry")
    assert count("Serhat", "entries") == 1 and count("Andy", "entries") == 0
    as_user("Andy"); mk_entry(pa, "Andy entry")
    assert count("Andy", "entries") == 1 and count("Serhat", "entries") == 1
    assert [e["title"] for e in c.get(f"/api/projects/{pa}/entries").json()] == ["Andy entry"]

def test_delete_with_references():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "D"}).json()["id"]
    eid = mk_entry(pid)
    prot = c.post("/api/users/Andy/protocols", json={"title": "Gel"}).json()["id"]
    db = database.get_db("Andy")
    db.execute("INSERT INTO bench_log_entries (project_id,entry_id,protocol_id,logged_at,created_at) VALUES (?,?,?,?,?)",
               (pid, eid, prot, "2026-01-01", "2026-01-01")); db.commit(); db.close()
    assert c.delete(f"/api/entries/{eid}").status_code == 200
    assert c.delete(f"/api/protocols/{prot}").status_code == 200
    db = database.get_db("Andy")
    row = db.execute("SELECT entry_id, protocol_id FROM bench_log_entries ORDER BY id DESC").fetchone()
    db.close()
    assert row["entry_id"] is None and row["protocol_id"] is None
    mk_entry(pid)  # the DB is not left locked after the deletes

def test_locked_entry_stays_frozen():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "L"}).json()["id"]
    eid = mk_entry(pid)
    assert c.post(f"/api/entries/{eid}/lock").status_code == 200
    up = c.post(f"/api/entries/{eid}/jobs/b1/upload", files={"file": ("a.txt", b"x")}, data={"tag": "job-output"})
    assert up.status_code == 423
    assert c.post("/api/import/activities", json={"entry_id": eid, "activities": [{"type": "x"}]}).status_code == 423
    assert c.delete(f"/api/projects/{pid}").status_code == 423
    assert c.get(f"/api/entries/{eid}").json()["activities"] == []

def test_same_name_attachments_both_kept():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "T"}).json()["id"]
    eid = mk_entry(pid)
    a1 = c.post(f"/api/entries/{eid}/attachments", files={"file": ("r.txt", b"one")}).json()
    a2 = c.post(f"/api/entries/{eid}/attachments", files={"file": ("r.txt", b"three")}).json()
    assert a1["name"] != a2["name"]
    assert c.get(f"/api/entries/{eid}/attachments/{a1['name']}").content == b"one"
    assert c.get(f"/api/entries/{eid}/attachments/{a2['name']}").content == b"three"

def test_stale_save_is_rejected():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "S"}).json()["id"]
    e = c.get(f"/api/entries/{mk_entry(pid)}").json()
    mine = {**e, "notes": "first"}
    assert c.put(f"/api/entries/{e['id']}", json=mine).status_code == 200
    stale = c.put(f"/api/entries/{e['id']}", json={**e, "notes": "second window"})  # same updated_at as before the first save
    assert stale.status_code == 409
    assert c.get(f"/api/entries/{e['id']}").json()["notes"] == "first"
    fresh = c.get(f"/api/entries/{e['id']}").json()
    assert c.put(f"/api/entries/{e['id']}", json={**fresh, "notes": "third"}).status_code == 200
    assert c.put(f"/api/entries/{e['id']}", json={"title": "t", "entry_date": "2026-01-01"}).status_code == 200  # no version sent: still allowed

def test_utf8_pdf_name_and_exact_protocol_usage():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "U"}).json()["id"]
    eid = c.post(f"/api/projects/{pid}/entries", json={"title": "β-Gal Reinigung", "entry_date": "2026-01-01"}).json()["id"]
    r = c.get(f"/api/entries/{eid}/pdf"); assert r.status_code == 200 and "filename*=UTF-8''" in r.headers["content-disposition"]
    ids = [c.post("/api/users/Andy/protocols", json={"title": f"P{i}"}).json()["id"] for i in range(11)]
    p1, p10 = next((a, b) for a in ids for b in ids if a != b and str(a) in str(b))  # e.g. 1 and 10: LIKE '%1%' matched both
    c.put(f"/api/entries/{eid}", json={"title": "x", "entry_date": "2026-01-01", "protocol_ids": [p10]})
    used = {p["id"]: p["used_in_count"] for p in c.get("/api/users/Andy/protocols").json()}
    assert used[p10] == 1 and used[p1] == 0

def test_inventory_import_german_csv_and_roundtrip():
    as_user("Andy")
    csv_de = "name;vendor;cat_number;quantity;unit;barcode;notes\nTris;Sigma;T1;1,5;kg;4012345;cold room\n".encode()
    r = c.post("/api/inventory/import", files={"file": ("inv.csv", csv_de)}); assert r.status_code == 200, r.text
    item = next(i for i in c.get("/api/inventory").json() if i["name"] == "Tris")
    assert item["quantity"] == 1.5 and item["barcode"] == "4012345" and item["notes"] == "cold room"
    out = c.get("/api/inventory/export").text
    assert c.post("/api/inventory/import", files={"file": ("back.csv", out.encode())}).status_code == 200  # own export imports again
    assert [i["barcode"] for i in c.get("/api/inventory").json() if i["name"] == "Tris"] == ["4012345"]

def test_example_protocols_make_no_validation_claim():
    import pathlib, re
    for p in pathlib.Path(__file__).parent.glob("protocols/[HCS]*.md"):
        t = p.read_text(); assert "LaBook Team" not in t and "validated on" not in t, p.name

def test_job_upload_leaves_no_partial_blob():
    as_user("Andy")
    pid = c.post("/api/users/Andy/projects", json={"name": "J"}).json()["id"]
    eid = mk_entry(pid)
    r = c.post(f"/api/entries/{eid}/jobs/b1/upload", files={"file": ("log.txt", b"job output")}, data={"tag": "job-output"})
    assert r.status_code == 200, r.text
    blobs = database.get_vault_dir("Andy", pid) / "blobs"
    assert [p.name for p in blobs.iterdir() if p.name.endswith(".part")] == []
    assert c.get(f"/api/entries/{eid}/jobs/b1/log.txt").content == b"job output"

def test_sync_folder_imports_examples_but_not_readme():
    as_user("Andy")
    r = c.post("/api/users/Andy/protocols/sync-folder"); assert r.status_code == 200, r.text
    titles = [p["title"] for p in c.get("/api/users/Andy/protocols").json()]
    assert "SDS-PAGE (Laemmli)" in titles and "README" not in titles, titles

if __name__ == "__main__":
    test_users_do_not_collide(); test_delete_with_references()
    test_locked_entry_stays_frozen(); test_same_name_attachments_both_kept()
    test_stale_save_is_rejected(); test_utf8_pdf_name_and_exact_protocol_usage()
    test_inventory_import_german_csv_and_roundtrip(); test_example_protocols_make_no_validation_claim()
    test_job_upload_leaves_no_partial_blob(); test_sync_folder_imports_examples_but_not_readme(); print("ok")
