"""labchrom: synthetic chromatograms -> peak metrics, fingerprints, CSV and .res import."""
import math
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I drops the script dir
from labchrom import analyze, compare, decimate, decimate_window, make_fingerprint, method_for_technique, parse_csv, parse_res
from labchrom import analysis
from labchrom.csv_import import decode_text, xlsx_to_text
from labchrom.methods import mass_mg


def xs(n=3000, hi=30.0):
    return [hi * i / (n - 1) for i in range(n)]


def gauss(x, mu, sig, h):
    return [h * math.exp(-0.5 * ((v - mu) / sig) ** 2) for v in x]


def add(*ys):
    return [sum(t) for t in zip(*ys)]


def run_of(x, y, name="UV", extra=None, fractions=None):
    ch = {"unit": "mAU", "x_ml": x, "x_min": None, "y": y}
    chans = {name: ch}
    chans.update(extra or {})
    return {"source_format": "csv", "meta": {}, "channels": chans, "fractions": fractions or [], "events": []}


def peak(mu, sig, h, x=None):
    x = x or xs()
    return run_of(x, gauss(x, mu, sig, h))


def test_symmetric():
    a = analyze(peak(15, 0.5, 100))
    p = a["peaks"][0]
    assert a["summary"]["n_peaks"] == 1
    assert abs(p["apex_ml"] - 15) < 0.05 and abs(p["height"] - 100) < 2
    assert abs(p["width_half_ml"] - 2.355 * 0.5) < 0.05
    assert abs(p["area"] - 100 * 0.5 * math.sqrt(2 * math.pi)) < 3
    assert 0.9 <= p["tailing_usp"] <= 1.2 and "symmetric" in p["flags"]
    assert abs(p["plates"] - 5.54 * (15 / 1.1774) ** 2) / p["plates"] < 0.05
    assert abs(p["pct_area"] - 100) < 1e-9


def test_noisy_flat_top_is_one_peak():
    # broad peak with a noisy top: the ripple maxima are not separate peaks; a real second peak still is
    import random
    rnd = random.Random(3)
    x = xs()
    broad = [v + rnd.gauss(0, 0.4) for v in gauss(x, 12.5, 0.6, 16)]
    one = analyze(run_of(x, broad))
    assert one["summary"]["n_peaks"] == 1 and abs(one["peaks"][0]["apex_ml"] - 12.5) < 0.3
    two = analyze(run_of(x, [a + b + rnd.gauss(0, 0.4) for a, b in zip(gauss(x, 12.5, 0.6, 16), gauss(x, 16.5, 0.6, 12))]))
    assert two["summary"]["n_peaks"] == 2


def test_smoothing_methods():
    # one-point spike on a clean peak: the median filter removes it, all methods keep the real peak
    x = xs()
    y = gauss(x, 15, 0.5, 100)
    y[600] += 60
    base = {m: analyze(run_of(x, y), params={"smooth_method": m, "smooth_window": 9}) for m in ("savgol", "mean", "median", "gauss")}
    for m, a in base.items():
        assert abs(a["peaks"][max(range(len(a["peaks"])), key=lambda i: a["peaks"][i]["height"])]["apex_ml"] - 15) < 0.2, m
    assert base["median"]["summary"]["n_peaks"] == 1
    try: analyze(run_of(x, y), params={"smooth_method": "nope"}); raise AssertionError("unknown method accepted")
    except ValueError: pass


def test_tailing():
    x = xs()
    g = gauss(x, 12, 0.4, 100)
    t, a = [], 0.0
    k = math.exp(-(x[1] - x[0]) / 0.6)  # exponential tail, tau = 0.6 ml
    for v in g:
        a = k * a + (1 - k) * v
        t.append(a)
    p = analyze(run_of(x, t))["peaks"][0]
    assert p["tailing_usp"] > 1.2 and "tailing" in p["flags"] and p["asymmetry_10"] > 1.2


def test_shoulder_and_resolved():
    x = xs()
    sh = analyze(run_of(x, add(gauss(x, 10, 1.0, 100), gauss(x, 12.0, 0.6, 40))))
    assert sh["summary"]["n_peaks"] == 1 and "shoulder" in sh["peaks"][0]["flags"]
    two = analyze(run_of(x, add(gauss(x, 10, 0.4, 100), gauss(x, 14, 0.4, 60))))
    assert two["summary"]["n_peaks"] == 2 and len(two["pairs"]) == 1
    assert abs(two["pairs"][0]["resolution"] - 1.18 * 4 / (2 * 2.355 * 0.4)) < 0.2
    assert "shoulder" not in two["peaks"][0]["flags"]
    assert abs(two["peaks"][0]["pct_area"] + two["peaks"][1]["pct_area"] - 100) < 1e-9


def test_void_and_kav():
    x = xs()
    r = run_of(x, add(gauss(x, 8.0, 0.3, 50), gauss(x, 16, 0.5, 100)), fractions=[
        {"name": "A1", "ml": 7.0, "min": None}, {"name": "A2", "ml": 9.0, "min": None},
        {"name": "B1", "ml": 15.0, "min": None}, {"name": "B2", "ml": 17.5, "min": None}])
    a = analyze(r, vo_ml=8.0, vt_ml=24.0, column_cv_ml=24.0)
    v, m = a["peaks"]
    assert "void_peak" in v["flags"] and "void_peak" not in m["flags"]
    assert abs(m["kav"] - 0.5) < 0.01 and a["summary"]["aggregate_pct"] > 10
    assert v["fractions"] == ["A1"] or v["fractions"] == ["A1", "A2"]
    assert "B1" in m["fractions"] and "A1" not in m["fractions"]
    assert analyze(r)["summary"]["aggregate_pct"] is None
    assert "included_volume" in analyze(peak(23.8, 0.3, 50), vo_ml=8, vt_ml=24)["peaks"][0]["flags"]


def test_nucleic_acid_and_decimate():
    x = xs()
    r = run_of(x, gauss(x, 15, 0.5, 100), name="UV 280",
               extra={"UV 260": {"unit": "mAU", "x_ml": x, "x_min": None, "y": gauss(x, 15, 0.5, 120)}})
    a = analyze(r, channel="UV")
    assert a["channel"] == "UV 280" and abs(a["summary"]["a260_a280"] - 1.2) < 0.05
    assert "nucleic_acid_suspected" in a["peaks"][0]["flags"]
    d = decimate(r["channels"]["UV 280"], 400)
    assert len(d["y"]) <= 400 and max(d["y"]) == max(r["channels"]["UV 280"]["y"])


def test_fingerprint_pass_warn_fail():
    x = xs()
    ref = analyze(run_of(x, add(gauss(x, 12, 0.4, 100), gauss(x, 18, 0.5, 60))), vo_ml=8, vt_ml=24, column_cv_ml=24)
    fp = make_fingerprint(ref, meta={"protocol": "SEC test"})
    import json
    json.dumps(fp)
    assert len(fp["peaks"]) == 2 and "ve_cv" in fp["peaks"][0]["band"]
    same = compare(analyze(run_of(x, add(gauss(x, 12.1, 0.4, 102), gauss(x, 18, 0.5, 58))), vo_ml=8, vt_ml=24, column_cv_ml=24), fp)
    assert same["verdict"] == "pass" and not same["alerts"]
    shifted = compare(analyze(run_of(x, add(gauss(x, 12.5, 0.4, 100), gauss(x, 18.6, 0.5, 60))), vo_ml=8, vt_ml=24, column_cv_ml=24), fp)
    assert shifted["verdict"] == "warn" and any("retention shifted +" in a for a in shifted["alerts"])
    broad = compare(analyze(run_of(x, add(gauss(x, 12, 0.7, 100), gauss(x, 18, 0.5, 60))), vo_ml=8, vt_ml=24, column_cv_ml=24), fp)
    assert broad["verdict"] == "warn" and any("broader" in a for a in broad["alerts"])
    agg = compare(analyze(run_of(x, add(gauss(x, 8, 0.3, 80), gauss(x, 12, 0.4, 100), gauss(x, 18, 0.5, 60))), vo_ml=8, vt_ml=24, column_cv_ml=24), fp)
    assert agg["verdict"] == "fail" and any("new void peak" in a for a in agg["alerts"])
    gone = compare(analyze(run_of(x, gauss(x, 12, 0.4, 100)), vo_ml=8, vt_ml=24, column_cv_ml=24), fp)
    assert gone["verdict"] == "fail" and gone["missing"]


def mock_rows(n=120):
    """Invented SEC run laid out like a UNICORN table export (curve name row, unit row, data)."""
    rows = [["Mock SEC run"], ["UV 1_280", "", "UV 2_260", "", "Cond", "", "Fraction", ""], ["ml", "mAU", "ml", "mAU", "ml", "mS/cm", "ml", ""]]
    for i in range(n):
        ml = i * 0.25
        g = lambda mu, sg, h: h * math.exp(-0.5 * ((ml - mu) / sg) ** 2)
        rows.append([ml, round(g(14, 0.8, 120) + g(20, 0.6, 30), 3), ml, round(0.55 * g(14, 0.8, 120), 3), ml, 15.5, ml, "F%d" % (i // 8) if i % 8 == 0 else ""])
    return rows


def test_utf16_and_xlsx_tables():
    import io
    from openpyxl import Workbook
    rows = mock_rows()
    tsv = "\n".join("\t".join(str(c) for c in r) for r in rows)
    base = parse_csv(tsv)
    assert base["channels"]["UV 1_280"]["unit"] == "mAU" and len(base["fractions"]) == 15
    assert parse_csv(decode_text(tsv.encode("utf-16"))) == base  # UNICORN text export: UTF-16 with BOM
    wb = Workbook(); ws = wb.active
    for r in rows: ws.append(r)
    buf = io.BytesIO(); wb.save(buf)
    assert parse_csv(xlsx_to_text(buf.getvalue()))["channels"] == base["channels"]
    try: xlsx_to_text(b"not a workbook"); raise AssertionError("garbage accepted")
    except ValueError: pass


def test_csv_decimal_comma():
    lines = ["Run 7", "UV 1_280\t\tCond\t\tFraction", "ml\tmAU\tml\tmS/cm\tml\t"]
    for i in range(30):
        ml = i * 0.5
        uv = 100 * math.exp(-0.5 * ((ml - 7) / 1.5) ** 2)
        fr = "F%d" % (i // 5) if i % 5 == 0 else ""
        lines.append("%s\t%s\t%s\t%s\t%s\t%s" % (("%.2f" % ml).replace(".", ","), ("%.3f" % uv).replace(".", ","),
                                                  ("%.2f" % ml).replace(".", ","), "15,5", ("%.2f" % ml).replace(".", ","), fr))
    r = parse_csv("\n".join(lines))
    assert r["source_format"] == "csv" and r["meta"]["run_name"] == "Run 7"
    uvc = r["channels"]["UV 1_280"]
    assert uvc["unit"] == "mAU" and len(uvc["y"]) == 30 and abs(uvc["x_ml"][3] - 1.5) < 1e-9
    assert abs(max(uvc["y"]) - 100) < 1 and abs(r["channels"]["Cond"]["y"][0] - 15.5) < 1e-9
    assert [f["name"] for f in r["fractions"]] == ["F0", "F1", "F2", "F3", "F4", "F5"]
    # semicolon, dot decimal, simple two-column table
    r2 = parse_csv("Volume;UV 280\nml;mAU\n" + "\n".join("%.1f;%.1f" % (i, i * 2) for i in range(5)))
    assert r2["channels"]["UV 280"]["y"][-1] == 8.0


def build_res(npts=40):
    d0, slots = 48, 4
    data0 = d0 + 344 * slots
    blocks, ents = b"", []

    def desc(flags, name, unit, scale):
        r = bytearray(78)
        struct.pack_into("<HH", r, 0, 78, flags)
        r[4:4 + len(name)] = name.encode()
        r[44:44 + len(unit)] = unit.encode()
        struct.pack_into("<d", r, 62, scale)
        return bytes(r)

    def curve(short, unit, scale, ys):
        b = struct.pack("<HHH", 6, 1, 1) + desc(0x8001, "Time", "min", 1 / 15) + desc(0x8002, "Vol", "ml", 0.01) + desc(0x4001, short, unit, scale)
        return b + b"".join(struct.pack("<ii", i * 5, int(round(v / scale))) for i, v in enumerate(ys)), 240

    def events(rows):
        b = bytes(552)
        for t, v, s in rows:
            b += struct.pack("<2d", t, v) + s.encode().ljust(144, b"\0") + bytes(20)
        return b, 552

    uv = [100 * math.exp(-0.5 * ((i - 20) / 4) ** 2) for i in range(npts)]
    items = [("Chrom.1_UV", curve("UV", "mAU", 0.001, uv)), ("Chrom.1_Cond", curve("Cond", "mS/cm", 0.01, [15.0] * npts)),
             ("Chrom.1_Fractions", events([(1.0, 0.5, "A1"), (2.0, 1.0, "A2")])),
             ("CreationNotes", (b"Block Start\r\nFlow 1 ml/min\r\n", 0))]
    pos = data0
    for name, (b, hl) in items:
        ents.append((name, pos, len(b), hl))
        blocks += b
        pos += len(b)
    d = bytearray(struct.pack("<6I", 0x47114711, 24, d0, data0, pos, 0))
    d += b"UNICORN 3.10".ljust(24, b"\0") + bytes(d0 - 48)
    for name, off, size, hl in ents:
        s = bytearray(344)
        s[6:6 + len(name)] = name.encode()
        struct.pack_into("<4I", s, 302, size, size, off, hl)
        d += s
    d += bytes(344 * (slots - len(ents))) + blocks
    return bytes(d)


def test_res_roundtrip():
    r = parse_res(build_res())
    assert r["source_format"] == "res" and r["meta"]["software"] == "UNICORN 3.10"
    assert set(r["channels"]) == {"UV", "Cond"}
    uv = r["channels"]["UV"]
    assert uv["unit"] == "mAU" and len(uv["y"]) == 40 and abs(uv["x_ml"][4] - 0.2) < 1e-9
    assert abs(max(uv["y"]) - 100) < 0.01 and abs(uv["x_min"][15] - 1.0) < 1e-9
    assert [f["name"] for f in r["fractions"]] == ["A1", "A2"] and r["fractions"][1]["ml"] == 1.0
    assert "Flow 1 ml/min" in r["meta"]["method_text"]


def raises(data):
    try:
        parse_res(data)
    except ValueError:
        return True
    return False


def test_res_garbage():
    good = build_res()
    assert raises(b"") and raises(b"\0" * 500) and raises(os.urandom(4000))
    assert raises(good[:-30]) and raises(good[:200])
    assert raises(good.replace(b"UNICORN 3.10", b"UNICORN 7.00"))
    bad = bytearray(good)
    struct.pack_into("<I", bad, 48 + 302 + 8, 0xFFFFFFF0)  # first entry offset beyond file
    assert raises(bytes(bad))
    bad = bytearray(good)
    struct.pack_into("<I", bad, 8, 0xFFFFFFFF)  # absurd directory offset
    assert raises(bytes(bad))
    try:
        parse_csv("nothing numeric here\nat all")
        assert False
    except ValueError:
        pass


def chan(x, y, unit="%"):
    return {"unit": unit, "x_ml": x, "x_min": None, "y": y}


def ramp(x, pts):
    """Piecewise-linear trace through (x, y) points."""
    out = []
    for v in x:
        y = pts[0][1] if v <= pts[0][0] else pts[-1][1]
        for (a, ya), (b, yb) in zip(pts, pts[1:]):
            if a < v <= b:
                y = ya + (yb - ya) * (v - a) / (b - a)
        out.append(y)
    return out


def imac_run(plateau=100.0, ft_h=50, el_h=400, el=True):
    x = xs(4000, 40.0)
    uv = add(gauss(x, 5, 0.6, ft_h), gauss(x, 24, 0.5, el_h) if el else [0.0] * len(x))
    b = ramp(x, [(0, 0), (20, 0), (20.3, plateau), (40, plateau)])
    r = run_of(x, uv, extra={"Conc B": chan(x, b), "Cond": chan(x, [5 + 0.3 * v for v in b], "mS/cm")})
    return r


def test_method_for_technique():
    assert method_for_technique("IMAC") == "affinity" and method_for_technique("AC_PROTEIN_G") == "affinity"
    assert method_for_technique("IEX_CAT") == "iex" and method_for_technique("HIC") == "hic"
    assert method_for_technique("SEC") == "sec" and method_for_technique("DESALT") == "desalt"
    assert method_for_technique("nope") is None
    assert analyze(peak(15, 0.5, 100))["method"] is None and "method_report" not in analyze(peak(15, 0.5, 100))


def test_decimate_window():
    x = xs(10000, 100.0)
    ch = chan(x, gauss(x, 50, 1.0, 100), "mAU")
    d = decimate_window(ch, 40, 60, 500)
    assert min(d["x_ml"]) >= 40 and max(d["x_ml"]) <= 60 and len(d["y"]) <= 504
    assert abs(max(d["y"]) - 100) < 0.01  # peak kept
    e = decimate_window(ch, 200, 300)
    assert e["x_ml"] == [] and e["y"] == []
    assert len(decimate_window(ch)["y"]) <= 3004


def test_sec_method():
    x = xs(3000, 30.0)
    uv = add(gauss(x, 8, 0.3, 5), gauss(x, 11.2, 0.3, 20), gauss(x, 12.8, 0.35, 100), gauss(x, 20, 0.3, 10))
    cal = {"slope": -0.4, "intercept": 0.4 + 0.4 * math.log10(150000)}
    a = analyze(run_of(x, uv), vo_ml=8, vt_ml=20, column_cv_ml=24, method="sec", target={"mw_da": 150000}, calibration=cal)
    r = a["method_report"]
    assert abs(r["monomer_apex_ml"] - 12.8) < 0.05 and abs(r["apparent_mw_monomer_da"] / 150000 - 1) < 0.05
    assert abs(r["expected_ve_ml"] - 12.8) < 0.01 and abs(r["ve_deviation_pct"]) < 1
    assert 12 < r["aggregate_pct"] < 25 and r["fragment_pct"] == 0 and abs(r["monomer_pct"] + r["aggregate_pct"] - 100) < 1e-6
    assert r["monomer_resolution"] and not any("earlier than expected" in f for f in r["findings"])
    assert any("aggregate above 10%" in f for f in r["findings"])
    assert next(p for p in a["peaks"] if "included_volume" in p["flags"])["apparent_mw_da"] > 0
    b = analyze(run_of(x, uv), vo_ml=8, vt_ml=20, method="sec", target={"mw_da": 75000}, calibration=cal)["method_report"]
    assert any("possible dimer/oligomer" in f for f in b["findings"]), b["findings"]
    c = analyze(run_of(x, uv), vo_ml=8, vt_ml=20, method="sec")["method_report"]
    assert c["monomer_apex_ml"] is not None and any("calibration" in w for w in c["warnings"])


def test_yield_formula():
    # 100 mAU*ml = 0.1 AU*ml; 0.1 * 50000 / (50000 * 0.2) = 0.5 mg
    assert abs(mass_mg(100.0, 50000, 50000, 0.2) - 0.5) < 1e-12


def test_affinity_imac_step():
    a = analyze(imac_run(), method="affinity", target={"mw_da": 50000, "eps280": 50000}, path_cm=0.2)
    r = a["method_report"]
    assert r["elution_mode"] == "step" and r["n_elution_peaks"] == 1
    assert [p["segment"] for p in a["peaks"]] == ["flowthrough", "elution"]
    assert abs(r["main_peak"]["b_pct"] - 100) < 1 and abs(r["main_peak"]["cond_ms_cm"] - 35) < 0.5
    assert abs(r["flowthrough_area_pct"] - 100 * 30 / 230) < 1.5
    hand = 400 * 0.5 * math.sqrt(2 * math.pi) / 1000 * 50000 / (50000 * 0.2)  # 2.5066 mg
    assert abs(r["yield_mg"] - hand) / hand < 0.03 and not r["uv_saturated"]
    n = analyze(imac_run(), method="affinity")["method_report"]
    assert n["yield_mg"] is None and any("protein mass" in w and "path length" in w for w in n["warnings"])
    run = imac_run(el_h=900)
    run["channels"]["UV"]["y"] = [min(v, 500.0) for v in run["channels"]["UV"]["y"]]
    assert analyze(run, method="affinity")["method_report"]["uv_saturated"]
    assert analyze(imac_run(el=False), method="affinity")["method_report"]["main_peak"] is None


def test_iex_gradient():
    x = xs(4000, 40.0)
    uv = add(gauss(x, 6, 0.5, 80), gauss(x, 25, 0.3, 100), gauss(x, 25.8, 0.3, 90))
    b = ramp(x, [(0, 0), (15, 0), (35, 100), (40, 100)])
    run = run_of(x, uv, extra={"Conc B": chan(x, b), "Cond": chan(x, [5 + 0.5 * v for v in b], "mS/cm")})
    a = analyze(run, method="iex", column_cv_ml=5)
    r = a["method_report"]
    assert r["elution_mode"] == "gradient" and a["peaks"][0]["segment"] == "flowthrough"
    assert abs(r["gradient"]["slope_b_per_ml"] - 5.0) < 0.1 and abs(r["gradient"]["slope_b_per_cv"] - 25) < 0.5
    assert abs(a["peaks"][1]["b_pct"] - 50) < 2 and abs(a["peaks"][1]["cond_ms_cm"] - 30) < 1.5
    assert any("did not bind" in f for f in r["findings"]) and any("co-elution" in f for f in r["findings"])
    h = analyze(run, method="hic")["method_report"]
    assert h["segments"] and not any("did not bind: check pH" in f for f in h["findings"])


def test_desalt():
    x = xs(3000, 30.0)
    cond = lambda mu: add([2.0] * len(x), gauss(x, mu, 0.8, 40))
    ok = analyze(run_of(x, gauss(x, 8, 0.4, 100), extra={"Cond": chan(x, cond(16), "mS/cm")}), method="desalt")["method_report"]
    assert abs(ok["separation_ml"] - 8) < 0.1 and ok["overlap"] is False and ok["carryover_salt_pct"] < 5
    bad = analyze(run_of(x, gauss(x, 8, 0.4, 100), extra={"Cond": chan(x, cond(9.5), "mS/cm")}), method="desalt")["method_report"]
    assert bad["overlap"] is True and bad["carryover_salt_pct"] > 10 and bad["findings"]


def test_fingerprint_affinity():
    kw = {"method": "affinity", "target": {"mw_da": 50000, "eps280": 50000}, "path_cm": 0.2}
    ref = analyze(imac_run(), **kw)
    fp = make_fingerprint(ref)
    assert fp["method"] == "affinity" and fp["peaks"][-1]["band"]["b_pct"] == [95.0, 105.0] and "cond" in fp["peaks"][-1]["band"]
    assert compare(analyze(imac_run(), **kw), fp)["verdict"] == "pass"
    w = compare(analyze(imac_run(plateau=60, ft_h=250, el_h=200), **kw), fp)
    assert w["verdict"] == "warn" and any("%B" in t and "reference" in t for t in w["alerts"]), w["alerts"]
    assert any("flow-through share rose" in t for t in w["alerts"]) and any("yield dropped" in t for t in w["alerts"])
    assert compare(analyze(imac_run(el=False), **kw), fp)["verdict"] == "fail"


def test_old_fingerprint_compat():
    old = make_fingerprint(analyze(imac_run()))
    assert old["method"] is None
    for k in ("method", "method_ref"):
        old.pop(k)
    for e in old["peaks"]:
        e["band"].pop("b_pct", None)
    assert compare(analyze(imac_run(), method="affinity"), old)["verdict"] == "pass"


def test_pool():
    from labchrom import pool_stats, fraction_ranges
    x = xs()
    y = gauss(x, 15, 0.5, 100)
    fr = [{"name": str(i), "ml": float(i), "min": None} for i in range(10, 21)]
    run = run_of(x, y, fractions=fr)
    a = analyze(run, "UV")
    wide = pool_stats(run, a, list(range(3, 8)))          # fractions 13..17
    narrow = pool_stats(run, a, [5])                      # fraction 15 only
    assert abs(wide["volume_ml"] - 5.0) < 1e-9 and wide["fractions"] == ["13", "14", "15", "16", "17"]
    assert wide["coverage_pct"] > 90 and narrow["coverage_pct"] < wide["coverage_pct"] - 10
    assert wide["uv_share_pct"] > 99 and wide["mass_mg"] is None and any("missing" in w for w in wide["warnings"])
    w2 = pool_stats(run, a, list(range(3, 8)), target={"mw_da": 30000.0, "eps280": 30000.0}, path_cm=0.2)
    assert w2["mass_mg"] > 0 and abs(w2["conc_mg_ml"] - w2["mass_mg"] / 5.0) < 1e-9
    assert fraction_ranges(fr, [0, 1, 3], 30.0) == [(10.0, 12.0), (13.0, 14.0)]
    try: pool_stats(run, a, [99]); assert False
    except ValueError: pass
    try: pool_stats(run_of(x, y), a, [0]); assert False
    except ValueError: pass


def test_res_sample():
    path = os.environ.get("LABCHROM_SAMPLE")
    if not path:
        print("skip sample (LABCHROM_SAMPLE unset)")
        return
    r = parse_res(open(path, "rb").read())
    lens = {len(c["y"]) for c in r["channels"].values()}
    assert len(r["channels"]) == 6 and len(lens) == 1, (list(r["channels"]), lens)


def test_cond_prefers_ms_cm():
    run = {"channels": {"Cond %": {"unit": "%"}, "Cond": {"unit": "mS/cm"}}}
    run2 = {"channels": {"Cond%": {"unit": "%"}, "Conductivity": {"unit": "mS/cm"}}}
    assert analysis.find_channel(run, "cond")[0] == "Cond"
    assert analysis.find_channel(run2, "cond")[0] == "Conductivity"


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("ok")
