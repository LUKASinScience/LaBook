# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Importer for UNICORN-style 'Export to Excel/CSV' text (written from general knowledge, not a spec).

Layout assumed: optional title rows, 1-3 header rows (curve names, units), then numeric rows with
several (x, y) column pairs per curve. Columns are classified by header text, case-insensitive.
"""
import re

_AXIS_UNITS = {"ml": "ml", "min": "min", "minutes": "min", "s": "s"}
_UNIT_RE = re.compile(r"^(ml|min|minutes|s|mau|au|mv|ms/cm|ms|us/cm|%|bar|mpa|psi|ph|kpa|mm|g/l|ml/min|deg ?c|°c)$", re.I)


def _num(s, comma_dec):
    s = s.strip().strip('"')
    if not s:
        return None
    if comma_dec:
        s = s.replace(",", ".")
    try:
        v = float(s)
    except ValueError:
        return None
    return v if v == v and abs(v) != float("inf") else None


def _split(lines):
    sample = [l for l in lines[:60] if l.strip()]
    def steady(d):  # lines that share the most common non-zero count: a real delimiter repeats evenly, a decimal comma does not
        counts = [l.count(d) for l in sample if l.count(d)]
        return max(counts.count(n) for n in set(counts)) if counts else 0
    best = max(("\t", ";", ","), key=steady)  # ties keep the first: tab, then semicolon, then comma
    if steady(best) == 0:
        raise ValueError("no delimiter found in CSV")
    return best, [[c.strip().strip('"') for c in l.split(best)] for l in lines]


def _is_unit(t):
    return bool(_UNIT_RE.match(t.strip()))


def decode_text(raw):
    """Bytes of a table export to text: UNICORN writes UTF-16 (BOM), other tools UTF-8."""
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16", "replace")
    return raw.decode("utf-8-sig", "replace")


def xlsx_to_text(raw):
    """First worksheet of an .xlsx as tab-separated text, so Excel tables go through the same parser as CSV.
    shortcut: columns are found by their unit row (ml, mAU, ...) as in CSV; a column-mapping dialog if that fails on odd headers."""
    import io
    from openpyxl import load_workbook
    try:
        ws = load_workbook(io.BytesIO(raw), read_only=True, data_only=True).worksheets[0]
    except Exception as e:  # corrupt or not a workbook: openpyxl raises many types
        raise ValueError(f"not a readable Excel file ({e.__class__.__name__})")
    return "\n".join("\t".join("" if v is None else str(v) for v in row) for row in ws.iter_rows(values_only=True))


def parse_csv(text):
    """Parse UNICORN-like CSV/TSV text into the shared run dict. Raises ValueError if nothing usable."""
    if not isinstance(text, str):
        raise ValueError("text must be str")
    lines = [l for l in text.replace("﻿", "").splitlines()]
    delim, rows = _split(lines)
    comma_dec = delim != ","
    start = None
    for i, r in enumerate(rows):
        cells = [c for c in r if c]
        nums = [c for c in cells if _num(c, comma_dec) is not None]
        if len(nums) >= 2 and len(nums) * 2 >= len(cells):
            start = i
            break
    if start is None:
        raise ValueError("no numeric data rows found")
    width = max(len(r) for r in rows[start:])
    head = [r for r in rows[max(0, start - 3):start] if sum(1 for c in r if c) > 1 or width == 1]  # drop title rows
    cols = []
    for c in range(width):
        texts = [r[c] for r in head if c < len(r) and r[c]]
        unit = next((t for t in texts if _is_unit(t)), "")
        label = " ".join(t for t in texts if not _is_unit(t))
        cols.append((label, unit))
    # classify and bind each data column to the latest preceding axis columns
    plan, ax_ml, ax_min, last_label = [], None, None, ""
    for c, (label, unit) in enumerate(cols):
        u = _AXIS_UNITS.get(unit.lower())
        if u in ("ml", "min"):  # axis column; its label names the curve
            if u == "ml":
                ax_ml = c
            else:
                ax_min = c
            if label:
                last_label = label
            continue
        name = label or last_label
        if not name:
            continue
        kind = "fraction" if re.search(r"frac", name.lower()) else "event" if re.search(r"mark|inject|logbook|run log|event", name.lower()) else "curve"
        plan.append((c, name, unit, kind, ax_ml, ax_min))
        if label:
            last_label = label
    run = {"source_format": "csv",
           "meta": {"run_name": "", "run_date": "", "instrument": "", "software": "", "method_text": ""},
           "channels": {}, "fractions": [], "events": []}
    first = next((c for c in rows[0] if c), "") if start > 0 and rows[0] else ""
    if first and _num(first, comma_dec) is None and not _is_unit(first):
        run["meta"]["run_name"] = first
    data = rows[start:]

    def cell(r, c):
        return r[c] if c is not None and c < len(r) else ""

    for c, name, unit, kind, am, an in plan:
        if kind == "curve":
            xs, mins, ys = [], [], []
            for r in data:
                y = _num(cell(r, c), comma_dec)
                xm = _num(cell(r, am), comma_dec) if am is not None else None
                xt = _num(cell(r, an), comma_dec) if an is not None else None
                if y is None or (xm is None and xt is None):
                    continue
                xs.append(xm if xm is not None else xt)
                mins.append(xt)
                ys.append(y)
            if len(ys) >= 2:
                have_min = an is not None and all(m is not None for m in mins)
                if name in run["channels"]:
                    name += " (%d)" % c
                run["channels"][name] = {"unit": unit, "x_ml": xs, "x_min": mins if have_min else None, "y": ys}
                if am is None:
                    run["meta"]["note"] = "time-only export: x_ml holds minutes"
        else:
            for r in data:
                t = cell(r, c)
                if not t:
                    continue
                ml = _num(cell(r, am), comma_dec) if am is not None else None
                mn = _num(cell(r, an), comma_dec) if an is not None else None
                if kind == "fraction":
                    run["fractions"].append({"name": t, "ml": ml if ml is not None else mn, "min": mn})
                else:
                    run["events"].append({"min": mn, "ml": ml, "text": t})
    if not run["channels"]:
        raise ValueError("no curve columns recognised")
    return run


def read_table(raw, filename=""):
    """Bytes of an .xlsx, UTF-16 or UTF-8 table -> (rows of text cells, decimal comma?). Blank lines are dropped."""
    text = xlsx_to_text(raw) if filename.lower().endswith(".xlsx") else decode_text(raw)
    delim, rows = _split([l for l in text.replace("\ufeff", "").splitlines() if l.strip()])
    return rows, delim != ","


def normalise_run(run):
    """Every channel gets strictly rising x, no repeated x and only finite values of sane size (later code relies on it)."""
    ok = lambda v: isinstance(v, (int, float)) and abs(v) < 1e12  # NaN fails the comparison too
    for name in list(run.get("channels", {})):
        ch = run["channels"][name]
        xm = ch.get("x_min") if isinstance(ch.get("x_min"), list) and len(ch.get("x_min")) == len(ch["x_ml"]) else None
        keep, last = [], None
        for i in sorted(range(len(ch["x_ml"])), key=lambda i: ch["x_ml"][i] if ok(ch["x_ml"][i]) else float("inf")):
            if ok(ch["x_ml"][i]) and ok(ch["y"][i]) and (last is None or ch["x_ml"][i] > last):
                keep.append(i); last = ch["x_ml"][i]
        if len(keep) < 2: raise ValueError(f"channel {name} has fewer than 2 usable points")
        ch["x_ml"], ch["y"] = [ch["x_ml"][i] for i in keep], [ch["y"][i] for i in keep]
        if xm: ch["x_min"] = [xm[i] for i in keep]
    run["fractions"] = [f for f in run.get("fractions", []) if ok(f.get("ml"))]
    return run


def parse_mapped(rows, comma_dec, mapping):
    """Run from a table whose columns the user assigned: mapping = {first_row, x_col, x_unit 'ml'|'min',
    curves [{col, name, unit}], fraction_col (optional)}. ValueError on anything unusable."""
    try:
        first, xc, xu = int(mapping["first_row"]), int(mapping["x_col"]), mapping.get("x_unit", "ml")
        curves = [(int(c["col"]), str(c["name"]).strip()[:60], str(c.get("unit", "")).strip()[:20]) for c in mapping["curves"]]
        fc = mapping.get("fraction_col")
        fc = None if fc in (None, "") else int(fc)
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("the column assignment is incomplete")
    if xu not in ("ml", "min"): raise ValueError("the volume axis must be ml or min")
    if not curves or not all(n for _, n, _ in curves): raise ValueError("every curve needs a column and a name")
    if len({n for _, n, _ in curves}) < len(curves): raise ValueError("two curves have the same name")
    data = rows[max(first, 0):]
    cell = lambda r, c: r[c] if 0 <= c < len(r) else ""
    run = {"source_format": "csv", "meta": {"run_name": "", "run_date": "", "instrument": "", "software": "", "method_text": ""},
           "channels": {}, "fractions": [], "events": []}
    if xu == "min": run["meta"]["note"] = "time-only export: x_ml holds minutes"
    for c, name, unit in curves:
        pts = [(x, y) for x, y in ((_num(cell(r, xc), comma_dec), _num(cell(r, c), comma_dec)) for r in data) if x is not None and y is not None]
        if len(pts) < 2: raise ValueError(f"column {c + 1} ({name}) has fewer than 2 numeric values below row {first + 1}")
        run["channels"][name] = {"unit": unit, "x_ml": [p[0] for p in pts], "x_min": [p[0] for p in pts] if xu == "min" else None, "y": [p[1] for p in pts]}
    if fc is not None:
        for r in data:
            t, x = cell(r, fc).strip(), _num(cell(r, xc), comma_dec)
            if t and x is not None: run["fractions"].append({"name": t, "ml": x, "min": x if xu == "min" else None})
    return run
