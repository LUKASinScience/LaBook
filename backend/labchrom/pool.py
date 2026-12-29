# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Statistics for a pool of selected fractions: volume, peak coverage, UV share, concentration, yield."""
from .analysis import find_channel
from .methods import mass_mg


def fraction_ranges(fractions, idxs, end_ml):
    """Merged (start_ml, end_ml) ranges of the chosen fraction indexes. A fraction runs until the next one starts."""
    fr = sorted(fractions, key=lambda f: f["ml"])
    order = {id(f): i for i, f in enumerate(fr)}
    steps = sorted(b["ml"] - a["ml"] for a, b in zip(fr, fr[1:]) if b["ml"] > a["ml"])
    last = steps[len(steps) // 2] if steps else 1.0
    out = []
    for i in sorted(set(idxs)):
        if not 0 <= i < len(fractions):
            raise ValueError("fraction index %r out of range" % (i,))
        f = fractions[i]
        k = order[id(f)]
        b = fr[k + 1]["ml"] if k + 1 < len(fr) else min(end_ml, f["ml"] + last) if end_ml > f["ml"] else f["ml"] + last
        out.append((f["ml"], b))
    out.sort()
    merged = []
    for a, b in out:
        if merged and a <= merged[-1][1] + 1e-9:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return [tuple(m) for m in merged]


def _y_at(xs, ys, x):
    if x <= xs[0]: return ys[0]
    if x >= xs[-1]: return ys[-1]
    lo, hi = 0, len(xs) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if xs[mid] <= x: lo = mid
        else: hi = mid
    t = (x - xs[lo]) / ((xs[hi] - xs[lo]) or 1.0)
    return ys[lo] + t * (ys[hi] - ys[lo])


def _integrate(xs, ys, a, b, f=lambda x, y: y):
    """Trapezoid integral of f(x, y(x)) over [a, b] on the sampled trace."""
    if b <= a: return 0.0
    pts = [a] + [x for x in xs if a < x < b] + [b]
    vals = [f(x, _y_at(xs, ys, x)) for x in pts]
    return sum((pts[i + 1] - pts[i]) * (vals[i] + vals[i + 1]) / 2 for i in range(len(pts) - 1))


def _mean(run, key, ranges, vol):
    try: _, c = find_channel(run, key)
    except ValueError: return None
    if not vol: return None
    return sum(_integrate(c["x_ml"], c["y"], a, b) for a, b in ranges) / vol


def pool_stats(run, analysis, idxs, target=None, path_cm=None):
    fr = run.get("fractions") or []
    if not fr: raise ValueError("this run has no fractions")
    ch = run["channels"][analysis["channel"]]
    xs, ys = ch["x_ml"], ch["y"]
    ranges = fraction_ranges(fr, idxs, xs[-1])
    vol = sum(b - a for a, b in ranges)
    st = {"fractions": [fr[i]["name"] for i in sorted(set(idxs))], "ranges": [list(r) for r in ranges], "volume_ml": vol,
          "unit": ch.get("unit", ""), "mean_signal": _mean(run, analysis["channel"], ranges, vol), "peaks": [],
          "main_peak_idx": None, "coverage_pct": None, "uv_share_pct": None, "mass_mg": None, "conc_mg_ml": None,
          "a260_a280": None, "cond_ms_cm": _mean(run, "cond", ranges, vol), "warnings": []}
    for p in analysis.get("peaks", []):
        y0, y1 = _y_at(xs, ys, p["start_ml"]), _y_at(xs, ys, p["end_ml"])
        base = lambda x, y, p=p, y0=y0, y1=y1: max(0.0, y - (y0 + (y1 - y0) * (x - p["start_ml"]) / ((p["end_ml"] - p["start_ml"]) or 1.0)))
        total = _integrate(xs, ys, p["start_ml"], p["end_ml"], base)
        inside = sum(_integrate(xs, ys, max(a, p["start_ml"]), min(b, p["end_ml"]), base) for a, b in ranges)
        if inside > 0:
            st["peaks"].append({"idx": p["idx"], "area_in_pool": inside, "coverage_pct": 100.0 * inside / total if total else None})
    tot_in = sum(q["area_in_pool"] for q in st["peaks"])
    if st["peaks"]:
        main = max(st["peaks"], key=lambda q: q["area_in_pool"])
        st["main_peak_idx"], st["coverage_pct"] = main["idx"], main["coverage_pct"]
        st["uv_share_pct"] = 100.0 * main["area_in_pool"] / tot_in if tot_in else None
        st["warnings"].append("UV share is the main peak's share of the UV area in the pool, not a measured purity (check by SDS-PAGE)")
        tg = target or {}
        miss = [n for n, v in (("protein mass (enter a sequence)", tg.get("mw_da")), ("extinction coefficient (enter a sequence)", tg.get("eps280")), ("path length", path_cm)) if not v]
        if miss:
            st["warnings"].append("mass and concentration not calculated: missing " + ", ".join(miss))
        else:
            u = ch.get("unit", "").lower().replace(" ", "")
            a_mau = main["area_in_pool"] * (1000.0 if u == "au" else 1.0)
            st["mass_mg"] = mass_mg(a_mau, tg["mw_da"], tg["eps280"], path_cm)
            st["conc_mg_ml"] = st["mass_mg"] / vol if vol else None
    else:
        st["warnings"].append("no detected peak lies in this pool")
    a260, a280 = _mean(run, "260", ranges, vol), _mean(run, "280", ranges, vol)
    if a260 is not None and a280:
        st["a260_a280"] = a260 / a280
    return st


def window_stats(run, analysis, x0, x1, target=None, path_cm=None):
    """Hand-picked integration window [x0, x1] ml: area above the straight line between the window ends, apex,
    height, width at half height, mean A260/A280, and protein mass when MW, extinction and path length are known."""
    if not x1 > x0: raise ValueError("the end of the window must be after its start")
    ch = run["channels"][analysis["channel"]]
    xs, ys = ch["x_ml"], ch["y"]
    if x1 < xs[0] or x0 > xs[-1]: raise ValueError("the window is outside the run")
    x0, x1 = max(x0, xs[0]), min(x1, xs[-1])
    y0, y1 = _y_at(xs, ys, x0), _y_at(xs, ys, x1)
    line = lambda x: y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    net = lambda x, y: max(0.0, y - line(x))
    pts = [x0] + [x for x in xs if x0 < x < x1] + [x1]
    apex = max(pts, key=lambda x: net(x, _y_at(xs, ys, x)))
    h = net(apex, _y_at(xs, ys, apex))
    nv = [net(x, _y_at(xs, ys, x)) for x in pts]
    ia = next(i for i, v in enumerate(nv) if v >= h / 2) if h > 0 else 0
    ib = max(i for i, v in enumerate(nv) if v >= h / 2) if h > 0 else 0

    def cross(i, j):  # linear interpolation of the half-height crossing between points i (below) and j (above)
        return pts[i] + (pts[j] - pts[i]) * (h / 2 - nv[i]) / ((nv[j] - nv[i]) or 1.0) if 0 <= i < len(pts) else pts[j]
    fwhm = cross(ib + 1, ib) - cross(ia - 1, ia) if ib + 1 < len(pts) and ia > 0 else None
    area = _integrate(xs, ys, x0, x1, net)
    out = {"x0": x0, "x1": x1, "volume_ml": x1 - x0, "unit": ch.get("unit", ""), "area": area, "apex_ml": apex, "height": h,
           "fwhm_ml": fwhm if h > 0 else None, "mass_mg": None, "conc_mg_ml": None, "a260_a280": None, "warnings": []}
    tg = target or {}
    miss = [n for n, v in (("protein mass (enter a sequence)", tg.get("mw_da")), ("extinction coefficient (enter a sequence)", tg.get("eps280")), ("path length", path_cm)) if not v]
    if miss:
        out["warnings"].append("mass not calculated: missing " + ", ".join(miss))
    else:
        u = ch.get("unit", "").lower().replace(" ", "")
        out["mass_mg"] = mass_mg(area * (1000.0 if u == "au" else 1.0), tg["mw_da"], tg["eps280"], path_cm)
        out["conc_mg_ml"] = out["mass_mg"] / (x1 - x0)
    a260, a280 = _mean(run, "260", [(x0, x1)], x1 - x0), _mean(run, "280", [(x0, x1)], x1 - x0)
    if a260 is not None and a280: out["a260_a280"] = a260 / a280
    return out
