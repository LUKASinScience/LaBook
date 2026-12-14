"""PIN hashing: salted scrypt, legacy SHA-256 still accepted and upgraded on login, lockout after wrong PINs."""
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = os.path.join(_tmp, "home")  # isolated config; set before importing main
import hashlib, types
from fastapi.testclient import TestClient
import main, database
from routers import auth

def stored(name):
    db = database.get_db(name)
    try: return db.execute("SELECT pin_hash FROM users WHERE name=?", (name,)).fetchone()[0]
    finally: db.close()

def test_pin():
    h1, h2 = database.hash_pin("1234"), database.hash_pin("1234")
    assert h1.startswith("scrypt$") and h1 != h2  # salted
    assert database.verify_pin("1234", h1) and not database.verify_pin("1235", h1)
    assert database.verify_pin("", "") and not database.verify_pin("x", "scrypt$broken")

    database.create_user("Lukas", "1234", os.path.join(_tmp, "Lukas"))
    db = database.get_db("Lukas")  # simulate an old install: unsalted SHA-256
    db.execute("UPDATE users SET pin_hash=?", (hashlib.sha256(b"1234").hexdigest(),)); db.commit(); db.close()

    c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    login = lambda pin: c.post("/api/auth/login", json={"name": "Lukas", "pin": pin})
    assert login("1234").status_code == 200
    assert stored("Lukas").startswith("scrypt$")  # upgraded in place
    assert login("1234").status_code == 200       # and the new hash works

    t = [1000.0]
    auth.time = types.SimpleNamespace(monotonic=lambda: t[0])  # fake clock
    for _ in range(auth.MAX_FAILS):
        assert login("0000").status_code == 401
    r = login("1234")
    assert r.status_code == 429 and "Retry-After" in r.headers  # locked even with the right PIN
    t[0] += auth.LOCK_BASE + 1
    assert login("0000").status_code == 401          # lock expired; this failure doubles the wait
    t[0] += auth.LOCK_BASE + 1
    assert login("1234").status_code == 429          # 2 * LOCK_BASE not yet over
    t[0] += auth.LOCK_BASE
    assert login("1234").status_code == 200          # success resets the counter
    assert login("0000").status_code == 401

if __name__ == "__main__":
    test_pin(); print("ok")
