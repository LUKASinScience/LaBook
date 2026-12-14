"""Purification workflow: schema migration on an old DB, CRUD, purification table arithmetic, project/user separation."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import math, os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main
from database import get_db, init_db_for_user
from routers.purification import purification_table

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
SEQ = "MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEKAVQVKVKALPDAQFEVV"


def csv_frac():
    lines = ["Run F", "UV 1_280\t\tCond\t\tFraction", "ml\tmAU\tml\tmS/cm\tml\t"]
    for i in range(300):
        ml = i * 0.1
        uv = 100 * math.exp(-0.5 * ((ml - 15) / 0.8) ** 2)
        lines.append("\t".join(["%.1f" % ml, "%.3f" % uv, "%.1f" % ml, "15.0", "%.1f" % ml, str(i // 10) if i % 10 == 0 else ""]))
    return "\n".join(lines).encode()


def user(name):
    d = os.path.join(_tmp, name); os.makedirs(d)
    assert c.post("/api/auth/register", json={"name": name, "pin": "", "data_dir": d}).status_code == 200


def project(name, user_name):
    pid = c.post(f"/api/users/{user_name}/projects", json={"name": name}).json()["id"]
    eid = c.post(f"/api/projects/{pid}/entries", json={"title": "Purification day", "entry_date": "2026-11-21"}).json()["id"]
    return pid, eid


def run_with_pool(pid):
    r = c.post(f"/api/projects/{pid}/chrom/runs", files={"file": ("run.csv", csv_frac())},
               data={"technique": "IMAC", "protein_seq": SEQ, "path_cm": "0.2"}).json()
    pools = c.put(f"/api/chrom/runs/{r['id']}/pools", json={"pools": [{"name": "Main", "fractions": [14, 15, 16]}]}).json()
    return r["id"], pools[0]["stats"]


def test_migration_on_old_db():
    user("Lukas")
    project("old", "Lukas")
    db = get_db("Lukas")
    db.executescript("DROP TABLE purif_steps; DROP TABLE purif_workflows;")  # DB from before this feature
    db.commit()
    init_db_for_user("Lukas"); init_db_for_user("Lukas")  # idempotent
    names = {r[0] for r in get_db("Lukas").execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"purif_workflows", "purif_steps"} <= names
    assert get_db("Lukas").execute("SELECT name FROM projects WHERE name='old'").fetchone()


def test_table_arithmetic():
    s = lambda i, **k: {"id": i, "position": i, "strategy_step": f"S{i}", "column_name": "", "volume_ml": None, "protein_mg": None,
                        "specific_activity": None, "sds_purity_pct": None, **k}
    pool = {"name": "P", "stats": {"volume_ml": 3.0, "mass_mg": 5.0, "uv_share_pct": 97.0}}
    rows = purification_table([s(1, protein_mg=20.0, volume_ml=40.0, specific_activity=10.0, sds_purity_pct=30.0),
                               s(2, sds_purity_pct=90.0), s(3)], [None, pool, None])
    assert rows[0]["yield_pct"] == 100.0 and rows[0]["enrichment_fold"] == 1.0 and rows[0]["enrichment_basis"] == "specific activity"
    assert rows[1]["protein_mg"] == 5.0 and rows[1]["protein_source"] == "pool A280" and rows[1]["volume_ml"] == 3.0
    assert rows[1]["yield_pct"] == 25.0 and abs(rows[1]["enrichment_fold"] - 3.0) < 1e-9 and rows[1]["enrichment_basis"] == "SDS-PAGE purity"
    assert rows[1]["uv_share_not_purity_pct"] == 97.0 and "uv_share_pct" not in rows[1] and "purity_pct" not in rows[1]
    assert rows[2]["yield_pct"] is None and rows[2]["enrichment_fold"] is None and rows[2]["notes"]
    # UV share alone never yields an enrichment
    only_uv = purification_table([s(1, protein_mg=1.0), s(2)], [None, pool])
    assert only_uv[1]["enrichment_fold"] is None and only_uv[1]["yield_pct"] == 500.0
    no_first = purification_table([s(1), s(2, protein_mg=2.0)], [None, None])
    assert no_first[1]["yield_pct"] is None and "first step" in no_first[1]["notes"][0]
    assert purification_table([], []) == []


def test_api_flow():
    pid, eid = project("P", "Lukas")
    rid, stats = run_with_pool(pid)
    assert stats["mass_mg"] > 0
    w = c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "name": "HisTrap + SEC", "protein_seq": SEQ})
    assert w.status_code == 200, w.text
    w = w.json(); wid = w["id"]
    assert [x["stage"] for x in w["checklist"]] == ["Capture", "Cleavage", "Tag removal", "Polishing"] and not any(x["done"] for x in w["checklist"])
    assert c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": eid, "protein_seq": "12 !"}).status_code == 400
    assert c.post(f"/api/projects/{pid}/purif/workflows", json={"entry_id": 9999}).status_code == 404

    w = c.post(f"/api/purif/workflows/{wid}/steps", json={"strategy_step": "Capture", "column_name": "HisTrap HP 5 ml",
               "buffer": "20 mM Tris pH 8, 500 mM NaCl", "protein_mg": stats["mass_mg"] * 4, "volume_ml": 25}).json()
    w = c.post(f"/api/purif/workflows/{wid}/steps", json={"strategy_step": "Polishing", "chrom_run_id": rid, "pool_id": 0}).json()
    assert [x["done"] for x in w["checklist"]] == [True, False, False, True] and [s["position"] for s in w["steps"]] == [1, 2]
    t = c.get(f"/api/purif/workflows/{wid}/table").json()
    assert t["assumptions"] and abs(t["rows"][1]["yield_pct"] - 25.0) < 1e-6 and t["rows"][1]["pool"] == "Main"
    assert t["rows"][1]["enrichment_fold"] is None and t["rows"][1]["uv_share_not_purity_pct"] is not None

    # bad input on steps
    bad = [{"chrom_run_id": 9999}, {"chrom_run_id": rid, "pool_id": 5}, {"pool_id": 0}, {"sds_purity_pct": 120}, {"protein_mg": -1}]
    for b in bad: assert c.post(f"/api/purif/workflows/{wid}/steps", json=b).status_code in (400, 404), b

    sid = w["steps"][1]["id"]
    w = c.put(f"/api/purif/steps/{sid}", json={"strategy_step": "Polishing", "chrom_run_id": rid, "pool_id": 0, "sds_purity_pct": 95, "note": " ok "}).json()
    assert w["steps"][1]["note"] == "ok" and w["steps"][1]["position"] == 2
    assert c.put(f"/api/purif/workflows/{wid}", json={"name": "Renamed"}).json()["protein_seq"] == SEQ
    assert len(c.get(f"/api/projects/{pid}/purif/workflows", params={"entry_id": eid}).json()) == 1

    # deleting the run keeps the step, the table then has no pool numbers for it
    assert c.delete(f"/api/chrom/runs/{rid}").status_code == 200
    t = c.get(f"/api/purif/workflows/{wid}/table").json()
    assert t["rows"][1]["protein_mg"] is None and t["rows"][1]["pool"] is None

    w = c.delete(f"/api/purif/steps/{sid}").json()
    assert len(w["steps"]) == 1

    # signed-off entry: workflow is read-only
    assert c.post(f"/api/entries/{eid}/lock").status_code == 200
    assert c.post(f"/api/purif/workflows/{wid}/steps", json={"strategy_step": "Cleavage"}).status_code == 423
    assert c.delete(f"/api/purif/workflows/{wid}").status_code == 423
    assert c.get(f"/api/purif/workflows/{wid}/table").status_code == 200


def test_project_and_user_separation():
    pid_a, eid_a = project("A", "Lukas")
    pid_b, eid_b = project("B", "Lukas")
    rid_a, _ = run_with_pool(pid_a)
    wid_b = c.post(f"/api/projects/{pid_b}/purif/workflows", json={"entry_id": eid_b}).json()["id"]
    # run and entry from another project are rejected
    assert c.post(f"/api/purif/workflows/{wid_b}/steps", json={"chrom_run_id": rid_a}).status_code == 404
    assert c.post(f"/api/projects/{pid_b}/purif/workflows", json={"entry_id": eid_a}).status_code == 404

    # second user with an own DB: cannot link the first user's entry or run
    user("Serhat")
    for i in range(pid_b + 1): spid, seid = project(f"S{i}", "Serhat")  # project id beyond Lukas's ids
    assert c.post(f"/api/projects/{spid}/purif/workflows", json={"entry_id": eid_a}).status_code == 404
    for _ in range(wid_b + 1): swid = c.post(f"/api/projects/{spid}/purif/workflows", json={"entry_id": seid}).json()["id"]  # id beyond Lukas's
    assert get_db("Serhat").execute("SELECT id FROM purif_workflows WHERE id=?", (swid,)).fetchone()
    assert c.post(f"/api/purif/workflows/{swid}/steps", json={"chrom_run_id": rid_a}).status_code == 404
    assert not get_db("Lukas").execute("SELECT id FROM purif_workflows WHERE entry_id=?", (seid,)).fetchone()


if __name__ == "__main__":
    test_migration_on_old_db(); test_table_arithmetic(); test_api_flow(); test_project_and_user_separation(); print("ok")
