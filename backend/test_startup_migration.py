"""Backend start migrates every known user DB (a restored browser session skips login)."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main
from database import get_db

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
d = os.path.join(_tmp, "Lukas"); os.makedirs(d)
assert c.post("/api/auth/register", json={"name": "Lukas", "pin": "", "data_dir": d}).status_code == 200
db = get_db("Lukas"); db.execute("DROP TABLE purif_steps"); db.execute("DROP TABLE purif_workflows"); db.commit(); db.close()
with TestClient(main.app):  # entering the context runs the startup hook
    pass
assert get_db("Lukas").execute("SELECT count(*) FROM sqlite_master WHERE name='purif_workflows'").fetchone()[0] == 1
print("ok")
