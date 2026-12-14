"""Host/Origin checks (DNS rebinding, cross-site writes), lab-share client lockdown, CSP header, owner-only config."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import os, stat, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config; set before importing main
from fastapi.testclient import TestClient
import main, database

local = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
lan = TestClient(main.app, client=("192.168.1.50", 5000))

def test_rebinding_host_refused():
    assert local.get("/api/setup/status").status_code == 200
    assert local.get("/api/setup/status", headers={"Host": "localhost:8080"}).status_code == 200
    assert local.get("/api/setup/status", headers={"Host": "evil.example:8080"}).status_code == 403

def test_cross_site_write_refused():
    body = {"name": "x", "pin": "", "data_dir": _tmp + "/x"}
    assert local.post("/api/auth/register", json=body, headers={"Origin": "https://evil.example"}).status_code == 403
    assert local.post("/api/auth/register", json=body, headers={"Origin": "null"}).status_code == 403
    ok = local.post("/api/auth/register", json=body, headers={"Origin": "http://localhost:5173"})  # Vite dev server
    assert ok.status_code == 200, ok.text
    assert local.get("/api/setup/status", headers={"Origin": "https://evil.example"}).status_code == 200  # reads without cookies-based CSRF risk stay allowed

def test_csp_on_index():
    r = local.get("/")
    if r.status_code == 200:  # needs a built UI (frontend/dist)
        csp = r.headers["content-security-policy"]
        assert "script-src 'self'" in csp and "object-src 'none'" in csp and "google" not in csp

def test_lab_share_client_is_closed_to_the_lan():
    cfg = database._load_config(); cfg["lab_db_remote"] = {"url": "http://127.0.0.1:9", "token": "t"}; database._save_config(cfg)
    assert lan.get("/api/inventory").status_code == 404  # was proxied to the host without any token

def test_config_owner_only():
    if os.name == "nt": return  # Windows has no POSIX file modes
    mode = stat.S_IMODE(os.stat(database.CONFIG_PATH).st_mode)
    assert mode == 0o600, oct(mode)

def test_register_name_cannot_escape_the_data_folder():
    for bad in ("../x", "a/b", ".hidden", "a\\b"):
        r = local.post("/api/auth/register", json={"name": bad, "pin": "", "data_dir": _tmp + "/n"})
        assert r.status_code == 400, (bad, r.status_code)

def test_register_existing_name_keeps_the_first_folder():
    a, b = _tmp + "/first", _tmp + "/second"
    assert local.post("/api/auth/register", json={"name": "Dup", "pin": "", "data_dir": a}).status_code == 200
    assert local.post("/api/auth/register", json={"name": "Dup", "pin": "", "data_dir": a}).status_code == 200  # same folder: harmless
    r = local.post("/api/auth/register", json={"name": "Dup", "pin": "", "data_dir": b})
    assert r.status_code == 409, r.status_code
    assert str(database.get_user_data_dir("Dup").resolve()) == str(__import__("pathlib").Path(a).resolve())
    assert not os.path.exists(b)  # nothing was created in the second folder

def test_login_locks_after_wrong_pins():
    assert local.post("/api/auth/register", json={"name": "Pin", "pin": "1234", "data_dir": _tmp + "/pin"}).status_code == 200
    codes = [local.post("/api/auth/login", json={"name": "Pin", "pin": "0000"}).status_code for _ in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429, codes
    assert local.post("/api/auth/login", json={"name": "Pin", "pin": "1234"}).status_code == 429  # even the right PIN waits

def test_lab_share_url_must_be_plain_host():
    import threading, http.server
    class H(http.server.BaseHTTPRequestHandler):  # an "internal service" that answers 200 on any path
        def do_GET(self): self.send_response(200); self.send_header("Content-Length", "2"); self.end_headers(); self.wfile.write(b"[]")
        def log_message(self, *a): pass
    srv = http.server.HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    try:
        for bad in (base + "/admin#", f"http://u:p@127.0.0.1:{srv.server_port}", "ftp://127.0.0.1", base + "/x?y=1"):
            assert local.post("/api/lab-share/client/connect", json={"url": bad, "token": "t"}).status_code == 400, bad
        assert local.post("/api/lab-share/client/connect", json={"url": base, "token": "t"}).status_code == 200  # a plain address still works
    finally: srv.shutdown()
    cfg = database._load_config(); cfg.pop("lab_db_remote", None); database._save_config(cfg)

def test_pdf_ignores_markup_in_user_text():
    from pdf_export import generate_pdf
    pdf = generate_pdf({"title": "<img src='file:///etc/hosts'/> & <b>x", "entry_date": "2026-01-01", "notes": "<unclosed <a href=",
                        "activities": [], "attachments": [], "project_name": "<p>"})
    assert pdf[:4] == b"%PDF"

def test_desktop_token_gates_loopback_only():
    os.environ["LABOOK_TOKEN"] = "s3cret-token"
    try:
        c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000), follow_redirects=False)
        assert c.get("/api/setup/status").status_code == 401                       # another local program / browser tab
        assert c.get("/api/setup/status", headers={"Cookie": "lb_auth=wrong"}).status_code == 401
        assert c.get("/api/setup/status?t=wrong").status_code == 401
        r = c.get("/api/setup/status?t=s3cret-token")                              # the shell's first visit
        assert r.status_code == 303 and "lb_auth=s3cret-token" in r.headers["set-cookie"] and "httponly" in r.headers["set-cookie"].lower()
        assert r.headers["location"] == "/api/setup/status"                       # token is removed from the URL
        assert c.get("/api/setup/status", headers={"Cookie": "lb_auth=s3cret-token"}).status_code == 200
        assert lan.get("/api/setup/status").status_code == 404                     # LAN peers still follow the old rules
    finally: os.environ.pop("LABOOK_TOKEN")

if __name__ == "__main__":
    test_rebinding_host_refused(); test_cross_site_write_refused(); test_csp_on_index()
    test_lab_share_client_is_closed_to_the_lan(); test_config_owner_only()
    test_register_name_cannot_escape_the_data_folder(); test_register_existing_name_keeps_the_first_folder(); test_login_locks_after_wrong_pins(); test_lab_share_url_must_be_plain_host(); test_pdf_ignores_markup_in_user_text(); test_desktop_token_gates_loopback_only(); print("ok")
