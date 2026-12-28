# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Peak analysis for one chromatogram channel. Pure Python, stdlib only."""
import bisect
import math
import re

# Defaults are standard chromatography conventions (USP tailing, Kav, 5.54 plate formula, Rs=1.18*dV/(w1+w2)).
# Verify thresholds against the instrument handbook (the Cytiva handbook could not be retrieved).
DEFAULT_PARAMS = {
    "smooth_method": "savgol",    # savgol, mean, median or gauss
    "smooth_window": None,        # odd points for Savitzky-Golay (quadratic); None = auto from n
    "baseline": "linear",         # "linear" (edge medians) or "min" (block-minimum envelope)
    "baseline_edge_frac": 0.02,
    "baseline_blocks": 20,
    "min_height_frac": 0.02,      # of the tallest baseline-corrected point
    "min_height_abs": 0.0,
    "noise_k": 5.0,               # min peak height = noise_k * robust noise sigma
    "end_frac": 0.02,             # peak ends when trace falls below this fraction of apex height
    "rise_frac": 0.01,            # re-rise (fraction of apex) that marks a valley
    "shoulder_frac": 0.1,         # 2nd-derivative minimum must reach this fraction of the deepest one
    "shoulder_window_mult": 2,
    "tailing_t": 1.2, "fronting_t": 0.9, "poor_t": 2.0,
    "void_kav": 0.05, "void_window_frac": 0.05,
    "included_kav": 0.95, "included_window_frac": 0.03,
    "a260_a280_max": 0.8,
    "min_points": 11,
}


def _median(v):
    s = sorted(v)
    n = len(s)
    return s[n // 2] if n % 2 else 0.5 * (s[n // 2 - 1] + s[n // 2])


def find_channel(run, key):
    """Case-insensitive channel lookup: exact, then prefix, then substring ('UV' prefers a 280 channel)."""
    k = key.lower()
    names = list(run["channels"])
    for test in (lambda n: n.lower() == k, lambda n: n.lower().startswith(k), lambda n: k in n.lower()):
        c = [n for n in names if test(n)]
        if c:
            if k == "uv":
                c = [n for n in c if "280" in n] or c
            if k == "cond":  # UNICORN also records %-conductivity
                c = [n for n in c if "ms" in run["channels"][n].get("unit", "").lower()] or c
            return c[0], run["channels"][c[0]]
    raise ValueError("channel %r not found (have: %s)" % (key, ", ".join(names)))


def _sg(y, w):
    if w < 5 or len(y) < w:
        return list(y)
    m = (w - 1) // 2
    d = (2 * m - 1) * (2 * m + 1) * (2 * m + 3)
    c = [3 * (3 * m * m + 3 * m - 1 - 5 * i * i) / d for i in range(-m, m + 1)]
    n = len(y)
    out = []
    for i in range(n):
        s = 0.0
        for k, ck in enumerate(c):
            j = i + k - m
            s += ck * y[0 if j < 0 else n - 1 if j >= n else j]
        out.append(s)
    return out


def _smooth(y, w, method):
    """Smoothing for peak detection: savgol (default, keeps peak height), mean, median (removes spikes) or gauss."""
    if method in (None, "savgol"):
        return _sg(y, w)
    if method not in ("mean", "median", "gauss"):
        raise ValueError("unknown smoothing method %r" % (method,))
    if w < 3 or len(y) < w:
        return list(y)
    m, n = (w - 1) // 2, len(y)
    k = [math.exp(-0.5 * (i / (m / 3.0)) ** 2) for i in range(-m, m + 1)] if method == "gauss" else None
    out = []
    for i in range(n):
        win = [y[min(max(i + j, 0), n - 1)] for j in range(-m, m + 1)]  # edges repeat the end value, as in _sg
        out.append(_median(win) if method == "median" else sum(a * b for a, b in zip(win, k)) / sum(k) if k else sum(win) / w)
    return out


def _baseline(x, y, method, edge, blocks):
    n = len(y)
    if method == "min":
        b = max(2, min(blocks, n // 5))
        pts = []
        for k in range(b):
            lo, hi = k * n // b, (k + 1) * n // b
            i = min(range(lo, hi), key=lambda j: y[j])
            pts.append((x[i], y[i]))
        px = [p[0] for p in pts]
        out = []
        for xv in x:
            j = bisect.bisect_left(px, xv)
            if j == 0:
                out.append(pts[0][1])
            elif j >= len(pts):
                out.append(pts[-1][1])
            else:
                (xa, ya), (xb, yb) = pts[j - 1], pts[j]
                out.append(ya + (yb - ya) * (xv - xa) / (xb - xa) if xb > xa else ya)
        return out, {"method": "min", "blocks": b}
    k = max(3, int(n * edge))
    y0, y1 = _median(y[:k]), _median(y[-k:])
    x0, x1 = sum(x[:k]) / k, sum(x[-k:]) / k
    sl = (y1 - y0) / (x1 - x0) if x1 > x0 else 0.0
    return [y0 + sl * (xv - x0) for xv in x], {"method": "linear", "y_start": y0, "y_end": y1, "slope": sl}


def _interp(x, y, v):
    j = bisect.bisect_left(x, v)
    if j <= 0:
        return y[0]
    if j >= len(x):
        return y[-1]
    return y[j - 1] + (y[j] - y[j - 1]) * (v - x[j - 1]) / (x[j] - x[j - 1]) if x[j] > x[j - 1] else y[j]


def _cross(x, s, a, lo, hi, level):
    """x positions where s falls to `level` left and right of apex a, bounded by [lo, hi]."""
    j = a
    while j > lo and s[j] > level:
        j -= 1
    left = x[j] if s[j] > level or j == a else x[j] + (x[j + 1] - x[j]) * (level - s[j]) / (s[j + 1] - s[j])
    j = a
    while j < hi and s[j] > level:
        j += 1
    right = x[j] if s[j] > level or j == a else x[j - 1] + (x[j] - x[j - 1]) * (s[j - 1] - level) / (s[j - 1] - s[j])
    return left, right


def _walk(s, a, step, lim, end_level, rise_tol):
    j, best = a, a
    while 0 <= j + step < len(s) and (j + step - lim) * step <= 0:
        j += step
        if s[j] < s[best]:
            best = j
        if s[j] <= end_level:
            return j
        if s[j] - s[best] > rise_tol:
            break
    return best


def _ratio(run, apex, edge):
    def val(tag):
        for n, ch in run["channels"].items():
            if tag in n and "uv" in n.lower():
                pairs = sorted(zip(ch["x_ml"], ch["y"]))
                if len(pairs) < 11:
                    return None
                x, y = [p[0] for p in pairs], [p[1] for p in pairs]
                b, _ = _baseline(x, y, "linear", edge, 0)
                return _interp(x, y, apex) - _interp(x, b, apex)
        return None
    a, b = val("260"), val("280")
    return a / b if a is not None and b and b > 0 else None


METHODS = ("sec", "affinity", "iex", "hic", "desalt")
_TECH = {"IMAC": "affinity", "AC_GST": "affinity", "AC_STREP": "affinity", "AC_MBP": "affinity",
         "AC_PROTEIN_A": "affinity", "AC_PROTEIN_G": "affinity", "AC_HEPARIN": "affinity", "AC_OTHER": "affinity",
         "IEX_AN": "iex", "IEX_CAT": "iex",
         "HIC": "hic", "SEC": "sec", "DESALT": "desalt"}


def method_for_technique(tech):
    """Map a technique id (e.g. 'IMAC', 'IEX_AN') to an analysis method, or None if unknown."""
    return _TECH.get(tech)


def validate_params(params):
    """Only known settings with sane values; ValueError names the first bad one."""
    out = {}
    for k, v in (params or {}).items():
        if k not in DEFAULT_PARAMS: raise ValueError(f"unknown setting {k}")
        d = DEFAULT_PARAMS[k]
        if k == "smooth_method" and v not in ("savgol", "mean", "median", "gauss"): raise ValueError("smooth_method")
        if k == "baseline" and v not in ("linear", "min"): raise ValueError("baseline")
        if k in ("smooth_method", "baseline"): out[k] = v; continue
        if v is None and d is None: out[k] = None; continue
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not (0 <= v < 1e6): raise ValueError(f"{k} must be a number")
        if k == "smooth_window" and (int(v) != v or v < 5): raise ValueError("smooth_window must be a whole number, 5 or more")
        out[k] = int(v) if isinstance(d, int) and not isinstance(d, bool) and int(v) == v else v
    return out


def analyze(run, channel="UV", vo_ml=None, vt_ml=None, column_cv_ml=None, params=None,
            method=None, target=None, path_cm=None, calibration=None):
    if method is not None and method not in METHODS:
        raise ValueError("unknown method %r (use one of %s)" % (method, ", ".join(METHODS)))
    P = dict(DEFAULT_PARAMS)
    P.update(params or {})
    name, ch = find_channel(run, channel)
    pairs = sorted(zip(ch["x_ml"], ch["y"]), key=lambda p: p[0])
    x, y = [], []
    for xv, yv in pairs:  # strictly increasing x so interpolation is defined
        if x and xv <= x[-1]:
            continue
        x.append(xv)
        y.append(yv)
    n = len(x)
    if n < P["min_points"]:
        raise ValueError("too few points to analyse (%d)" % n)
    w = P["smooth_window"] or min(51, max(5, round(n / 200)))
    w += 1 - w % 2
    bl, binfo = _baseline(x, y, P["baseline"], P["baseline_edge_frac"], P["baseline_blocks"])
    yc = [a - b for a, b in zip(y, bl)]
    s = _smooth(yc, w, P["smooth_method"])
    d = [yc[i + 1] - yc[i] for i in range(n - 1)]
    md = _median(d)
    sigma = 1.4826 * _median([abs(v - md) for v in d]) / math.sqrt(2)
    smax = max(s)
    warnings = []
    thr = max(P["min_height_abs"], P["min_height_frac"] * smax, P["noise_k"] * sigma)
    cands = [i for i in range(1, n - 1) if s[i] > s[i - 1] and s[i] >= s[i + 1] and s[i] >= thr]
    raw = []
    for a in cands:
        rt = max(P["rise_frac"] * s[a], 2 * sigma)
        lo = _walk(s, a, -1, 0, P["end_frac"] * s[a], rt)
        hi = _walk(s, a, 1, n - 1, P["end_frac"] * s[a], rt)
        if s[a] - max(s[lo], s[hi]) >= thr:
            raw.append((a, lo, hi))
    # A maximum that no valley deeper than the re-rise tolerance separates from a higher one is noise ripple on that
    # peak (a flat top gives several); without this a broad noisy peak is reported as 4-5 near-identical peaks.
    def _ripple(a, b, tol):
        return min(s[min(a, b):max(a, b) + 1]) > s[a] - tol
    raw = [(a, lo, hi) for a, lo, hi in raw
           if not any((s[b] > s[a] or (s[b] == s[a] and b < a)) and _ripple(a, b, max(P["rise_frac"] * s[a], 2 * sigma))
                      for b, _, _ in raw if b != a)]
    k2 = max(2, (w * P["shoulder_window_mult"]) // 2)
    s2 = _sg(yc, w * P["shoulder_window_mult"] + 1)
    d2 = [0.0] * n
    for i in range(k2, n - k2):
        d2[i] = s2[i - k2] - 2 * s2[i] + s2[i + k2]
    peaks = []
    for idx, (a, lo, hi) in enumerate(raw):
        h = s[a]
        wl, wr = _cross(x, s, a, lo, hi, h / 2)
        area = sum(0.5 * (s[i] + s[i + 1]) * (x[i + 1] - x[i]) for i in range(lo, hi))
        l5, r5 = _cross(x, s, a, lo, hi, 0.05 * h)
        l10, r10 = _cross(x, s, a, lo, hi, 0.10 * h)
        fw = x[a] - l5
        tail = (r5 - l5) / (2 * fw) if fw > 0 else None
        asym = (r10 - x[a]) / (x[a] - l10) if x[a] > l10 else None
        wh = wr - wl
        plates = 5.54 * (x[a] / wh) ** 2 if wh > 0 else None
        kav = (x[a] - vo_ml) / (vt_ml - vo_ml) if vo_ml is not None and vt_ml is not None and vt_ml > vo_ml else None
        flags = []
        if tail is not None:
            if P["fronting_t"] <= tail <= P["tailing_t"]:
                flags.append("symmetric")
            elif tail > P["tailing_t"]:
                flags.append("tailing")
            else:
                flags.append("fronting")
            if tail > P["poor_t"]:
                flags.append("poor_symmetry")
        seg = range(max(lo, k2), min(hi, n - k2))
        dmin = min((d2[i] for i in seg), default=0.0)
        shoulders = [x[i] for i in seg if dmin < 0 and d2[i] < d2[i - 1] and d2[i] <= d2[i + 1]
                     and d2[i] < P["shoulder_frac"] * dmin and abs(i - a) > k2]
        if shoulders:
            flags.append("shoulder")
        if (kav is not None and kav <= P["void_kav"]) or (vo_ml and abs(x[a] - vo_ml) <= P["void_window_frac"] * vo_ml):
            flags.append("void_peak")
        if (kav is not None and kav >= P["included_kav"]) or (vt_ml and abs(x[a] - vt_ml) <= P["included_window_frac"] * vt_ml):
            flags.append("included_volume")
        ratio = _ratio(run, x[a], P["baseline_edge_frac"])
        if ratio is not None and ratio > P["a260_a280_max"]:
            flags.append("nucleic_acid_suspected")
        fr = run.get("fractions") or []
        fr = sorted(fr, key=lambda f: f["ml"])
        names = [f["name"] for i, f in enumerate(fr) if f["ml"] <= x[hi] and (i + 1 >= len(fr) or fr[i + 1]["ml"] > x[lo])]
        peaks.append({"idx": idx, "start_ml": x[lo], "apex_ml": x[a], "end_ml": x[hi], "height": h, "area": area,
                      "width_half_ml": wh, "tailing_usp": tail, "asymmetry_10": asym, "plates": plates, "kav": kav,
                      "pct_area": 0.0, "flags": flags, "fractions": names, "a260_a280": ratio, "shoulder_ml": shoulders,
                      "ve_cv": x[a] / column_cv_ml if column_cv_ml else None,
                      "segment": None, "b_pct": None, "cond_ms_cm": None, "apparent_mw_da": None, "mw_flag": None})
    total = sum(p["area"] for p in peaks)
    for p in peaks:
        p["pct_area"] = 100 * p["area"] / total if total > 0 else 0.0
    res = [{"a": p["idx"], "b": q["idx"],
            "resolution": 1.18 * (q["apex_ml"] - p["apex_ml"]) / (p["width_half_ml"] + q["width_half_ml"])
            if p["width_half_ml"] + q["width_half_ml"] > 0 else None} for p, q in zip(peaks, peaks[1:])]
    if not peaks:
        warnings.append("no peaks found")
    if vo_ml is None or vt_ml is None:
        warnings.append("vo/vt not given: Kav and aggregate content not assessed")
    agg = None if vo_ml is None else sum(p["pct_area"] for p in peaks if "void_peak" in p["flags"])
    big = max(peaks, key=lambda p: p["area"]) if peaks else None
    pc = next((c for n_, c in run["channels"].items() if "press" in n_.lower()), None)
    out = {"channel": name, "unit": ch.get("unit", ""), "baseline": binfo, "peaks": peaks, "pairs": res,
            "vo_ml": vo_ml, "vt_ml": vt_ml, "column_cv_ml": column_cv_ml,
            "summary": {"n_peaks": len(peaks), "aggregate_pct": agg,
                        "a260_a280": big["a260_a280"] if big else None,
                        "pressure_max": max(pc["y"]) if pc and pc["y"] else None, "warnings": warnings,
                        "noise_sigma": sigma},
            "params": P, "method": method}
    if method:
        from .methods import build_report
        out["method_report"] = build_report(run, out, y, target, path_cm, calibration)
    return out


def decimate_window(ch, x0=None, x1=None, max_points=3000):
    """Slice a channel to the x_ml window [x0, x1] first, then min/max-decimate (same shape as decimate)."""
    xs = ch["x_ml"]
    lo = 0 if x0 is None else bisect.bisect_left(xs, x0)
    hi = len(xs) if x1 is None else bisect.bisect_right(xs, x1)
    xm = ch.get("x_min")
    sub = {"unit": ch.get("unit", ""), "x_ml": list(xs[lo:hi]), "y": list(ch["y"][lo:hi]),
           "x_min": list(xm[lo:hi]) if xm else None}
    return decimate(sub, max_points)


def decimate(ch, max_points=3000):
    """Min/max bucket decimation of a channel dict; keeps peak tops and troughs."""
    n = len(ch["y"])
    if n <= max_points or max_points < 4:
        return dict(ch)
    nb = max_points // 2
    keep = {0, n - 1}
    for b in range(nb):
        lo, hi = b * n // nb, (b + 1) * n // nb
        if lo < hi:
            seg = range(lo, hi)
            keep.add(min(seg, key=lambda i: ch["y"][i]))
            keep.add(max(seg, key=lambda i: ch["y"][i]))
    idx = sorted(keep)
    out = {"unit": ch.get("unit", ""), "x_ml": [ch["x_ml"][i] for i in idx], "y": [ch["y"][i] for i in idx],
           "x_min": [ch["x_min"][i] for i in idx] if ch.get("x_min") else None}
    return out
