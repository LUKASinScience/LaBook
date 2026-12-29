"""Chromatography API: upload -> analysis -> reference protocol -> comparison; upload hardening."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import math, os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"
from fastapi.testclient import TestClient
import main

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))


def csv(ve=15.0, h=100.0):
    rows = ["Volume;UV 280", "ml;mAU"]
    for i in range(300):
        ml = i * 0.1
        uv = h * math.exp(-0.5 * ((ml - ve) / 0.5) ** 2) + 10 * math.exp(-0.5 * ((ml - 8) / 0.4) ** 2)
        rows.append("%.1f;%.3f" % (ml, uv))
    return "\n".join(rows).encode()


def up(pid, data, fname="run.csv", **form):
    return c.post(f"/api/projects/{pid}/chrom/runs", files={"file": (fname, data)}, data=form)


def test_flow():
    data = os.path.join(_tmp, "data"); os.makedirs(data)
    assert c.post("/api/auth/register", json={"name": "u", "pin": "", "data_dir": data}).status_code == 200
    pid = c.post("/api/users/u/projects", json={"name": "P"}).json()["id"]

    r = up(pid, csv(), name="Ref run", vo_ml="8", vt_ml="24", protein_seq="MKTAYIAKQRQISFVKSHFSRQ")
    assert r.status_code == 200, r.text
    run = r.json()
    assert len(run["analysis"]["peaks"]) >= 2 and "UV 280" in run["run"]["channels"]
    assert len(run["run"]["channels"]["UV 280"]["y"]) <= 3000

    p = c.post(f"/api/projects/{pid}/chrom/protocols", json={"name": "SEC ref", "from_run_id": run["id"]})
    assert p.status_code == 200 and p.json()["fingerprint"]["target"]["mw_da"] > 1000

    same = up(pid, csv(), protocol_id=str(p.json()["id"]), vo_ml="8", vt_ml="24").json()
    assert same["comparison"]["verdict"] == "pass", same["comparison"]
    shifted = up(pid, csv(ve=17.5), protocol_id=str(p.json()["id"]), vo_ml="8", vt_ml="24").json()
    assert shifted["comparison"]["verdict"] in ("warn", "fail") and shifted["comparison"]["alerts"]

    assert len(c.get(f"/api/projects/{pid}/chrom/runs").json()) == 3
    assert c.post(f"/api/chrom/runs/{run['id']}/reanalyze",
                  json={"channel": "UV 280", "vo_ml": 8, "vt_ml": 24}).status_code == 200
    assert c.post("/api/chrom/protein", json={"sequence": "MKT"}).status_code == 200
    assert c.post("/api/chrom/protein", json={"sequence": "12 !"}).status_code == 400
    assert c.delete(f"/api/chrom/runs/{run['id']}").status_code == 200


def test_column_type_zoom_and_columns():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    cols = c.get("/api/chrom/columns").json()
    assert "SEC" in cols["techniques"] and len(cols["columns"]) >= 60 and any(x["confidence"] == "unverified" for x in cols["columns"])
    sec = next(x for x in cols["columns"] if x["technique"] == "SEC")
    r = up(pid, csv(), technique="SEC", column_id=sec["id"], column_cv_ml="24", vo_ml="8", vt_ml="24").json()
    assert r["settings"]["technique"] == "SEC" and r["analysis"]["method"] == "sec" and r["analysis"]["method_report"]
    z = c.get(f"/api/chrom/runs/{r['id']}", params={"x0": 10, "x1": 20}).json()["run"]["channels"]["UV 280"]
    assert z["x_ml"] and min(z["x_ml"]) >= 10 and max(z["x_ml"]) <= 20
    # change the column type afterwards and re-analyse, with a target sequence for the yield/expected values
    r2 = c.post(f"/api/chrom/runs/{r['id']}/reanalyze", json={"channel": "UV 280", "technique": "IMAC", "path_cm": 0.2,
                "protein_seq": "MKTAYIAKQRQISFVKSHFSRQ"}).json()
    assert r2["analysis"]["method"] == "affinity" and r2["protein_seq"].startswith("MKT")
    assert c.post(f"/api/chrom/runs/{r['id']}/reanalyze", json={"channel": "UV 280", "protein_seq": "12 !"}).status_code == 400


def csv_frac():
    lines = ["Run F", "UV 1_280\t\tCond\t\tFraction", "ml\tmAU\tml\tmS/cm\tml\t"]
    for i in range(300):
        ml = i * 0.1
        uv = 100 * math.exp(-0.5 * ((ml - 15) / 0.8) ** 2)
        fr = str(i // 10) if i % 10 == 0 else ""
        lines.append("\t".join(["%.1f" % ml, "%.3f" % uv, "%.1f" % ml, "15.0", "%.1f" % ml, fr]))
    return "\n".join(lines).encode()


def test_sequence_charge_and_pools():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    seq = "MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEKAVQVKVKALPDAQFEVV"
    r = up(pid, csv_frac(), technique="IEX_AN", buffer_ph="8.0", protein_seq=seq, path_cm="0.2").json()
    assert r["target"]["pi"] > 0 and len(r["target"]["charge_curve"]) == 9 and r["target"]["charge_at_ph"] is not None
    rep = r["analysis"]["method_report"]
    assert rep["predicted_binding"] in ("binds", "does not bind") and rep["target_pi"] == r["target"]["pi"]
    assert len(r["run"]["fractions"]) >= 25
    pv = c.post(f"/api/chrom/runs/{r['id']}/pool-preview", json={"fractions": [14, 15, 16]}).json()
    assert abs(pv["volume_ml"] - 3.0) < 1e-6 and pv["coverage_pct"] > 40 and pv["mass_mg"] > 0
    saved = c.put(f"/api/chrom/runs/{r['id']}/pools", json={"pools": [{"name": "Main", "fractions": [14, 15, 16]}]}).json()
    assert saved[0]["stats"]["coverage_pct"] == pv["coverage_pct"]
    assert c.put(f"/api/chrom/runs/{r['id']}/pools", json={"pools": [{"name": "x", "fractions": [999]}]}).status_code == 400
    again = c.post(f"/api/chrom/runs/{r['id']}/reanalyze", json={"channel": "UV 1_280", "technique": "IEX_CAT", "buffer_ph": 5.0, "protein_seq": seq}).json()
    assert again["pools"][0]["name"] == "Main" and again["analysis"]["method_report"]["predicted_binding"] is not None
    assert c.get(f"/api/chrom/runs/{r['id']}").json()["pools"][0]["stats"]["volume_ml"] > 0


def test_sample_res_if_available():
    path = os.environ.get("LABCHROM_SAMPLE")
    if not path: return
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    r = up(pid, open(path, "rb").read(), fname="s.res", technique="IEX_CAT")
    assert r.status_code == 200, r.text
    assert r.json()["analysis"]["method"] == "iex" and r.json()["analysis"]["method_report"]["segments"]


def test_upload_excel_and_utf16():
    import io
    from openpyxl import Workbook
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    rows = [["Excel run"], ["Volume", "UV 280"], ["ml", "mAU"]] + [[i * 0.1, 100 * math.exp(-0.5 * ((i * 0.1 - 15) / 0.5) ** 2)] for i in range(300)]
    wb = Workbook(); ws = wb.active
    for r in rows: ws.append(r)
    buf = io.BytesIO(); wb.save(buf)
    x = up(pid, buf.getvalue(), fname="run.xlsx")
    assert x.status_code == 200 and abs(x.json()["analysis"]["peaks"][0]["apex_ml"] - 15) < 0.2, x.text
    u = up(pid, ("\n".join("\t".join(str(v) for v in r) for r in rows)).encode("utf-16"), fname="unicorn.txt")
    assert u.status_code == 200 and len(u.json()["run"]["channels"]["UV 280"]["y"]) == 300
    assert up(pid, b"PK not really", fname="bad.xlsx").status_code == 422


def test_peak_table_second_opinion():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    run = up(pid, csv(), name="PT run").json()
    own = {round(p["apex_ml"]): p for p in run["analysis"]["peaks"]}
    main_p, minor = own[15], own[8]
    # UNICORN-style export: tab separated, UTF-16, units in the header
    def table(area_scale):
        rows = ["Peak\tRetention (ml)\tArea (mAU*ml)\tHeight (mAU)\tArea %",
                "Peak 1\t%.2f\t%.3f\t%.2f\t20" % (minor["apex_ml"], minor["area"], minor["height"]),
                "Peak 2\t%.2f\t%.3f\t%.2f\t80" % (main_p["apex_ml"], main_p["area"] * area_scale, main_p["height"])]
        return "\n".join(rows).encode("utf-16")
    ok = c.post(f"/api/chrom/runs/{run['id']}/peak-table", files={"file": ("pt.txt", table(1.0))})
    assert ok.status_code == 200 and ok.json()["peak_table"]["ok"], ok.text
    off = c.post(f"/api/chrom/runs/{run['id']}/peak-table", files={"file": ("pt.txt", table(0.6))}).json()["peak_table"]
    assert not off["ok"] and any("area differs" in a for r in off["rows"] for a in r["alerts"])
    missing = "Peak\tRetention\tArea\nP\t29.0\t5\n".encode()
    gone = c.post(f"/api/chrom/runs/{run['id']}/peak-table", files={"file": ("pt.txt", missing)}).json()["peak_table"]
    assert gone["only_own"] and "not found by LaBook" in gone["rows"][0]["alerts"][0]
    assert c.get(f"/api/chrom/runs/{run['id']}").json()["peak_table"]["only_own"]  # kept
    assert c.post(f"/api/chrom/runs/{run['id']}/reanalyze", json={"channel": "UV 280"}).json()["peak_table"]  # survives re-analysis
    assert c.post(f"/api/chrom/runs/{run['id']}/peak-table", files={"file": ("x.txt", b"nothing useful here\n1\t2")}).status_code == 422
    assert c.delete(f"/api/chrom/runs/{run['id']}/peak-table").json()["peak_table"] is None


def test_integration_window():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    run = up(pid, csv(), name="Win run", protein_seq="MKTAYIAKQRQISFVKSHFSRQ", path_cm="0.2").json()
    w = c.post(f"/api/chrom/runs/{run['id']}/window", json={"x0": 13, "x1": 17}).json()
    assert abs(w["apex_ml"] - 15) < 0.15 and abs(w["height"] - 100) < 2 and abs(w["fwhm_ml"] - 1.18) < 0.15
    assert abs(w["area"] - 100 * 0.5 * math.sqrt(2 * math.pi)) < 4 and w["mass_mg"] > 0  # mass needs MW, eps and path length
    nomass = c.post(f"/api/chrom/runs/{run['id']}/window", json={"x0": 13, "x1": 17}).json()
    assert nomass["volume_ml"] == 4
    assert c.post(f"/api/chrom/runs/{run['id']}/window", json={"x0": 17, "x1": 13}).status_code == 422
    assert c.post(f"/api/chrom/runs/{run['id']}/window", json={"x0": 500, "x1": 600}).status_code == 422


def test_smoothing_and_baseline_settings():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    run = up(pid, csv(), name="Smooth").json()
    r = c.post(f"/api/chrom/runs/{run['id']}/reanalyze", json={"channel": "UV 280", "params": {"smooth_window": 21, "baseline": "min"}})
    assert r.status_code == 200 and r.json()["settings"]["params"] == {"smooth_window": 21, "baseline": "min"}
    assert len(r.json()["analysis"]["peaks"]) >= 2
    g = c.post(f"/api/chrom/runs/{run['id']}/reanalyze", json={"channel": "UV 280", "params": {"smooth_method": "median"}})
    assert g.status_code == 200 and g.json()["settings"]["params"]["smooth_method"] == "median"
    assert c.post(f"/api/chrom/runs/{run['id']}/reanalyze", json={"channel": "UV 280", "params": {"smooth_method": "nope"}}).status_code == 422


def test_column_mapping():
    import io, json
    from openpyxl import Workbook
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    # a layout the automatic reader cannot place: no unit row, labels in German, minutes and a text column
    rows = [["Messung 12.3.", "", "", ""], ["Zeit", "Absorption", "Leitfaehigkeit", "Fraktion"]]
    for i in range(200):
        t = i * 0.2
        rows.append([t, 100 * math.exp(-0.5 * ((t - 20) / 1.5) ** 2), 15.5, "A%d" % (i // 40) if i % 40 == 0 else ""])
    wb = Workbook(); ws = wb.active
    for r in rows: ws.append(r)
    buf = io.BytesIO(); wb.save(buf)
    assert up(pid, buf.getvalue(), fname="odd.xlsx").status_code == 422  # automatic reading fails
    pv = c.post("/api/chrom/table-preview", files={"file": ("odd.xlsx", buf.getvalue())}).json()
    assert pv["n_cols"] == 4 and pv["rows"][1][1] == "Absorption" and pv["n_rows"] == 202
    mp = {"first_row": 2, "x_col": 0, "x_unit": "min", "fraction_col": 3,
          "curves": [{"col": 1, "name": "UV 280", "unit": "mAU"}, {"col": 2, "name": "Cond", "unit": "mS/cm"}]}
    r = up(pid, buf.getvalue(), fname="odd.xlsx", mapping=json.dumps(mp))
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["run"]["channels"]["Cond"]["unit"] == "mS/cm" and len(d["run"]["fractions"]) == 5
    assert abs(d["analysis"]["peaks"][0]["apex_ml"] - 20) < 0.3
    for bad in ({**mp, "curves": []}, {**mp, "x_unit": "h"}, {**mp, "first_row": 199}, {"x_col": 0}):
        assert up(pid, buf.getvalue(), fname="odd.xlsx", mapping=json.dumps(bad)).status_code == 422
    assert up(pid, buf.getvalue(), fname="odd.xlsx", mapping="{not json").status_code == 422


def test_rejects_bad_input():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    assert up(pid, b"not a chromatogram at all").status_code == 422
    assert up(pid, b"garbage", fname="x.res").status_code == 422
    assert up(pid, csv(), protein_seq="12 !").status_code == 400
    assert up(pid, csv(), protocol_id="9999").status_code == 404
    assert up(pid, csv(), fname="../../evil.csv").status_code == 200  # name is stripped, not written to disk


def test_hardening_after_full_test():
    pid = c.get("/api/users/u/projects").json()[0]["id"]
    # decimal comma with semicolon and with tab (Danish/German exports)
    for sep in (";", "\t"):
        rows = ["Volume%sUV 280" % sep, "ml%smAU" % sep] + ["%s%s%s" % (("%.1f" % (i * 0.1)).replace(".", ","), sep, ("%.3f" % (50 * math.exp(-0.5 * ((i * 0.1 - 15) / 0.5) ** 2))).replace(".", ",")) for i in range(300)]
        r = up(pid, "\n".join(rows).encode())
        assert r.status_code == 200 and r.json()["analysis"]["peaks"], (sep, r.text)
    # reversed x is sorted at import; absurd values are refused instead of stored
    rev = "Volume;UV 280\nml;mAU\n" + "\n".join("%.1f;%.3f" % (29.9 - i * 0.1, 50 * math.exp(-0.5 * ((29.9 - i * 0.1 - 15) / 0.5) ** 2)) for i in range(300))
    r = up(pid, rev.encode()); xs = r.json()["run"]["channels"]["UV 280"]["x_ml"]
    assert r.status_code == 200 and xs == sorted(xs) and len(set(xs)) == len(xs)
    assert up(pid, b"Volume;UV\nml;mAU\n" + b"\n".join(b"%d;1e308" % i for i in range(20))).status_code == 422
    # settings and pools that are not numbers are a clear error, not a crash
    rid = r.json()["id"]
    for bad in ({"smooth_window": 7.5}, {"smooth_window": "abc"}, {"noise_k": "x"}, {"nope": 1}, {"baseline": "wavy"}):
        assert c.post(f"/api/chrom/runs/{rid}/reanalyze", json={"channel": "UV 280", "params": bad}).status_code == 422, bad
    assert c.post(f"/api/chrom/runs/{rid}/reanalyze", json={"channel": "UV 280", "params": {"smooth_window": 9}}).status_code == 200
    assert c.put(f"/api/chrom/runs/{rid}/pools", json={"pools": [{"fractions": ["a"]}]}).status_code == 400
    # a signed-off entry takes no new run
    eid = c.post(f"/api/projects/{pid}/entries", json={"title": "Signed", "entry_date": "2026-11-21"}).json()["id"]
    assert c.post(f"/api/entries/{eid}/lock").status_code == 200
    assert up(pid, csv(), entry_id=str(eid)).status_code == 423
    # found by the full test: non-finite numbers, huge ids, unknown users, names differing by case, a failed write
    assert up(pid, csv(), vo_ml="inf").status_code == 422
    assert c.get("/api/entries/99999999999999999999").status_code == 404
    assert c.get("/api/users/Nobody/projects").status_code == 404
    assert c.post("/api/auth/register", json={"name": "U", "pin": "", "data_dir": os.path.join(_tmp, "data")}).status_code == 409
    assert c.post(f"/api/projects/{pid}/samples", json={"name": "x", "parent_sample_id": 9999}).status_code >= 400
    assert c.post(f"/api/projects/{pid}/samples", json={"name": "y"}).status_code == 200  # the database is not left locked
    assert c.post("/api/inventory", content='{"name": "z", "quantity": NaN}', headers={"Content-Type": "application/json"}).status_code == 422
    # long names, bad inventory CSV, bad repeat date, vault overwrite
    eid2 = c.post(f"/api/projects/{pid}/entries", json={"title": "Files", "entry_date": "2026-11-22"}).json()["id"]
    assert c.post(f"/api/entries/{eid2}/attachments", files={"file": ("x" * 300 + ".txt", b"a")}).status_code == 200
    assert c.post("/api/inventory/import", files={"file": ("c.csv", b"\xff\xfe\x00bad")}).status_code == 400
    assert c.post("/api/inventory/import", files={"file": ("c.csv", b"vendor,name\nonlyvendor\n")}).status_code == 200
    assert c.post(f"/api/projects/{pid}/planned", json={"title": "p", "planned_date": "garbage", "repeat_every_days": 1, "repeat_count": 3}).status_code == 422
    vid = c.get(f"/api/projects/{pid}/vaults").json()[0]["id"]
    n1 = c.post(f"/api/vaults/{vid}/upload", files={"file": ("a.txt", b"first")}).json()["name"]
    n2 = c.post(f"/api/vaults/{vid}/upload", files={"file": ("a.txt", b"second")}).json()["name"]
    assert n1 == "a.txt" and n2 == "a_2.txt"


if __name__ == "__main__":
    test_flow(); test_column_type_zoom_and_columns(); test_sequence_charge_and_pools(); test_sample_res_if_available(); test_upload_excel_and_utf16(); test_peak_table_second_opinion(); test_integration_window(); test_smoothing_and_baseline_settings(); test_column_mapping(); test_rejects_bad_input(); test_hardening_after_full_test(); print("ok")
