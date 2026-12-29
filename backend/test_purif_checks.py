"""Purification tests per step: limits decide pass/fail, skip needs a reason, files are hashed, reference comparison opens a test."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import hashlib, math, os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main
from database import get_db

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))


def csv_peak(apex_ml):
    lines = ["Run F", "UV 1_280\t\tCond\t\tFraction", "ml\tmAU\tml\tmS/cm\tml\t"]
    for i in range(300):
        ml = i * 0.1
        uv = 100 * math.exp(-0.5 * ((ml - apex_ml) / 0.8) ** 2)
        lines.append("\t".join(["%.1f" % ml, "%.3f" % uv, "%.1f" % ml, "15.0", "%.1f" % ml, str(i // 10) if i % 10 == 0 else ""]))
    return "\n".join(lines).encode()


def run(pid, apex, tech="IMAC"):
    return c.post(f"/api/projects/{pid}/chrom/runs", files={"file": ("run.csv", csv_peak(apex))},
                  data={"technique": tech, "path_cm": "0.2"}).json()["id"]


_user = []


def setup(_name=None):
    # one user for the whole file: ids are looked up across user databases, so a second user would collide on ids
    if not _user:
        d = os.path.join(_tmp, "Lukas"); os.makedirs(d)
        assert c.post("/api/auth/register", json={"name": "Lukas", "pin": "", "data_dir": d}).status_code == 200
        _user.append("Lukas")
    pid = c.post("/api/users/Lukas/projects", json={"name": "p"}).json()["id"]
    eid = c.post(f"/api/projects/{pid}/entries", json={"title": "Day", "entry_date": "2026-11-21"}).json()["id"]
    return pid, eid


def new_wf(pid, eid, **kw):
    r = c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "name": "W", **kw})
    assert r.status_code == 200, r.text
    return r.json()


def test_reference_flow_and_checks():
    pid, eid = setup("Lukas")
    ref_run, bad_run = run(pid, 15), run(pid, 30)
    ref = new_wf(pid, eid)
    ref = c.post(f"/api/purif/workflows/{ref['id']}/steps", json={"strategy_step": "Capture", "column_name": "HisTrap", "chrom_run_id": ref_run}).json()
    sid = ref["steps"][0]["id"]
    # a test with limits: the value decides
    w = c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "SDS-PAGE", "unit": "%", "limit_min": 95}).json()
    cid = w["steps"][0]["checks"][0]["id"]
    assert c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "Nonsense"}).status_code == 400
    assert c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "DLS", "limit_min": 5, "limit_max": 1}).status_code == 400
    ch = lambda w: w["steps"][0]["checks"][0]
    assert ch(c.put(f"/api/purif/checks/{cid}", json={"kind": "SDS-PAGE", "value": 96, "limit_min": 95}).json())["status"] == "pass"
    assert ch(c.put(f"/api/purif/checks/{cid}", json={"kind": "SDS-PAGE", "value": 90, "limit_min": 95}).json())["status"] == "fail"
    # skip needs a reason; who is stored
    assert c.post(f"/api/purif/checks/{cid}/skip", json={"reason": "  "}).status_code == 400
    sk = ch(c.post(f"/api/purif/checks/{cid}/skip", json={"reason": "gel ran out"}).json())
    assert sk["status"] == "skipped" and sk["skipped_by"] == "Lukas" and sk["skip_reason"] == "gel ran out"
    # a file is hashed at upload and the hash is checked again on every read
    data = b"fake gel image"
    up = ch(c.post(f"/api/purif/checks/{cid}/file", files={"file": ("../gel 1.png", data)}).json())
    assert up["file_name"] == "gel_1.png" and up["file_sha256"] == hashlib.sha256(data).hexdigest() and up["file_intact"] is True
    assert c.get(f"/api/purif/checks/{cid}/file").content == data
    path = get_db("Lukas").execute("SELECT file_path FROM purif_checks WHERE id=?", (cid,)).fetchone()[0]
    open(path, "wb").write(b"swapped")
    assert ch(c.get(f"/api/purif/workflows/{ref['id']}").json())["file_intact"] is False
    # reference: only a marked workflow can be used, and the same run gives no new test
    assert c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "reference_id": ref["id"]}).status_code == 404
    assert c.put(f"/api/purif/workflows/{ref['id']}/reference", json={"is_reference": True}).json()["is_reference"] is True
    c.put(f"/api/purif/checks/{cid}", json={"kind": "SDS-PAGE", "limit_min": 95})  # back to an open template test
    same = new_wf(pid, eid, reference_id=ref["id"])
    s = same["steps"][0]
    assert s["column_name"] == "HisTrap" and s["ref_step_id"] == sid and s["chrom_run_id"] is None
    assert [(k["kind"], k["limit_min"], k["status"]) for k in s["checks"]] == [("SDS-PAGE", 95.0, "open")]
    same = c.put(f"/api/purif/steps/{s['id']}", json={"strategy_step": "Capture", "chrom_run_id": ref_run}).json()
    assert same["steps"][0]["comparison"]["verdict"] == "pass" and len(same["steps"][0]["checks"]) == 1
    # a run far from the reference peak: required test is opened once, with the reason
    dev = new_wf(pid, eid, reference_id=ref["id"])
    did = dev["steps"][0]["id"]
    for _ in range(2):
        dev = c.put(f"/api/purif/steps/{did}", json={"strategy_step": "Capture", "chrom_run_id": bad_run}).json()
    st = dev["steps"][0]
    assert st["comparison"]["verdict"] == "fail"
    auto = [k for k in st["checks"] if k["trigger"]]
    assert len(auto) == 1 and auto[0]["kind"] == "SDS-PAGE" and auto[0]["required"] is True and "missing" in auto[0]["trigger"]
    row = c.get(f"/api/purif/workflows/{dev['id']}/table").json()["rows"][0]
    assert row["open_checks"] == 2 and row["failed_checks"] == 0
    # a step without a reference run is not compared
    assert same["steps"][0]["comparison"] is not None and c.get(f"/api/purif/workflows/{ref['id']}").json()["steps"][0]["comparison"] is None


def test_protocol_from_workflow():
    pid, eid = setup("Serhat")
    w = new_wf(pid, eid)
    w = c.post(f"/api/purif/workflows/{w['id']}/steps", json={"strategy_step": "Capture", "column_name": "HisTrap", "buffer": "50 mM Tris", "chrom_run_id": run(pid, 15)}).json()
    sid = w["steps"][0]["id"]
    c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "SDS-PAGE", "unit": "%", "limit_min": 95})
    c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "Endotoxin", "unit": "EU/mg", "limit_max": 5, "note": "LAL"})
    p = c.post(f"/api/purif/workflows/{w['id']}/protocol").json()
    mine = [x for x in c.get("/api/users/Lukas/protocols").json() if x["id"] == p["id"]][0]
    t = mine["content"]
    assert mine["activity_type"] == "Protein Purification" and mine["file_type"] == "md" and mine["author"] == "Lukas"
    assert "### 1. Capture" in t and "Column: HisTrap" in t and "Buffer: 50 mM Tris" in t
    assert "- SDS-PAGE: at least 95 %" in t and "## Release tests" in t and "- Endotoxin: at most 5 EU/mg (LAL)" in t
    assert "Tests after this step" in t and t.index("SDS-PAGE") < t.index("## Release tests") < t.index("Endotoxin")


def test_lysis_method():
    pid, eid = setup()
    ref = new_wf(pid, eid)
    ref = c.put(f"/api/purif/workflows/{ref['id']}", json={"lysis_method": " French press ", "lysis_note": "1 bar, 3 passes"}).json()
    assert ref["lysis_method"] == "French press" and ref["lysis_differs"] is None
    c.put(f"/api/purif/workflows/{ref['id']}/reference", json={"is_reference": True})
    same = new_wf(pid, eid, reference_id=ref["id"])
    assert same["lysis_method"] == "French press" and same["lysis_note"] == "1 bar, 3 passes" and same["lysis_differs"] is None
    other = c.put(f"/api/purif/workflows/{same['id']}", json={"lysis_method": "Sonication (probe)"}).json()
    assert other["lysis_note"] == "1 bar, 3 passes" and other["lysis_differs"] == {"reference": "French press", "this": "Sonication (probe)"}
    p = c.post(f"/api/purif/workflows/{ref['id']}/protocol").json()
    t = [x for x in c.get("/api/users/Lukas/protocols").json() if x["id"] == p["id"]][0]["content"]
    assert t.index("## Lysis") < t.index("## Steps") and "- Method: French press" in t and "- Details: 1 bar, 3 passes" in t


def test_protocol_as_reference():
    pid, eid = setup()
    ref_run, bad_run = run(pid, 15), run(pid, 30)
    w = new_wf(pid, eid)
    c.put(f"/api/purif/workflows/{w['id']}", json={"lysis_method": "Sonication (probe)"})
    w = c.post(f"/api/purif/workflows/{w['id']}/steps", json={"strategy_step": "Capture", "column_name": "HisTrap", "chrom_run_id": ref_run}).json()
    c.post(f"/api/purif/steps/{w['steps'][0]['id']}/checks", json={"kind": "SDS-PAGE", "unit": "%", "limit_min": 95})
    proto = c.post(f"/api/purif/workflows/{w['id']}/protocol").json()
    assert proto["id"] in [p["id"] for p in c.get(f"/api/projects/{pid}/purif/reference-protocols").json()]
    # the protocol alone is the reference: delete the original workflow and its run
    c.delete(f"/api/purif/workflows/{w['id']}"); c.delete(f"/api/chrom/runs/{ref_run}")
    assert c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "reference_protocol_id": 9999}).status_code == 404
    new = new_wf(pid, eid, reference_protocol_id=proto["id"])
    s = new["steps"][0]
    assert s["column_name"] == "HisTrap" and new["lysis_method"] == "Sonication (probe)" and new["reference_protocol_id"] == proto["id"]
    assert [(k["kind"], k["limit_min"]) for k in s["checks"]] == [("SDS-PAGE", 95.0)] and new["lysis_differs"] is None
    dev = c.put(f"/api/purif/steps/{s['id']}", json={"strategy_step": "Capture", "chrom_run_id": bad_run}).json()["steps"][0]
    assert dev["comparison"]["verdict"] == "fail" and any(k["trigger"] and k["required"] for k in dev["checks"])
    c.put(f"/api/purif/workflows/{new['id']}", json={"lysis_method": "French press"})
    assert c.get(f"/api/purif/workflows/{new['id']}").json()["lysis_differs"] == {"reference": "Sonication (probe)", "this": "French press"}
    # a protocol that was not saved from a workflow cannot be a reference
    plain = c.post("/api/users/Lukas/protocols", json={"title": "Hand written", "content": "x"}).json()
    assert c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "reference_protocol_id": plain["id"]}).status_code == 404


def test_comparison_per_technique():
    # a run that matches its reference must pass, a shifted one must fail, for every method: None would mean "not compared"
    pid, eid = setup("Andreas")
    for tech in ("SEC", "IEX_AN", "IEX_CAT", "HIC", "AC_GST", "DESALT"):
        ref = new_wf(pid, eid)
        ref = c.post(f"/api/purif/workflows/{ref['id']}/steps", json={"strategy_step": "S", "chrom_run_id": run(pid, 15, tech)}).json()
        c.put(f"/api/purif/workflows/{ref['id']}/reference", json={"is_reference": True})
        for apex, verdict in ((15, "pass"), (30, "fail")):
            w = new_wf(pid, eid, reference_id=ref["id"])
            w = c.put(f"/api/purif/steps/{w['steps'][0]['id']}", json={"strategy_step": "S", "chrom_run_id": run(pid, apex, tech)}).json()
            assert w["steps"][0]["comparison"]["verdict"] == verdict, (tech, apex, w["steps"][0]["comparison"])


def test_signed_off_entry_blocks_checks():
    pid, eid = setup("Andy")
    w = new_wf(pid, eid)
    w = c.post(f"/api/purif/workflows/{w['id']}/steps", json={"strategy_step": "Capture"}).json()
    sid = w["steps"][0]["id"]
    assert c.post(f"/api/entries/{eid}/lock").status_code == 200
    assert c.post(f"/api/purif/steps/{sid}/checks", json={"kind": "DLS"}).status_code == 423
    # but a signed-off purification can still become a reference
    assert c.put(f"/api/purif/workflows/{w['id']}/reference", json={"is_reference": True}).status_code == 200


if __name__ == "__main__":
    test_reference_flow_and_checks(); test_protocol_from_workflow(); test_lysis_method(); test_protocol_as_reference(); test_comparison_per_technique(); test_signed_off_entry_blocks_checks(); print("ok")
