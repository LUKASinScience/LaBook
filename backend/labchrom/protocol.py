# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Run fingerprints: store expected peaks with tolerance bands, compare later runs against them."""

DEFAULT_TOL = {
    "retention_pct": 3.0, "height_pct": 25.0, "area_pct": 25.0,
    "plates_min_frac": 0.7, "tailing": [0.8, 1.8],
    "min_pct_area": 1.0,          # smaller peaks are not stored / not reported as extra
    "aggregate_margin_pct": 5.0,  # allowed aggregate area above the reference
    "pressure_factor": 1.3,
    "b_pct_abs": 5.0,             # allowed shift of the elution %B (absolute)
    "cond_pct": 15.0,             # allowed shift of conductivity at apex
    "match_factor": 2.0,          # peaks are matched within this multiple of the retention band
}


def _band(v, pct):
    return [v * (1 - pct / 100.0), v * (1 + pct / 100.0)]


def make_fingerprint(analysis, meta=None, tolerances=None):
    """JSON-serializable fingerprint of a reference run (void peaks are not expected peaks)."""
    t = dict(DEFAULT_TOL)
    t.update(tolerances or {})
    cv = analysis.get("column_cv_ml")
    peaks = []
    for p in analysis["peaks"]:
        if "void_peak" in p["flags"] or p["pct_area"] < t["min_pct_area"]:
            continue
        b = {"ve_ml": _band(p["apex_ml"], t["retention_pct"]),
             "height": _band(p["height"], t["height_pct"]),
             "area_frac": _band(p["pct_area"] / 100.0, t["area_pct"]), "required": True}
        if cv:
            b["ve_cv"] = _band(p["apex_ml"] / cv, t["retention_pct"])
        ref_x = {}
        if analysis.get("method") in ("affinity", "iex", "hic"):
            if p.get("b_pct") is not None:
                b["b_pct"] = [p["b_pct"] - t["b_pct_abs"], p["b_pct"] + t["b_pct_abs"]]
                ref_x["b_pct"] = p["b_pct"]
            if p.get("cond_ms_cm") is not None:
                b["cond"] = _band(p["cond_ms_cm"], t["cond_pct"])
                ref_x["cond_ms_cm"] = p["cond_ms_cm"]
        tl = p["tailing_usp"]
        b["tailing"] = [min(t["tailing"][0], tl * 0.8) if tl else t["tailing"][0],
                        max(t["tailing"][1], tl * 1.25) if tl else t["tailing"][1]]
        peaks.append({"name": "P%d" % (len(peaks) + 1), "band": b,
                      "ref": {"ve_ml": p["apex_ml"], "height": p["height"], "area_frac": p["pct_area"] / 100.0,
                              "tailing": tl, "plates": p["plates"], "width_half_ml": p["width_half_ml"], **ref_x}})
    s = analysis["summary"]
    agg = s.get("aggregate_pct")
    pm = s.get("pressure_max")
    mr = analysis.get("method_report") or {}
    mref = {}
    if analysis.get("method") == "sec" and mr.get("monomer_apex_ml"):
        mref["monomer_ve_ml"] = mr["monomer_apex_ml"]
        if cv:
            mref["monomer_ve_cv"] = _band(mr["monomer_apex_ml"] / cv, t["retention_pct"])
    elif analysis.get("method") in ("affinity", "iex", "hic"):
        mref = {"flowthrough_area_pct": mr.get("flowthrough_area_pct"), "yield_mg": mr.get("yield_mg"),
                "n_elution_peaks": mr.get("n_elution_peaks")}
    return {"schema": 1, "method": analysis.get("method"), "method_ref": mref, "channel": analysis["channel"], "unit": analysis["unit"], "meta": dict(meta or {}),
            "tolerances": t, "column_cv_ml": cv, "peaks": peaks,
            "global": {"aggregate_pct_max": (agg or 0.0) + t["aggregate_margin_pct"],
                       "plates_min_frac": t["plates_min_frac"],
                       "a260_a280_max": 0.8,
                       "pressure": {"max": pm * t["pressure_factor"]} if pm else None}}


def _in(v, band):
    return v is not None and band[0] <= v <= band[1]


def _pct(obs, ref):
    return 100.0 * (obs - ref) / ref if obs is not None and ref else None


def compare(analysis, fp):
    """Compare an analysis to a fingerprint; verdict pass/warn/fail with plain-English alerts."""
    t, g = fp["tolerances"], fp["global"]
    cv = analysis.get("column_cv_ml")
    obs = [p for p in analysis["peaks"] if "void_peak" not in p["flags"]]
    cands = []
    for ei, e in enumerate(fp["peaks"]):
        ref = e["ref"]["ve_ml"]
        win = ref * t["retention_pct"] / 100.0 * t["match_factor"]
        for oi, p in enumerate(obs):
            dx = abs(p["apex_ml"] - ref)
            if dx <= win:
                cands.append((dx, ei, oi))
    match, used = {}, set()
    for dx, ei, oi in sorted(cands):
        if ei not in match and oi not in used:
            match[ei] = oi
            used.add(oi)
    state = {"v": "pass"}
    alerts, per, missing = [], [], []

    def worse(v):
        if v == "fail" or state["v"] == "pass":
            state["v"] = v

    for ei, e in enumerate(fp["peaks"]):
        b, ref = e["band"], e["ref"]
        if ei not in match:
            missing.append({"name": e["name"], "ve_ml": ref["ve_ml"], "required": b.get("required", True)})
            if b.get("required", True):
                alerts.append("%s missing at ~%.1f ml (required peak not found)" % (e["name"], ref["ve_ml"]))
                worse("fail")
            else:
                alerts.append("%s missing at ~%.1f ml (optional)" % (e["name"], ref["ve_ml"]))
                worse("warn")
            continue
        p = obs[match[ei]]
        o = {"ve_ml": p["apex_ml"], "height": p["height"], "area_frac": p["pct_area"] / 100.0,
             "tailing": p["tailing_usp"], "plates": p["plates"], "width_half_ml": p["width_half_ml"]}
        dev = {"retention_pct": _pct(o["ve_ml"], ref["ve_ml"]), "height_pct": _pct(o["height"], ref["height"]),
               "area_pct": _pct(o["area_frac"], ref["area_frac"])}
        msgs = []
        if cv and "ve_cv" in b:
            ok = _in(o["ve_ml"] / cv, b["ve_cv"])
        else:
            ok = _in(o["ve_ml"], b["ve_ml"])
        if not ok:
            msgs.append("retention shifted %+.1f%% (check buffer, flow, column)" % dev["retention_pct"])
        if not _in(o["height"], b["height"]):
            msgs.append("height %+.0f%% vs reference (check load, detector)" % dev["height_pct"])
        if not _in(o["area_frac"], b["area_frac"]):
            msgs.append("area fraction %+.0f%% vs reference (check composition/purity)" % dev["area_pct"])
        if o["tailing"] is not None and not _in(o["tailing"], b["tailing"]):
            msgs.append("tailing %.2f outside %.2f-%.2f (check column packing, frit)" % (o["tailing"], b["tailing"][0], b["tailing"][1]))
        broad = ref.get("width_half_ml") and o["width_half_ml"] > ref["width_half_ml"] * 1.3
        low_plates = ref.get("plates") and o["plates"] is not None and o["plates"] < ref["plates"] * g["plates_min_frac"]
        if broad or low_plates:
            msgs.append("peak broader than reference (plates %s)" % ("%.0f" % o["plates"] if o["plates"] else "n/a"))
        if "b_pct" in b and p.get("b_pct") is not None and not _in(p["b_pct"], b["b_pct"]):
            msgs.append("target now elutes at %.0f %%B (reference %.0f %%B)" % (p["b_pct"], sum(b["b_pct"]) / 2))
        if "cond" in b and p.get("cond_ms_cm") is not None and not _in(p["cond_ms_cm"], b["cond"]):
            msgs.append("conductivity at apex %.1f mS/cm (reference %.1f mS/cm)" % (p["cond_ms_cm"], sum(b["cond"]) / 2))
        if msgs:
            worse("warn")
            alerts.extend("%s: %s" % (e["name"], m) for m in msgs)
        per.append({"name": e["name"], "observed": o, "band": b, "deviation": dev,
                    "status": "warn" if msgs else "ok", "messages": msgs})
    extra = [{"idx": p["idx"], "apex_ml": p["apex_ml"], "pct_area": p["pct_area"]}
             for i, p in enumerate(obs) if i not in used and p["pct_area"] >= t["min_pct_area"]]
    for x in extra:
        alerts.append("extra peak at %.1f ml (%.1f%% area)" % (x["apex_ml"], x["pct_area"]))
        worse("warn")
    sm = analysis["summary"]
    agg = sm.get("aggregate_pct")
    if agg is not None and agg > g["aggregate_pct_max"]:
        alerts.append("new void peak (aggregation): %.1f%% area" % agg)
        worse("fail")
    ratio = sm.get("a260_a280")
    if ratio is not None and ratio > g["a260_a280_max"]:
        alerts.append("A260/A280 = %.2f, nucleic acid contamination suspected" % ratio)
        worse("warn")
    mr, mf = analysis.get("method_report") or {}, fp.get("method_ref") or {}
    ft_o, ft_r = mr.get("flowthrough_area_pct"), mf.get("flowthrough_area_pct")
    if ft_o is not None and ft_r is not None and (ft_o > ft_r + 10 or (ft_o > 2 * ft_r and ft_o - ft_r > 5)):
        alerts.append("flow-through share rose from %.0f%% to %.0f%%: binding capacity or loading problem" % (ft_r, ft_o))
        worse("warn")
    y_o, y_r = mr.get("yield_mg"), mf.get("yield_mg")
    if y_o is not None and y_r and y_o < 0.7 * y_r:
        alerts.append("yield dropped by %.0f%% (%.2f mg vs %.2f mg reference)" % (100 * (1 - y_o / y_r), y_o, y_r))
        worse("warn")
    mv, mo = mf.get("monomer_ve_cv"), mr.get("monomer_apex_ml")
    if mv and mo and cv and not _in(mo / cv, mv):
        alerts.append("monomer elutes at %.2f CV (reference %.2f-%.2f CV): check column, buffer or sample" % (mo / cv, mv[0], mv[1]))
        worse("warn")
    pm, pg = sm.get("pressure_max"), g.get("pressure")
    if pm is not None and pg and pm > pg["max"]:
        alerts.append("pressure %.2f above limit %.2f (check column/frit)" % (pm, pg["max"]))
        worse("warn")
    return {"verdict": state["v"], "per_peak": per, "missing": missing, "extra": extra, "alerts": alerts}
