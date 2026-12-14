"""Order list in shared-inventory client mode, the lab-share proxy, the ICS export, vault upload and the phone cookie."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config; set before importing main
import json, threading, http.server
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
got = []

class Host(http.server.BaseHTTPRequestHandler):  # stands in for the LaBook that shares its inventory
    def do_GET(self):
        got.append((self.path, self.headers.get("x-lab-token")))
        body = json.dumps([{"name": "Tris", "cat_number": "T-1", "quantity": 3}]).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass

def setup():
    assert c.post("/api/auth/register", json={"name": "Andy", "pin": "", "data_dir": _tmp + "/d"}).status_code == 200
    pid = c.post("/api/users/Andy/projects", json={"name": "P"}).json()["id"]
    proto = c.post("/api/users/Andy/protocols", json={"title": "Buffer"}).json()["id"]
    assert c.post(f"/api/users/Andy/protocols/{proto}/materials", json={"items": [{"name": "Tris", "cat_number": "T-1"}]}).status_code == 200
    assert c.post(f"/api/projects/{pid}/entries", json={"title": "E", "entry_date": "2026-01-05", "protocol_ids": [proto],
        "activities": [{"type": "Gel", "status": "planned", "date": "2026-02-03"}]}).status_code == 200
    return pid

def set_remote(url):
    cfg = database._load_config()
    if url: cfg["lab_db_remote"] = {"url": url, "token": "share"}
    else: cfg.pop("lab_db_remote", None)
    database._save_config(cfg)

def test_order_list_uses_the_host_inventory(pid):
    assert c.get("/api/users/Andy/order-list").json()[0]["missing"] is True  # local inventory is empty
    srv = http.server.HTTPServer(("127.0.0.1", 0), Host); threading.Thread(target=srv.serve_forever, daemon=True).start()
    set_remote(f"http://127.0.0.1:{srv.server_port}")
    try:
        assert c.get("/api/users/Andy/order-list").json()[0]["missing"] is False
        assert c.get("/api/inventory?x=1").json()[0]["name"] == "Tris"  # proxied
        assert got[-1] == ("/api/inventory?x=1", "share")
    finally: srv.shutdown(); srv.server_close()
    assert c.get("/api/users/Andy/order-list").status_code == 503  # host gone: say so, don't report everything as missing
    assert c.get("/api/inventory").status_code == 503
    set_remote(None)

def test_ics(pid):
    text = c.get(f"/api/projects/{pid}/planned/export.ics").text
    assert "BEGIN:VCALENDAR" in text and "DTSTART;VALUE=DATE:20260203" in text and "SUMMARY:Gel (E)" in text

def test_vault_upload(pid):
    vid = c.get(f"/api/projects/{pid}/vaults").json()[0]["id"]
    r = c.post(f"/api/vaults/{vid}/upload", files={"file": ("../../x y.txt", b"data")})
    assert r.status_code == 200, r.text
    assert os.path.exists(os.path.join(_tmp, "d", "vaults", str(pid), "files", "x_y.txt"))

def test_phone_cookie_is_secure_over_https(pid):
    cfg = database._load_config(); cfg["phone_token"] = "tok"; database._save_config(cfg)
    for scheme, secure in (("https", True), ("http", False)):
        phone = TestClient(main.app, base_url=f"{scheme}://192.168.1.20", client=("192.168.1.50", 5000))
        cookie = phone.get("/api/setup/status?t=tok").headers["set-cookie"].lower()
        assert ("; secure" in cookie) is secure, cookie

if __name__ == "__main__":
    p = setup()
    for t in (test_order_list_uses_the_host_inventory, test_ics, test_vault_upload, test_phone_cookie_is_secure_over_https): t(p)
    print("ok")
