"""Phone pairing: a non-loopback client gets in only with the current token."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config + lab.db; must be set before importing main
from fastapi.testclient import TestClient
import main
from database import _load_config, _save_config

phone = TestClient(main.app, client=("192.168.1.50", 5000))
mac = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def test_phone_access():
    cfg = _load_config(); old = dict(cfg)
    try:
        assert phone.get("/api/lan-ip").status_code == 404          # off
        mac.post("/api/setup/mobile-scanning", json={"enabled": True})
        tok = mac.get("/api/lan-ip").json()["token"]
        assert tok
        assert phone.get("/api/lan-ip").status_code == 404           # no token
        assert phone.get("/api/lan-ip?t=wrong").status_code == 404
        assert phone.get(f"/api/lan-ip?t={tok}").status_code == 200  # token
        assert phone.get("/api/lan-ip").status_code == 200           # cookie now set
        mac.post("/api/setup/mobile-scanning", json={"enabled": False})
        assert phone.get(f"/api/lan-ip?t={tok}").status_code == 404  # revoked
    finally:
        _save_config(old)

if __name__ == "__main__":
    test_phone_access(); print("ok")
