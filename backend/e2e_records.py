"""Cross-repo check: records written by ScriptOS, reliontree and CryoSTAR-Base are saved as LaBook entries.

Run: labook_env/bin/python e2e_records.py  (sibling checkouts ../../{ScriptOS,reliontree,CryoSTAR-Base};
SCRIPTOS_PYTHON = a python with ScriptOS' dependencies). Synthetic data, temp database.
"""
import json, os, subprocess, sys, tempfile
from pathlib import Path

tmp = Path(tempfile.mkdtemp())
os.environ["LABOOK_HOME"] = str(tmp / "labook")  # before any LaBook import: never touch real data
root = Path(__file__).resolve().parents[2]
so_py = os.environ.get("SCRIPTOS_PYTHON", str(root / "ScriptOS/.venv/bin/python"))


def run(python, repo, *args, cwd=tmp):  # args: what follows the python executable
    env = {**os.environ, "HOME": str(tmp), "PYTHONPATH": f"{repo}/src{os.pathsep}{repo}"}
    r = subprocess.run([python, *args], cwd=cwd, env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return r.stdout


# ScriptOS
(tmp / "hello.py").write_text("print('hi')\n")
run(so_py, root / "ScriptOS", "-m", "scriptos.cli", "run", "--record", "hello.py")
scriptos_rec = next(tmp.rglob("*.runrecord.json"))

# reliontree
proj = tmp / "relion"
(proj / "Import/job001").mkdir(parents=True)
(proj / "default_pipeline.star").write_text(
    "data_pipeline_processes\n\nloop_\n_rlnPipeLineProcessName\n_rlnPipeLineProcessAlias\n"
    "_rlnPipeLineProcessTypeLabel\n_rlnPipeLineProcessStatusLabel\nImport/job001/ None relion.import Succeeded\n\n")
(proj / "Import/job001/job.star").write_text(
    "data_joboptions_values\n\nloop_\n_rlnJobOptionVariable\n_rlnJobOptionValue\nfn_in a.tif\n\n")
run(sys.executable, root / "reliontree", "-m", "reliontree.cli", "tree", str(proj), "--format", "record", "-o", str(tmp / "tree.json"))

# CryoSTAR-Base
cs = tmp / "cryo"
(cs / "cryostarbase/jobs").mkdir(parents=True)
(cs / "cryostarbase.json").write_text("{}")
(cs / "cryostarbase/jobs/J001.json").write_text(json.dumps({"job_type": "import", "status": "completed"}))
(tmp / "cryo.json").write_text(run(sys.executable, root / "CryoSTAR-Base", "-c", "from cryostarbase.cli import main; main()", "--export-record", str(cs)))

from fastapi.testclient import TestClient
import main

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
(tmp / "data").mkdir()
assert c.post("/api/auth/register", json={"name": "u", "pin": "", "data_dir": str(tmp / "data")}).status_code == 200
pid = c.post("/api/users/u/projects", json={"name": "P"}).json()["id"]
for f in (scriptos_rec, tmp / "tree.json", tmp / "cryo.json"):
    raw = f.read_bytes()
    assert str(tmp) not in raw.decode(), f"absolute path in {f.name}"
    r = c.post(f"/api/projects/{pid}/provenance/entry?confirm=true", content=raw)
    assert r.status_code == 200, (f.name, r.text)
    print("saved:", json.loads(raw)["source"])
assert len(c.get(f"/api/projects/{pid}/entries").json()) == 3
print("ok")
