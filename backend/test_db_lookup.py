"""The shared id lookup: a failed write is reported as a server error, not as "not found" (or retried elsewhere)."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config; set before importing main
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000), raise_server_exceptions=False)

def test_write_error_is_not_404():
    assert c.post("/api/auth/register", json={"name": "Andy", "pin": "", "data_dir": _tmp + "/d"}).status_code == 200
    pid = c.post("/api/users/Andy/projects", json={"name": "P"}).json()["id"]
    assert c.put("/api/projects/999", json={"name": "x"}).status_code == 404
    db = database.get_db("Andy")
    db.execute("CREATE TRIGGER full BEFORE UPDATE ON projects BEGIN SELECT RAISE(ABORT, 'disk full'); END"); db.commit(); db.close()
    assert c.put(f"/api/projects/{pid}", json={"name": "x"}).status_code in (400, 500)  # an integrity error is a 400 now, never a 404

if __name__ == "__main__":
    test_write_error_is_not_404(); print("ok")
