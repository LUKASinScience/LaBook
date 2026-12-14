"""Inbox (upload/assign/423) and equipment booking (conflicts) — isolated via LABOOK_HOME."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def setup():
    data = os.path.join(_tmp, "data"); os.makedirs(data)
    assert c.post("/api/auth/register", json={"name": "u", "pin": "", "data_dir": data}).status_code == 200
    return c.post("/api/users/u/projects", json={"name": "P"}).json()["id"]

def test_inbox(pid):
    mk = lambda t: c.post(f"/api/projects/{pid}/entries", json={"entry_date": "2026-01-01", "title": t}).json()["id"]
    up = lambda n, d=b"x": c.post(f"/api/projects/{pid}/inbox/upload", files={"file": (n, d)}, data={"text": "cap"})
    r = up("../my photo.JPG"); assert r.status_code == 200, r.text
    img = r.json(); assert img["kind"] == "image" and "/" not in img["filename"] and " " not in img["filename"]
    assert up("evil.exe").status_code == 415
    assert up("a.png", b"0" * (25 * 1024 * 1024 + 1)).status_code == 413
    assert c.get(f"/api/inbox/{img['id']}/file").content == b"x"
    txt = c.post(f"/api/projects/{pid}/inbox/text", json={"text": "Puffer neu"}).json()
    assert len(c.get(f"/api/projects/{pid}/inbox").json()) == 2
    e = mk("A"); locked = mk("L"); assert c.post(f"/api/entries/{locked}/lock").status_code == 200
    assert c.post(f"/api/inbox/{img['id']}/assign", json={"entry_id": locked}).status_code == 423
    assert c.post(f"/api/inbox/{txt['id']}/assign", json={"entry_id": locked}).status_code == 423
    assert c.post(f"/api/inbox/{img['id']}/assign", json={"entry_id": e}).status_code == 200
    assert c.post(f"/api/inbox/{txt['id']}/assign", json={"entry_id": e}).status_code == 200
    got = c.get(f"/api/entries/{e}").json()
    assert len(got["attachments"]) == 1 and os.path.exists(got["attachments"][0]["path"]) and "Puffer neu" in got["notes"]
    assert c.get(f"/api/projects/{pid}/inbox").json() == []
    t2 = c.post(f"/api/projects/{pid}/inbox/text", json={"text": "weg"}).json()
    assert c.delete(f"/api/inbox/{t2['id']}").status_code == 200

def test_booking(pid):
    rid = c.post(f"/api/projects/{pid}/resources", json={"name": "Krios"}).json()["id"]
    r2 = c.post(f"/api/projects/{pid}/resources", json={"name": "Vitrobot"}).json()["id"]
    bk = lambda s, e, r=rid: c.post("/api/bookings", json={"resource_id": r, "start": s, "end": e, "title": "t"})
    a = bk("2026-03-01T09:00", "2026-03-01T12:00"); assert a.status_code == 200
    x = bk("2026-03-01T11:00", "2026-03-01T13:00")
    assert x.status_code == 409 and x.json()["detail"]["conflict"]["id"] == a.json()["id"]
    assert bk("2026-03-01T12:00", "2026-03-01T13:00").status_code == 200   # adjacent
    assert bk("2026-03-01T08:00", "2026-03-01T09:00").status_code == 200   # adjacent before
    assert bk("2026-03-01T10:00", "2026-03-01T11:00", r2).status_code == 200  # other resource
    assert bk("2026-03-02T10:00", "2026-03-02T10:00").status_code == 400
    assert bk("2026-03-02T11:00", "2026-03-02T10:00").status_code == 400
    assert bk("nonsense", "2026-03-02T10:00").status_code == 400
    # update without self-conflict, but not into a neighbour
    bid = a.json()["id"]
    u = lambda s, e: c.put(f"/api/bookings/{bid}", json={"resource_id": rid, "start": s, "end": e})
    assert u("2026-03-01T09:30", "2026-03-01T12:00").status_code == 200
    assert u("2026-03-01T09:00", "2026-03-01T12:30").status_code == 409
    assert len(c.get(f"/api/projects/{pid}/bookings").json()) == 4
    assert c.delete(f"/api/bookings/{bid}").status_code == 200

if __name__ == "__main__":
    p = setup(); test_inbox(p); test_booking(p); print("ok")
