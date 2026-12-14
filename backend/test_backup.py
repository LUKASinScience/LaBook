"""Backup ZIP can be restored: config, DB content and uploaded files survive the round trip."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config + lab.db; must be set before importing main
# The backup lands in ~/Downloads: point it at the temp dir (HOME on macOS/Linux, USERPROFILE on Windows)
os.environ["HOME"] = os.environ["USERPROFILE"] = _tmp + "/userhome"
os.makedirs(_tmp + "/userhome")
import json, sqlite3, zipfile
from pathlib import Path
from fastapi.testclient import TestClient
import main, database

def test_backup():
    data = Path(_tmp) / "data"; data.mkdir()
    db = sqlite3.connect(data / "u.db"); db.execute("CREATE TABLE t(x)"); db.execute("INSERT INTO t VALUES (42)"); db.commit(); db.close()
    (data / "uploads").mkdir(); (data / "uploads" / "gel.txt").write_text("band at 55 kDa")
    database.set_user_data_dir("u", str(data))
    c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    assert c.get("/api/backup/status").json() == {"last_backup": None, "days_ago": None}
    r = c.post("/api/backup")
    assert r.status_code == 200, r.text
    out = Path(r.json()["path"])
    assert c.get("/api/backup/status").json()["days_ago"] == 0
    assert Path(_tmp) in out.parents, out  # never touch the real Downloads folder
    with zipfile.ZipFile(out) as z:
        names = z.namelist()
        restored = Path(_tmp) / "restored"
        z.extractall(restored)
    # actually restore: DB readable with its content, upload intact, config maps the user
    assert sqlite3.connect(restored / "u" / "u.db").execute("SELECT x FROM t").fetchone() == (42,)
    assert (restored / "u" / "uploads" / "gel.txt").read_text() == "band at 55 kDa"
    assert "u" in json.loads((restored / "labook.config.json").read_text())["users"]
    assert "labook.config.json" in names and any(n.endswith(".db") for n in names), names[:5]

if __name__ == "__main__":
    test_backup(); print("ok")
