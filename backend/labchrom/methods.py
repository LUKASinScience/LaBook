# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Method-aware interpretation (SEC, affinity, IEX, HIC, desalting) on top of the peak list. Stdlib only."""
import math

from .analysis import _cross, _interp, _median, find_channel


def mass_mg(area_mau_ml, mw_da, eps280, path_cm):
    """Protein mass in mg from a UV peak area in mAU*ml: A*ml * MW / (eps * path)."""
    return area_mau_ml / 1000.0 * mw_da / (eps280 * path_cm)


def _series(ch):
    x, y = [], []
    for a, b in sorted(zip(ch["x_ml"], ch["y"]), key=lambda p: p[0]):
        if not x or a > x[-1]:
            x.append(a)
            y.append(b)
    return x, y


def _aux(run):
    """(B trace, conductivity trace) as (x, y) pairs or None."""
    b = c = None
    for key in ("conc b", "%b", "conc"):
        try:
            b = _series(find_channel(run, key)[1])
            break
        except ValueError:
            pass
    names = [n for n in run["channels"] if "cond" in n.lower() and "conc" not in n.lower()]
    names.sort(key=lambda n: "%" in run["channels"][n].get("unit", ""))
    if names:
        c = _series(run["channels"][names[0]])
    return (b if b and len(b[0]) > 3 else None), (c if c and len(c[0]) > 3 else None)


def _first(x, v, level):
    for i, t in enumerate(v):
        if t >= level:
            if i == 0 or v[i] == v[i - 1]:
                return x[i]
            return x[i - 1] + (x[i] - x[i - 1]) * (level - v[i - 1]) / (v[i] - v[i - 1])
    return None


def _segments(bx, by, method, cv):
    b0 = min(by)
    v = [t - b0 for t in by]
    bmax = max(v)
    if bmax <= 0:
        return None
    t5, t10, t20, t90 = (_first(bx, v, f * bmax) for f in (0.05, 0.10, 0.20, 0.90))
    span = bx[-1] - bx[0]
    step = (t90 - t10) <= (0.5 * cv if cv else 0.05 * span)  # shortcut: multi-step elutions count as one rise
    t_el = t20 if step else t5
    return {"mode": "step" if step else "gradient", "t_rise": t5, "t_el": t_el, "t10": t10, "t90": t90,
            "slope": 0.8 * bmax / (t90 - t10) if t90 > t10 else None, "bmax": bmax + b0}


def _find_sat(y):
    top, run, best = max(y), 0, 0
    for t in y:
        run = run + 1 if t >= top - 1e-9 * abs(top) else 0
        best = max(best, run)
    return top > 0 and best >= 5


def _share(peaks, pred):
    tot = sum(p["area"] for p in peaks)
    return 100.0 * sum(p["area"] for p in peaks if pred(p)) / tot if tot > 0 else 0.0


def _coelution(res, peaks_in, F, what):
    idx = {p["idx"] for p in peaks_in}
    for q in res["pairs"]:
        if q["a"] in idx and q["b"] in idx and q["resolution"] is not None and q["resolution"] < 1.2:
            a, b = res["peaks"][q["a"]], res["peaks"][q["b"]]
            F.append("%s at %.1f ml and %.1f ml are poorly resolved (Rs %.2f): possible co-elution, "
                     "flatten the gradient or lower the load" % (what, a["apex_ml"], b["apex_ml"], q["resolution"]))


def build_report(run, res, y_raw, target, path_cm, cal):
    method = res["method"]
    peaks = res["peaks"]
    rep = {"method": method, "warnings": [], "findings": []}
    W, F = rep["warnings"], rep["findings"]
    bt, ct = _aux(run)
    if ct:
        for p in peaks:
            p["cond_ms_cm"] = _interp(ct[0], ct[1], p["apex_ml"])
    if method == "sec":
        _sec(res, target, cal, rep)
    elif method == "desalt":
        _desalt(res, ct, rep)
    else:
        _chrom(run, res, bt, ct, y_raw, target, path_cm, rep)
    return rep


def _sec(res, target, cal, rep):
    W, F, peaks = rep["warnings"], rep["findings"], res["peaks"]
    vo, vt = res["vo_ml"], res["vt_ml"]
    calibrated = bool(cal and cal.get("slope"))
    for p in peaks:
        if calibrated and p["kav"] is not None:
            k = min(1.0, max(0.0, p["kav"]))
            p["apparent_mw_da"] = 10 ** ((k - cal["intercept"]) / cal["slope"])
            p["mw_flag"] = "above_exclusion_limit" if p["kav"] < 0 else "below_total_volume" if p["kav"] > 1 else None
    if not calibrated:
        W.append("no SEC calibration given: apparent molecular weight not calculated")
    cand = [p for p in peaks if "void_peak" not in p["flags"] and "included_volume" not in p["flags"]]
    rep.update({"calibrated": calibrated, "monomer_idx": None, "monomer_apex_ml": None, "monomer_pct": None,
                "aggregate_pct": None, "fragment_pct": None, "apparent_mw_monomer_da": None,
                "expected_ve_ml": None, "ve_deviation_pct": None, "monomer_resolution": []})
    if not cand:
        W.append("no monomer candidate found")
        return
    mw_t = (target or {}).get("mw_da")
    withmw = [p for p in cand if p["apparent_mw_da"]]
    if mw_t and withmw:
        m = min(withmw, key=lambda p: abs(math.log10(p["apparent_mw_da"] / mw_t)))
    else:
        m = max(cand, key=lambda p: p["area"])
    prot = [p for p in peaks if "included_volume" not in p["flags"]]
    tot = sum(p["area"] for p in prot)
    pct = lambda ps: 100.0 * sum(p["area"] for p in ps) / tot if tot > 0 else 0.0
    agg = [p for p in prot if p is not m and ("void_peak" in p["flags"] or p["apex_ml"] < m["apex_ml"])]
    frag = [p for p in prot if p is not m and "void_peak" not in p["flags"] and p["apex_ml"] > m["apex_ml"]]
    rep.update({"monomer_idx": m["idx"], "monomer_apex_ml": m["apex_ml"], "monomer_pct": pct([m]),
                "aggregate_pct": pct(agg), "fragment_pct": pct(frag), "apparent_mw_monomer_da": m["apparent_mw_da"]})
    if mw_t and calibrated and vo is not None and vt is not None:
        kav = cal["slope"] * math.log10(mw_t) + cal["intercept"]
        rep["expected_ve_ml"] = vo + kav * (vt - vo)
        rep["ve_deviation_pct"] = 100.0 * (m["apex_ml"] - rep["expected_ve_ml"]) / rep["expected_ve_ml"]
    rep["monomer_resolution"] = [{"neighbour_idx": q["b"] if q["a"] == m["idx"] else q["a"], "resolution": q["resolution"]}
                                 for q in res["pairs"] if m["idx"] in (q["a"], q["b"])]
    if mw_t and m["apparent_mw_da"]:
        r = m["apparent_mw_da"] / mw_t
        if r > 1.4:
            F.append("main peak elutes earlier than expected for a monomer (apparent %.0f kDa vs %.0f kDa): "
                     "possible dimer/oligomer or non-globular shape" % (m["apparent_mw_da"] / 1000, mw_t / 1000))
        elif r < 0.7:
            F.append("main peak elutes later than expected for a monomer (apparent %.0f kDa vs %.0f kDa): "
                     "possible matrix interaction, compact fold or degradation" % (m["apparent_mw_da"] / 1000, mw_t / 1000))
        else:
            F.append("main peak elutes where expected for a monomer")
    if m["mw_flag"]:
        W.append("main peak lies outside the calibrated range (%s): apparent MW is only a limit" % m["mw_flag"])
    if rep["aggregate_pct"] > 10:
        F.append("aggregate above 10%% (%.1f%%): consider filtering or re-purifying; sample is not monodisperse" % rep["aggregate_pct"])
    if rep["fragment_pct"] > 10:
        F.append("fragment/later peaks above 10%% (%.1f%%): possible degradation or truncation" % rep["fragment_pct"])
    if "shoulder" in m["flags"]:
        F.append("shoulder on the main peak: possible dimer or fragment that is not resolved")
    rs = [q["resolution"] for q in rep["monomer_resolution"] if q["resolution"] is not None]
    if rs and min(rs) < 1.2:
        F.append("monomer is poorly resolved from a neighbouring peak (Rs %.2f): aggregate and fragment shares are uncertain" % min(rs))
    if m["tailing_usp"] and m["tailing_usp"] > 1.5:
        F.append("monomer peak tails (USP %.2f): check column packing or sample-matrix interactions" % m["tailing_usp"])


def _desalt(res, ct, rep):
    W, F, peaks = rep["warnings"], rep["findings"], res["peaks"]
    rep.update({"protein_idx": None, "salt_apex_ml": None, "separation_ml": None, "salt_resolution": None,
                "cond_in_protein_peak_ms_cm": None, "carryover_salt_pct": None, "overlap": None})
    if not ct:
        W.append("no conductivity channel: salt peak cannot be assessed")
        return
    x, c = ct
    base = _median(c[:max(3, len(c) // 20)])
    e = [v - base for v in c]
    im = max(range(len(e)), key=lambda i: e[i])
    if e[im] <= 0:
        W.append("no salt peak found in the conductivity trace")
        return
    l50, r50 = _cross(x, e, im, 0, len(x) - 1, 0.5 * e[im])
    l5, _ = _cross(x, e, im, 0, len(x) - 1, 0.05 * e[im])
    before = [p for p in peaks if p["apex_ml"] < x[im]]
    rep["salt_apex_ml"] = x[im]
    if not before:
        W.append("no protein peak before the salt peak")
        return
    p = max(before, key=lambda q: q["area"])
    inside = [v for xv, v in zip(x, e) if p["start_ml"] <= xv <= p["end_ml"]]
    car = 100.0 * max(inside) / e[im] if inside else 0.0
    wsum = p["width_half_ml"] + (r50 - l50)
    rep.update({"protein_idx": p["idx"], "separation_ml": x[im] - p["apex_ml"],
                "salt_resolution": 1.18 * (x[im] - p["apex_ml"]) / wsum if wsum > 0 else None,
                "cond_in_protein_peak_ms_cm": base + max(inside) if inside else None,
                "carryover_salt_pct": car, "overlap": p["end_ml"] > l5})
    if rep["overlap"]:
        F.append("protein peak overlaps the start of the salt peak: salt carry-over is likely, reduce the sample volume "
                 "or use a longer column or lower flow")
    if car > 10:
        F.append("conductivity inside the protein peak is %.0f%% of the salt peak: the sample is not fully desalted" % car)
    if not F:
        F.append("protein and salt peaks are cleanly separated (%.1f ml apart)" % rep["separation_ml"])


def _iex_prediction(target, rep):
    """Predict binding from the target's theoretical pI and net charge at the buffer pH (target keys: pi, charge, buffer_ph, iex)."""
    tg = target or {}
    pi, ph, ch, kind = tg.get("pi"), tg.get("buffer_ph"), tg.get("charge"), tg.get("iex")
    rep.update({"target_pi": pi, "buffer_ph": ph, "net_charge_at_ph": ch, "predicted_binding": None, "recommended_ph": None})
    if pi is None or kind not in ("anion", "cation"):
        rep["warnings"].append("no target sequence or exchanger type: binding cannot be predicted from pI and charge")
        return
    rec = pi + 1 if kind == "anion" else pi - 1
    rep["recommended_ph"] = round(rec, 1)
    F = rep["findings"]
    word = "above" if kind == "anion" else "below"
    F.append("theoretical pI %.2f: for %s exchange work at about pH %.1f (1 pH unit %s the pI)" % (pi, kind, rec, word))
    if ph is None or ch is None:
        rep["warnings"].append("buffer pH not given: net charge at the working pH not predicted")
        return
    binds = ch < 0 if kind == "anion" else ch > 0
    rep["predicted_binding"] = "binds" if binds else "does not bind"
    F.append("net charge at pH %.1f is %+.1f: predicted %s on this %s exchanger" % (ph, ch, rep["predicted_binding"], kind))
    if abs(ph - pi) < 0.5:
        F.append("buffer pH is within 0.5 of the pI: binding will be weak, move the pH away from the pI")


def _iex_crosscheck(rep):
    """Compare the pI/charge prediction with where the UV area actually eluted."""
    ft, pb, F = rep.get("flowthrough_area_pct"), rep.get("predicted_binding"), rep["findings"]
    if pb == "binds" and ft is not None and ft > 50:
        F.append("prediction says the target should bind, but %.0f%% of the UV area is in the flow-through: check sample conductivity and pH, or whether the main peak is the target" % ft)
    if pb == "does not bind" and ft is not None and ft < 20:
        F.append("prediction says the target should not bind, yet most UV area elutes later: check the sample buffer pH and the sequence")


def _chrom(run, res, bt, ct, y_raw, target, path_cm, rep):
    """Affinity, IEX and HIC: segment by the %B trace, then report per segment."""
    method = rep["method"]
    W, F, peaks = rep["warnings"], rep["findings"], res["peaks"]
    cv = res.get("column_cv_ml")
    main_seg = "elution" if method == "affinity" else "gradient"
    rep.update({"segments": None, "elution_mode": None, "gradient": None, "peaks": [], "flowthrough_area_pct": None,
                "n_elution_peaks": None, "main_peak": None, "yield_mg": None, "uv_saturated": _find_sat(y_raw)})
    if method == "iex":
        _iex_prediction(target, rep)
    if rep["uv_saturated"]:
        W.append("UV signal is saturated (flat top at the channel maximum): peak areas and yield are underestimated")
    if not bt:
        W.append("no %B/Conc channel found: run cannot be split into segments")
        return
    sg = _segments(bt[0], bt[1], method, cv)
    if not sg:
        W.append("%B trace is flat: run cannot be split into segments")
        return
    rep["elution_mode"] = sg["mode"]
    rep["segments"] = {"flowthrough": [bt[0][0], sg["t_rise"]], "wash": [sg["t_rise"], sg["t_el"]], main_seg: [sg["t_el"], bt[0][-1]]}
    if sg["mode"] == "gradient":
        rep["gradient"] = {"start_ml": sg["t10"], "end_ml": sg["t90"], "slope_b_per_ml": sg["slope"],
                           "slope_b_per_cv": sg["slope"] * cv if sg["slope"] and cv else None}
    for p in peaks:
        a = p["apex_ml"]
        p["segment"] = "flowthrough" if a < sg["t_rise"] else "wash" if a < sg["t_el"] else main_seg
        p["b_pct"] = _interp(bt[0], bt[1], a)
        rep["peaks"].append({"idx": p["idx"], "apex_ml": a, "segment": p["segment"], "b_pct": p["b_pct"],
                             "cond_ms_cm": p["cond_ms_cm"]})
    if ct is None:
        W.append("no conductivity channel: conductivity at apex not reported")
    ft = [p for p in peaks if p["segment"] == "flowthrough"]
    el = [p for p in peaks if p["segment"] == main_seg]
    rep["flowthrough_area_pct"] = _share(peaks, lambda p: p["segment"] == "flowthrough")
    rep["n_elution_peaks"] = len(el)
    main = max(el, key=lambda p: p["area"]) if el else None
    if main:
        rep["main_peak"] = {"idx": main["idx"], "apex_ml": main["apex_ml"], "b_pct": main["b_pct"],
                            "cond_ms_cm": main["cond_ms_cm"], "area": main["area"], "tailing_usp": main["tailing_usp"],
                            "flags": [f for f in main["flags"] if f in ("tailing", "fronting", "poor_symmetry", "shoulder", "symmetric")]}
        if "poor_symmetry" in main["flags"] or "tailing" in main["flags"] or "fronting" in main["flags"]:
            F.append("main peak is not symmetric (USP %.2f): check column packing, overloading or secondary interactions" % (main["tailing_usp"] or 0))
        if "shoulder" in main["flags"]:
            F.append("shoulder on the main peak: possible isoform or co-eluting species")
    else:
        F.append("no peak in the %s segment: target may not have bound or may not have eluted" % main_seg)
    if method == "affinity":
        F.append("%s elution detected from the %%B trace" % sg["mode"])
        if rep["flowthrough_area_pct"] > 20:
            F.append("%.0f%% of the UV area is in the flow-through: binding capacity exceeded or poor binding (rough indicator only)"
                     % rep["flowthrough_area_pct"])
        if len(el) > 1:
            F.append("%d elution peaks: possible heterogeneity or co-elution of contaminants" % len(el))
        if main:
            tg = target or {}
            miss = [n for n, v in (("protein mass (enter a sequence)", tg.get("mw_da")), ("extinction coefficient (enter a sequence)", tg.get("eps280")), ("path length", path_cm)) if not v]
            if miss:
                W.append("yield not calculated: missing " + ", ".join(miss))
            else:
                u = res["unit"].lower().replace(" ", "")
                a_mau = main["area"] * (1000.0 if u == "au" else 1.0)
                if u not in ("au", "mau"):
                    W.append("UV unit %r not recognised: assuming mAU for the yield" % res["unit"])
                rep["yield_mg"] = mass_mg(a_mau, tg["mw_da"], tg["eps280"], path_cm)
                if rep["uv_saturated"]:
                    W.append("yield is unreliable because the UV signal is saturated")
    else:
        if method == "iex":
            _iex_crosscheck(rep)
        for p in ft:
            if p["pct_area"] >= 2:
                F.append("peak at %.1f ml elutes in the flow-through: target did not bind, check %s" % (
                    p["apex_ml"], "pH, conductivity and charge of the sample" if method == "iex"
                    else "salt concentration of the sample and buffer A"))
        if rep["gradient"] and rep["gradient"]["slope_b_per_ml"]:
            F.append("gradient slope %.2f %%B/ml%s" % (rep["gradient"]["slope_b_per_ml"],
                     " (%.1f %%B/CV)" % rep["gradient"]["slope_b_per_cv"] if rep["gradient"]["slope_b_per_cv"] else ""))
        _coelution(res, el, F, "peaks")
        if method == "hic" and ct and el:
            cmax = max(ct[1])
            low = [p for p in el if p["cond_ms_cm"] is not None and p["cond_ms_cm"] < min(ct[1]) + 0.25 * (cmax - min(ct[1]))]
            for p in low:
                F.append("peak at %.1f ml elutes at the low-salt end (%.1f mS/cm): very hydrophobic, consider a weaker resin or a lower start salt"
                         % (p["apex_ml"], p["cond_ms_cm"]))
