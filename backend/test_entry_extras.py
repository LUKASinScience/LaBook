"""Entry sign-off (lock + hash), status and [[links]] — isolated via LABOOK_HOME."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def test_flow():
    data = os.path.join(_tmp, "data"); os.makedirs(data)
    assert c.post("/api/auth/register", json={"name": "u", "pin": "", "data_dir": data}).status_code == 200
    pid = c.post("/api/users/u/projects", json={"name": "P"}).json()["id"]
    mk = lambda **kw: c.post(f"/api/projects/{pid}/entries", json={"entry_date": "2026-01-01", **kw}).json()
    a = mk(title="Grid prep A", notes="see [[Screening B]] and [[Missing]]")
    b = mk(title="Screening B", notes="done")
    # links
    la = c.get(f"/api/entries/{a['id']}/links").json()
    assert {o["title"]: o["id"] for o in la["outgoing"]} == {"Screening B": b["id"], "Missing": None}
    assert [x["id"] for x in c.get(f"/api/entries/{b['id']}/links").json()["backlinks"]] == [a["id"]]
    # status
    assert c.put(f"/api/entries/{a['id']}/status", json={"status": "analysed"}).status_code == 200
    assert c.put(f"/api/entries/{a['id']}/status", json={"status": "bogus"}).status_code == 400
    # lock: verify ok, then frozen
    assert c.post(f"/api/entries/{a['id']}/lock").status_code == 200
    assert c.post(f"/api/entries/{a['id']}/lock").status_code == 409
    v = c.get(f"/api/entries/{a['id']}/verify").json(); assert v["ok"] and len(v["locked_hash"]) == 64
    assert c.put(f"/api/entries/{a['id']}", json={"title": "x", "entry_date": "2026-01-01"}).status_code == 423
    assert c.delete(f"/api/entries/{a['id']}").status_code == 423
    assert c.put(f"/api/entries/{a['id']}/status", json={"status": ""}).status_code == 423
    # tampering directly in the DB is detected
    db = database.get_db("u"); db.execute("UPDATE entries SET notes='changed' WHERE id=?", (a["id"],)); db.commit()
    assert not c.get(f"/api/entries/{a['id']}/verify").json()["ok"]

def test_kinds_mentions_duplicate():
    pid = c.post("/api/users/u/projects", json={"name": "P2"}).json()["id"]
    mk = lambda **kw: c.post(f"/api/projects/{pid}/entries", json={"entry_date": "2026-01-01", **kw}).json()
    smp = c.post(f"/api/projects/{pid}/samples", json={"name": "Lysate"}).json()
    c.post("/api/users/u/protocols", json={"title": "Gel run"})
    prot = c.get("/api/users/u/protocols").json()[0]
    c.post("/api/users/u/protocols", json={"title": "Shared"}); 
    c.post(f"/api/projects/{pid}/samples", json={"name": "Shared"})
    ent = mk(title="Shared", notes="x")
    a = mk(title="A", notes="use [[lysate]], [[GEL RUN]], [[Shared]], [[nope]]",
           activities=[{"type": "x", "notes": "again [[Lysate]]"}], paper_ids=[1], protocol_ids=[prot["id"]])
    out = {o["title"]: (o["kind"], o["id"]) for o in c.get(f"/api/entries/{a['id']}/links").json()["outgoing"]}
    assert out["lysate"] == ("sample", smp["id"]) and out["GEL RUN"] == ("protocol", prot["id"])
    assert out["Shared"] == ("entry", ent["id"]) and out["nope"] == (None, None)
    assert [m["id"] for m in c.get(f"/api/samples/{smp['id']}/mentions").json()] == [a["id"]]
    assert [m["id"] for m in c.get(f"/api/protocols/{prot['id']}/mentions").json()] == [a["id"]]
    # duplicate a locked entry
    db = database.get_db("u"); db.execute("UPDATE entries SET attachments='[{\"name\":\"f\"}]' WHERE id=?", (a["id"],)); db.commit()
    c.put(f"/api/entries/{a['id']}/status", json={"status": "running"}); c.post(f"/api/entries/{a['id']}/lock")
    d = c.post(f"/api/entries/{a['id']}/duplicate").json()
    assert d["id"] != a["id"] and d["title"] == "A (copy)" and d["status"] == "planned"
    assert not d["locked_at"] and not d["locked_hash"] and d["attachments"] == []
    assert d["notes"] == a["notes"] and d["activities"] == a["activities"] and d["protocol_ids"] == [prot["id"]]
    o = c.get(f"/api/entries/{a['id']}").json()
    assert o["locked_at"] and o["status"] == "running" and o["attachments"] and o["title"] == "A"


def test_move_activity():
    pid = c.post("/api/users/u/projects", json={"name": "P3"}).json()["id"]
    mk = lambda **kw: c.post(f"/api/projects/{pid}/entries", json={"entry_date": "2026-01-01", **kw}).json()
    a = mk(title="A"); b = mk(title="B")
    up = c.post(f"/api/entries/{a['id']}/attachments", files={"file": ("gel.txt", b"x")}).json()
    acts = [{"type": "PCR", "files": [{"name": "gel.txt", "tag": "file"}]}, {"type": "Western Blot"}]
    c.put(f"/api/entries/{a['id']}", json={"title": "A", "entry_date": "2026-01-01", "activities": acts})
    r = c.post(f"/api/entries/{a['id']}/activities/0/move", json={"target_id": b["id"]}).json()
    assert [x["type"] for x in r["source"]["activities"]] == ["Western Blot"] and r["source"]["attachments"] == []
    assert [x["type"] for x in r["target"]["activities"]] == ["PCR"] and r["target"]["attachments"][0]["name"] == "gel.txt"
    assert c.get(f"/api/entries/{b['id']}/attachments/gel.txt").status_code == 200
    assert c.get(f"/api/entries/{a['id']}/attachments/gel.txt").status_code == 404
    assert c.post(f"/api/entries/{a['id']}/activities/5/move", json={"target_id": b["id"]}).status_code == 404
    assert c.post(f"/api/entries/{a['id']}/activities/0/move", json={"target_id": a["id"]}).status_code == 400

if __name__ == "__main__":
    test_flow(); test_kinds_mentions_duplicate(); test_move_activity(); print("ok")
