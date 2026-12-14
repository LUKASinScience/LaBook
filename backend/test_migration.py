"""A database written by LaBook 0.4.0 still opens with the current code and keeps all its data."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import os, sqlite3, tempfile
from pathlib import Path
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # isolated config; set before importing main
from fastapi.testclient import TestClient
import main

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
FIX = Path(__file__).parent / "fixtures"

def test_v040_database_opens_and_keeps_its_data():
    data = Path(_tmp) / "data"; data.mkdir()
    for sql, dest in (("v0.4.0_Lukas.sql", data / "Lukas.db"), ("v0.4.0_lab.sql", Path(_tmp) / "home" / "lab.db")):
        dest.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(dest); con.executescript((FIX / sql).read_text()); con.close()
    # adopt the existing database (what "open another database" does), then sign in with its PIN
    assert c.post("/api/auth/register", json={"name": "Lukas", "pin": "", "data_dir": str(data)}).status_code == 200
    assert c.post("/api/auth/login", json={"name": "Lukas", "pin": "0000"}).status_code == 401  # PIN kept
    assert c.post("/api/auth/login", json={"name": "Lukas", "pin": "4711"}).status_code == 200
    pid = c.get("/api/users/Lukas/projects").json()[0]["id"]
    titles = {e["title"] for e in c.get(f"/api/projects/{pid}/entries").json()}
    assert titles == {"Alpha", "Beta", "Planned one"}, titles  # the planned item became an entry
    alpha = next(e for e in c.get(f"/api/projects/{pid}/entries").json() if e["title"] == "Alpha")
    acts = c.get(f"/api/entries/{alpha['id']}").json()["activities"]
    assert [a["type"] for a in acts] == ["PCR", "Cell Culture"], acts
    assert c.get(f"/api/entries/{alpha['id']}/pdf").status_code == 200
    assert [p["title"] for p in c.get("/api/users/Lukas/protocols").json()] == ["Test protocol"]
    assert len(c.get("/api/stocks").json()) == 1
    for path in ("cell-lines", "samples", "grid-boxes", "resources", "inbox"):
        assert len(c.get(f"/api/projects/{pid}/{path}").json()) == 1, path
    assert (data / "Lukas.db.pre-planning-migration").is_file()  # safety copy before the planning migration

if __name__ == "__main__":
    test_v040_database_opens_and_keeps_its_data(); print("ok")
