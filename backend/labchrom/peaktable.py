"""Peak table exported from the chromatography software (UNICORN: Retention, Area, Height, Area %) read as a second
opinion next to LaBook's own peak detection. Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed."""
import re

from .csv_import import _num, _split

# column role -> header words; first match wins, so "area %" is tested before "area"
_ROLES = (("pct", r"%|percent"), ("area", r"area"), ("height", r"height"), ("ret", r"retention|apex|\bvolume\b|\bml\b"), ("name", r"peak|name"))


def parse_peak_table(text):
    """Text of a peak table (tab/semicolon/comma separated) -> [{name, retention, area, height, pct_area}]. ValueError if none."""
    delim, rows = _split([l for l in text.replace("\ufeff", "").splitlines() if l.strip()])
    dec = delim != ","
    for i, r in enumerate(rows):
        roles = {}
        for c, h in enumerate(r):
            for role, pat in _ROLES:
                if role not in roles and re.search(pat, h.lower()): roles[role] = c; break
        if "ret" in roles and ("area" in roles or "height" in roles):
            break
    else:
        raise ValueError("no peak table header (Retention plus Area or Height) found")
    out = []
    for r in rows[i + 1:]:
        g = lambda role: _num(r[roles[role]], dec) if role in roles and roles[role] < len(r) else None
        ret = g("ret")
        if ret is None: continue
        out.append({"name": r[roles["name"]] if "name" in roles and roles["name"] < len(r) else "", "retention": ret,
                    "area": g("area"), "height": g("height"), "pct_area": g("pct")})
    if not out: raise ValueError("the peak table has no rows")
    return out


def compare_table(peaks, table, tol=0.10):
    """Match each table peak to the nearest own peak by retention. Differences above tol in area or height mean the
    baseline or the peak limits differ between the two."""
    rows, used = [], set()
    for t in table:
        near = min(((abs(p["apex_ml"] - t["retention"]), i) for i, p in enumerate(peaks) if i not in used), default=None)
        row = {"table": t, "own": None, "alerts": []}
        if near and near[0] <= max(0.3, 0.03 * t["retention"]):
            used.add(near[1]); p = row["own"] = peaks[near[1]]
            for key, label in (("area", "area"), ("height", "height")):
                if t[key] and p[key] and abs(p[key] - t[key]) / t[key] > tol:
                    row["alerts"].append(f"{label} differs {100 * (p[key] - t[key]) / t[key]:+.0f}% from the table: baseline or peak limits differ")
        else:
            row["alerts"].append("peak in the table, not found by LaBook")
        rows.append(row)
    extra = [{"apex_ml": p["apex_ml"], "alerts": ["peak found by LaBook, not in the table"]} for i, p in enumerate(peaks) if i not in used]
    return {"rows": rows, "only_own": extra, "ok": not extra and all(not r["alerts"] for r in rows)}
