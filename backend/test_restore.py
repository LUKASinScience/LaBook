"""Restore from backup: round trip, dry run, safety backup, and rejection of unsafe or invalid ZIPs."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = os.path.join(_tmp, "home")  # isolated config + lab.db; set before importing main
os.environ["HOME"] = os.environ["USERPROFILE"] = os.path.join(_tmp, "userhome")  # ~/Downloads -> temp
os.makedirs(os.path.join(_tmp, "userhome"))
import io, json, sqlite3, zipfile
from pathlib import Path
from fastapi.testclient import TestClient
import main, database

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))

def restore(data: bytes, confirm=False):
    return c.post("/api/backup/restore", files={"file": ("b.zip", data, "application/zip")},
                  data={"confirm": "true" if confirm else "false"})

def make_zip(entries: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for n, d in entries.items():
            z.writestr(n, d)
    return buf.getvalue()

def count(d):
    con = sqlite3.connect(d / "Andy.db")
    try: return con.execute("SELECT COUNT(*) FROM probe").fetchone()[0]
    finally: con.close()

def test_restore():
    data = Path(_tmp) / "data" / "Andy"
    database.create_user("Andy", "", str(data))
    db = database.get_db("Andy"); db.execute("CREATE TABLE probe(x)"); db.execute("INSERT INTO probe VALUES (1)"); db.commit(); db.close()
    (data / "uploads").mkdir()
    (data / "uploads" / "gel.txt").write_text("band at 55 kDa")
    before = count(data)
    out = Path(c.post("/api/backup").json()["path"])
    good = out.read_bytes()

    # change things after the backup
    (data / "uploads" / "gel.txt").write_text("changed")
    (data / "uploads" / "new.txt").write_text("added later")
    db = database.get_db("Andy"); db.execute("INSERT INTO probe VALUES (2)"); db.commit(); db.close()
    assert count(data) == before + 1

    # dry run: plan only, nothing touched
    r = restore(good)
    assert r.status_code == 200, r.text
    assert r.json()["users"] == [{"name": "Andy", "target": str(data.resolve()), "exists": True}]
    assert (data / "uploads" / "gel.txt").read_text() == "changed"

    # a new user's data folder from the ZIP must lie inside the home folder, otherwise a fixed folder is used
    evil = Path(_tmp) / "evil-target"
    r = restore(make_zip({"labook.config.json": json.dumps({"users": {"Serhat": str(evil)}}),
                          "Serhat/Serhat.db": (data / "Andy.db").read_bytes()}))
    assert r.status_code == 200, r.text
    tgt = Path(r.json()["users"][0]["target"])
    assert tgt != evil.resolve() and tgt.parent.name == "restored", tgt

    # invalid / unsafe zips are rejected and change nothing
    cfg = json.dumps({"users": {"Andy": str(data)}})
    db_bytes = (data / "Andy.db").read_bytes()
    for bad in [b"not a zip",
                make_zip({"Andy/Andy.db": db_bytes}),                                     # no config
                make_zip({"labook.config.json": cfg}),                                     # no db
                make_zip({"labook.config.json": cfg, "Andy/Andy.db": b"x" * 100}),         # not sqlite
                make_zip({"labook.config.json": cfg, "Andy/Andy.db": db_bytes, "Andy/../../evil.txt": "x"}),
                make_zip({"labook.config.json": cfg, "Andy/Andy.db": db_bytes, "/evil.txt": "x"}),
                make_zip({"labook.config.json": cfg, "Andy/Andy.db": db_bytes, "Serhat/x.txt": "x"}),
                make_zip({"labook.config.json": json.dumps({"users": {"..": str(data)}}), "../..db": db_bytes})]:
        r = restore(bad, confirm=True)
        assert r.status_code == 400, (r.status_code, r.text)
    # valid SQLite header but no users table: fails after staging, must roll back cleanly
    empty = Path(_tmp) / "empty.db"; con = sqlite3.connect(empty); con.execute("CREATE TABLE t(x)"); con.commit(); con.close()
    r = restore(make_zip({"labook.config.json": cfg, "Andy/Andy.db": empty.read_bytes()}), confirm=True)
    assert r.status_code == 400, r.text
    assert (data / "uploads" / "gel.txt").read_text() == "changed" and count(data) == before + 1
    assert not list(Path(_tmp).rglob("evil.txt"))
    assert sorted(p.name for p in data.parent.iterdir()) == ["Andy"], list(data.parent.iterdir())  # no staging/kept leftovers

    # real restore
    r = restore(good, confirm=True)
    assert r.status_code == 200, r.text
    j = r.json()
    assert (data / "uploads" / "gel.txt").read_text() == "band at 55 kDa"
    assert not (data / "uploads" / "new.txt").exists() and count(data) == before
    assert Path(j["safety_backup"]).is_file() and Path(_tmp) in Path(j["safety_backup"]).parents
    kept = Path(j["kept"][0])
    assert (kept / "uploads" / "new.txt").read_text() == "added later"  # nothing lost
    with zipfile.ZipFile(j["safety_backup"]) as z:
        assert z.read("Andy/uploads/new.txt") == b"added later"
    assert c.post("/api/auth/login", json={"name": "Andy", "pin": ""}).status_code == 200

    # a user not on this machine is restored into <home>/restored/<name> (never a path from the ZIP) and added to the config
    other = database.HOME / "restored" / "Serhat"
    database.create_user("Serhat", "", str(other))
    db = database.get_db("Serhat"); db.close()
    serhat_zip = make_zip({"labook.config.json": json.dumps({"users": {"Serhat": str(other)}}),
                           "Serhat/Serhat.db": (other / "Serhat.db").read_bytes()})
    cfgd = database._load_config(); cfgd["users"].pop("Serhat"); database._save_config(cfgd)
    assert restore(serhat_zip).status_code == 400  # folder exists and isn't Serhat's on this install: refuse
    for f in other.iterdir(): f.unlink()
    other.rmdir()
    r = restore(serhat_zip, confirm=True)
    assert r.status_code == 200, r.text
    assert (other / "Serhat.db").is_file() and database.get_user_data_dir("Serhat") == other

def test_lab_db_in_backup_and_no_secrets():
    import time; time.sleep(1.1)  # restore folders are stamped to the second
    cfg = database._load_config(); cfg["anthropic_api_key"] = "sk-test"; cfg["phone_token"] = "tok"; database._save_config(cfg)
    lab = database.get_lab_db(); lab.execute("INSERT INTO inventory_items (name,updated_at) VALUES ('Tris','2026-01-01')"); lab.commit(); lab.close()
    good = Path(c.post("/api/backup").json()["path"]).read_bytes()
    with zipfile.ZipFile(io.BytesIO(good)) as z:
        assert "lab.db" in z.namelist()
        assert json.loads(z.read("labook.config.json")) == {"users": cfg["users"]}  # no key, no token
    lab = database.get_lab_db(); lab.execute("DELETE FROM inventory_items"); lab.commit(); lab.close()
    assert restore(good, confirm=True).status_code == 200
    lab = database.get_lab_db()
    try: assert [r["name"] for r in lab.execute("SELECT name FROM inventory_items")] == ["Tris"]
    finally: lab.close()
    assert database._load_config()["anthropic_api_key"] == "sk-test"  # restore leaves current settings alone

def test_rename_retries_when_files_are_in_use():
    from routers import setup
    import time
    calls = []
    class P:
        name = "x"
        def rename(self, dst):
            calls.append(1)
            if len(calls) < 3: raise PermissionError("in use")
            return dst
    real, setup_time = time.sleep, setup.__dict__.get("time")
    time.sleep = lambda s: None  # don't wait in the test
    try: assert setup._rename(P(), "y") == "y" and len(calls) == 3
    finally: time.sleep = real
    class Never:
        name = "folder"
        def rename(self, dst): raise PermissionError("in use")
    time.sleep = lambda s: None
    try:
        setup._rename(Never(), "y"); assert False, "should give up"
    except setup.HTTPException as e: assert e.status_code == 409
    finally: time.sleep = real

if __name__ == "__main__":
    test_restore(); test_lab_db_in_backup_and_no_secrets(); test_rename_retries_when_files_are_in_use(); print("ok")
