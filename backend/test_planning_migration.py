"""Placeholder -> planned-activity migration: backup, flag-not-delete, idempotent rerun, .ics — isolated via LABOOK_HOME.
Run: backend/labook_env/bin/python backend/test_planning_migration.py"""
import os, sys, json, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = os.path.join(_tmp, "home")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def reg(name):
    data = os.path.join(_tmp, name); os.makedirs(data)
    assert c.post("/api/auth/register", json={"name": name, "pin": "", "data_dir": data}).status_code == 200
    return data, c.post(f"/api/users/{name}/projects", json={"name": "P"}).json()["id"]

def test_no_placeholders():
    data, pid = reg("Andy")
    assert c.post("/api/auth/login", json={"name": "Andy", "pin": ""}).status_code == 200
    assert not os.path.exists(os.path.join(data, "Andy.db.pre-planning-migration"))
    # direct DB read: project ids repeat across per-user DBs, so the API would resolve pid to the first user
    assert database.get_db("Andy").execute("SELECT COUNT(*) FROM entries").fetchone()[0] == 0

def test_migration():
    data, pid = reg("Lukas")
    cl = c.post(f"/api/projects/{pid}/cell-lines", json={"name": "HEK293"}).json()
    c.post("/api/users/Lukas/protocols", json={"title": "Split"})
    prot = c.get("/api/users/Lukas/protocols").json()[0]["id"]
    a = c.post(f"/api/projects/{pid}/planned", json={"title": "Passage", "planned_date": "2026-12-01", "notes": "T75",
               "protocol_ids": [prot], "cell_line_id": cl["id"], "repeat_every_days": 3, "repeat_count": 2}).json()
    done = c.post(f"/api/projects/{pid}/planned", json={"title": "Old", "planned_date": "2026-11-01"}).json()
    assert c.post(f"/api/planned/{done['id']}/convert").status_code == 200  # done -> must stay untouched
    assert len(c.get(f"/api/projects/{pid}/planned").json()) == 4

    for _ in range(2):  # second login must not duplicate anything
        assert c.post("/api/auth/login", json={"name": "Lukas", "pin": ""}).status_code == 200
        entries = c.get(f"/api/projects/{pid}/entries").json()
        migrated = [e for e in entries if e["title"] == "Passage"]
        assert len(migrated) == 3, len(migrated)
        assert sorted(e["entry_date"] for e in migrated) == ["2026-12-01", "2026-12-04", "2026-12-07"]

    e = next(x for x in migrated if x["entry_date"] == "2026-12-01")
    assert e["notes"] == "T75" and e["protocol_ids"] == [prot]
    [act] = e["activities"]
    assert act["status"] == "planned" and act["date"] == "2026-12-01" and act["type"] == "Cell Culture"
    assert act["details"] == {"Notes": "T75", "Cell Line": "HEK293"} and act["cell_line_id"] == cl["id"]
    assert act["protocol_id"] == prot

    # placeholders kept (flagged), hidden from the list; the done one stays visible as before
    db = database.get_db("Lukas")
    rows = db.execute("SELECT id, status, migrated_entry_id FROM planned_experiments").fetchall()
    assert len(rows) == 4
    assert {r["id"] for r in rows if r["migrated_entry_id"]} == {r["id"] for r in rows if r["status"] != "done"}
    assert [p["id"] for p in c.get(f"/api/projects/{pid}/planned").json()] == [done["id"]]
    db.close()

    bak = os.path.join(data, "Lukas.db.pre-planning-migration")
    import sqlite3
    b = sqlite3.connect(bak)
    assert b.execute("SELECT COUNT(*) FROM planned_experiments").fetchone()[0] == 4
    assert b.execute("SELECT COUNT(*) FROM planned_experiments WHERE migrated_entry_id IS NOT NULL").fetchone()[0] == 0
    b.close()

    ics = c.get(f"/api/projects/{pid}/planned/export.ics").text
    assert ics.count("SUMMARY:Cell Culture (Passage)") == 3 and "SUMMARY:Old" in ics

if __name__ == "__main__":
    test_migration(); test_no_placeholders(); print("ok")  # Lukas first: his pid wins the lookup
