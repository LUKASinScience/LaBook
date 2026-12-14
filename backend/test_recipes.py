"""Buffer recipe listing and scaling (protchem + /api/chrom/recipes)."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import os, tempfile
os.environ["LABOOK_HOME"] = tempfile.mkdtemp() + "/home"
from fastapi.testclient import TestClient
import main

c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))


def comp(r, start):
    return next(x for x in r["components"] if x["name"].startswith(start))


def test_list_and_scale():
    rs = c.get("/api/chrom/recipes").json()
    assert len(rs) == 8 and all(r["variants"] for r in rs)
    r = c.post("/api/chrom/recipes/his-imac-cytiva/scale", json={"variant": "binding-wash", "volume_ml": 1000, "imidazole_mm": 30}).json()
    assert abs(comp(r, "NaCl")["mass_g"] - 29.22) < 1e-6          # 0.5 M * 58.44
    assert abs(comp(r, "Imidazole")["mass_g"] - 2.0424) < 1e-6    # 30 mM * 68.08
    assert r["water_ml"] is None
    r = c.post("/api/chrom/recipes/his-imac-cytiva/scale", json={"variant": "elution", "volume_ml": 100, "use_stocks": True}).json()
    assert abs(comp(r, "Imidazole")["stock_ml"] - 50) < 1e-9      # 500 mM from 1 M stock
    assert abs(comp(r, "NaCl")["stock_ml"] - 10) < 1e-9           # 0.5 M from 5 M stock
    assert "mass_g" in comp(r, "Na2HPO4") and abs(r["water_ml"] - 40) < 1e-9
    g = c.post("/api/chrom/recipes/gst-generic/scale", json={"variant": "elution", "volume_ml": 100}).json()
    assert [x["name"][:4] for x in g["components"]] == ["Tris", "Redu"]


def test_bad_input():
    p = "/api/chrom/recipes/his-imac-cytiva/scale"
    assert c.post(p, json={"variant": "binding-wash", "volume_ml": 0}).status_code == 400
    assert c.post(p, json={"variant": "binding-wash", "volume_ml": 10, "imidazole_mm": 77}).status_code == 400
    assert c.post(p, json={"variant": "nope", "volume_ml": 10}).status_code == 404
    assert c.post("/api/chrom/recipes/nope/scale", json={"variant": "x", "volume_ml": 10}).status_code == 404


def test_columns_have_limits():
    cols = c.get("/api/chrom/columns").json()["columns"]
    assert any(x["ph_range"] for x in cols) and any(f.get("flow_max") for x in cols for f in x["formats"])


if __name__ == "__main__":
    test_list_and_scale(); test_bad_input(); test_columns_have_limits(); print("ok")
