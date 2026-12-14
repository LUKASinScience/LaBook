"""Protein-purification calculators (port of the JS dashboard logic).

Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.

Pure functions, stdlib only, JSON-serializable results. Static tables live in
protchem_data/*.json (exported from the JS data modules, constants unchanged).
"""
import json
import math
import re
from pathlib import Path

_DATA = Path(__file__).with_name("protchem_data")


def _load(name):
    return json.loads((_DATA / name).read_text(encoding="utf-8"))


_AA = _load("amino_acids.json")
_TAGS = _load("tags.json")
_PROT = _load("proteases.json")
_COLS = _load("columns.json")
_RECIPES = _load("buffer_recipes.json")["recipes"]

WATER_MASS = _AA["WATER_MASS"]
WEIGHTS, PKA, HYDROPATHY, EXT = _AA["weights"], _AA["pka"], _AA["hydropathy"], _AA["extinction280"]
TERMINAL_WINDOW = _TAGS["terminalWindow"]
TAGS = [dict(t, _rx=re.compile(t["pattern"])) for t in _TAGS["tags"]]
PROTEASES = [dict(p, _rx=re.compile(p["pattern"])) for p in _PROT["proteases"]]
COLUMNS = _COLS["columns"]
GRAVY_HIC_THRESHOLD = -0.4


def _public(d):
    return {k: v for k, v in d.items() if k != "_rx"}


def clean_sequence(seq):
    """Strip FASTA header lines, whitespace, digits; uppercase; validate the 20 standard residues."""
    if not seq:
        raise ValueError("empty sequence")
    lines = [ln for ln in str(seq).splitlines() if not ln.startswith(">")]
    s = re.sub(r"[^A-Za-z]", "", "".join(lines)).upper()
    if not s:
        raise ValueError("empty sequence")
    bad = sorted(set(s) - set(WEIGHTS))
    if bad:
        raise ValueError("invalid residues: " + ", ".join(bad))
    return s


def composition(seq):
    c = {aa: 0 for aa in WEIGHTS}
    for ch in seq:
        c[ch] += 1
    return c


def molecular_weight(seq):
    seq = clean_sequence(seq)
    return sum(WEIGHTS[a] for a in seq) - (len(seq) - 1) * WATER_MASS


def net_charge(seq, ph):
    """Bjellqvist-scale net charge at pH (Henderson-Hasselbalch per group)."""
    seq = clean_sequence(seq)
    comp = composition(seq)
    pos, neg = PKA["positive"], PKA["negative"]
    n_pka = PKA["nTermOverride"].get(seq[0], pos["Nterm"])
    c_pka = PKA["cTermOverride"].get(seq[-1], neg["Cterm"])
    plus = 1 / (1 + 10 ** (ph - n_pka))
    for a in ("K", "R", "H"):
        plus += comp[a] / (1 + 10 ** (ph - pos[a]))
    minus = 1 / (1 + 10 ** (c_pka - ph))
    for a in ("D", "E", "C", "Y"):
        minus += comp[a] / (1 + 10 ** (neg[a] - ph))
    return plus - minus


def isoelectric_point(seq):
    """Bisection on the charge curve, same stopping rule as the JS (0.001 pH)."""
    seq = clean_sequence(seq)
    low, high, mid = 0.0, 14.0, 7.0
    for _ in range(200):
        mid = (low + high) / 2
        q = net_charge(seq, mid)
        if abs(q) < 0.0001 or high - low < 0.001:
            break
        if q > 0:
            low = mid
        else:
            high = mid
    return mid


def extinction_coefficient_280(seq):
    """Pace/Gill-von Hippel: reduced and fully-oxidized (cystine) bounds, M-1 cm-1."""
    comp = composition(clean_sequence(seq))
    base = comp["W"] * EXT["Trp"] + comp["Y"] * EXT["Tyr"]
    n_cystine = comp["C"] // 2
    return {"reduced": base, "oxidized": base + n_cystine * EXT["Cystine"],
            "nTrp": comp["W"], "nTyr": comp["Y"], "nCys": comp["C"], "nCystineMax": n_cystine}


def concentration_from_a280(a280, epsilon, mw_da, path_cm=1.0):
    """Beer-Lambert: returns molar (mol/L) and mass_per_ml (mg/mL)."""
    if not epsilon or epsilon <= 0:
        return {"molar": 0.0, "mass_per_ml": 0.0}
    molar = a280 / (epsilon * path_cm)
    return {"molar": molar, "mass_per_ml": molar * mw_da}


def gravy(seq):
    seq = clean_sequence(seq)
    return sum(HYDROPATHY[a] for a in seq) / len(seq)


def detect_tags(seq):
    """Affinity-tag matches: [{tag, terminus, index, match}].

    KNOWN-BUG FIX (the JS used to skip the terminus check for scope "whole"
    tags, so e.g. a SUMO fingerprint at the C-terminus or mid-sequence produced
    a bogus SUMO cleavage step): the position of a whole-sequence match is
    classified N (<40 % of length), C (>60 %) or internal, and a tag whose
    terminus is "N" or "C" only counts when it sits there. "either" tags
    (GST, MBP, Fc) match anywhere and report their real position.
    """
    seq = clean_sequence(seq)
    out = []
    n_win = seq[:TERMINAL_WINDOW]
    c_start = max(0, len(seq) - TERMINAL_WINDOW)
    c_win = seq[c_start:]
    for t in TAGS:
        if t["scope"] == "terminal":
            m = t["_rx"].search(n_win)
            if m and t["terminus"] in ("N", "either"):
                out.append({"tag": _public(t), "terminus": "N", "index": m.start(), "match": m.group(0)})
                continue
            m = t["_rx"].search(c_win)
            if m and t["terminus"] in ("C", "either"):
                out.append({"tag": _public(t), "terminus": "C", "index": c_start + m.start(), "match": m.group(0)})
        else:
            m = t["_rx"].search(seq)
            if not m:
                continue
            rel = m.start() / len(seq)
            term = "N" if rel < 0.4 else "C" if rel > 0.6 else "internal"
            if t["terminus"] != "either" and term != t["terminus"]:
                continue
            out.append({"tag": _public(t), "terminus": term, "index": m.start(), "match": m.group(0)})
    return out


def detect_cleavage_sites(seq):
    seq = clean_sequence(seq)
    out = []
    for p in PROTEASES:
        m = p["_rx"].search(seq)
        if m:
            out.append({"protease": _public(p), "index": m.start(), "match": m.group(0), "cutIndex": m.end()})
    return out


def _column_names(ids):
    if not ids:
        return None
    by_id = {c["id"]: c["name"] for c in COLUMNS}
    return [by_id[i] for i in ids if i in by_id]


def build_strategy(seq):
    seq = clean_sequence(seq)
    tags, cleav = detect_tags(seq), detect_cleavage_sites(seq)
    pi, gv = isoelectric_point(seq), gravy(seq)
    capture = _capture(tags)
    cleavage = _cleavage(tags, cleav)
    return {"pI": pi, "gravy": gv, "tagMatches": tags, "cleavageMatches": cleav,
            "steps": [capture, cleavage, _removal(tags, cleavage), _polishing(pi, gv)]}


def _capture(tags):
    if not tags:
        return {"stage": "Capture", "title": "No affinity tag detected", "status": "warning",
                "description": "No known tag signature was found. Classic capture step without an affinity tag: ammonium sulfate precipitation or direct ion-exchange chromatography as the first step, based on the pI and charge of the target protein (see the polishing step). If a tag is expected, check the sequence and terminus."}
    best = tags[0]
    t = best["tag"]
    cols = _column_names(t.get("columnRef"))
    detail = " ".join(x for x in (
        ("Other possible tags detected: " + ", ".join(m["tag"]["name"] for m in tags[1:]) + ".") if len(tags) > 1 else None,
        ("Suitable prepacked columns: " + ", ".join(cols) + " (see the Columns tab).") if cols else None,
        "Ready-made buffer recipes for this tag are in the Buffer Recipes tab." if t.get("recipeRef") else None,
    ) if x)
    return {"stage": "Capture", "title": f"{t['name']} detected ({best['terminus']}-terminal)", "status": "ok",
            "description": f"Affinity purification via {t['method']}. Resin: {t['resin']}. Elution: {t['elution']}.",
            "detail": detail, "tagMatch": best}


def _cleavage(tags, cleav):
    # follows the (terminus-checked) tag list, so SUMO only appears for a real N-terminal SUMO
    if any(m["tag"]["id"] == "sumo" for m in tags):
        return {"stage": "Cleavage", "title": "SUMO protease (Ulp1/SENP)", "status": "ok",
                "description": _PROT["sumoNote"]}
    if not cleav:
        has = bool(tags)
        return {"stage": "Cleavage", "title": "No protease site detected", "status": "warning" if has else "neutral",
                "description": ("No known protease motif (TEV, thrombin, Factor Xa, PreScission, enterokinase) was found between the tag and the target sequence. The tag is therefore likely permanent, or the linker uses an unrecognized/custom sequence - check the vector map."
                                if has else "No tag present, so no cleavage step is needed.")}
    b = cleav[0]
    p = b["protease"]
    return {"stage": "Cleavage", "title": p["name"], "status": "ok",
            "description": f"Recognition sequence {p['recognition']} found. {p['notes']}", "cleavageMatch": b}


def _removal(tags, cleavage):
    if cleavage["status"] != "ok":
        return {"stage": "Tag removal", "title": "Not applicable", "status": "neutral",
                "description": ("Without a detected cleavage site the tag cannot be removed enzymatically; the target protein is carried forward as the tagged construct."
                                if tags else "No tag present.")}
    resin = tags[0]["tag"]["resin"] if tags else "the affinity resin"  # JS would crash here; protease site without tag
    return {"stage": "Tag removal", "title": "Reverse (subtractive) affinity chromatography", "status": "ok",
            "description": f"After cleavage, the sample is run over {resin} again: the cleaved tag (and, if used, a His-tagged protease) binds, while the native target protein stays in the flow-through. Alternative: size-exclusion chromatography if the mass difference to the tag is large enough."}


def _polishing(pi, gv):
    exch = "anion exchanger (Q)" if pi < 7 else "cation exchanger (S)"
    ph = f"{pi + 1:.1f}" if pi < 7 else f"{pi - 1:.1f}"
    if gv > GRAVY_HIC_THRESHOLD:
        return {"stage": "Polishing", "title": "Hydrophobic Interaction Chromatography (HIC)", "status": "ok",
                "description": f"GRAVY score {gv:.2f} suggests a relatively hydrophobic surface. Load at high salt concentration (e.g. 1-1.5 M ammonium sulfate), elute over a falling salt gradient (a shallow gradient over 15-20 CV resolves best; a fast step drop is faster but coarser). Calculated pI: {pi:.2f} - a {exch} at pH {ph} is a possible alternative or complementary step. Column and buffer starting points: Columns and Buffer Recipes tabs (HIC / IEX presets)."}
    return {"stage": "Polishing", "title": f"Ion-exchange chromatography - {exch}", "status": "ok",
            "description": f"Calculated pI: {pi:.2f}. GRAVY score {gv:.2f} (relatively hydrophilic) favors IEX over HIC. Working pH approx. {ph} (pI ± 1). For a first pass, elute with a linear 0-1 M NaCl gradient over 15-20 CV to see how many species resolve; once the target peak is located, a shallower gradient or step elution around that salt concentration gives faster, more concentrated pools. Optionally finish with SEC for buffer exchange and removal of aggregates. Column and buffer starting points: Columns and Buffer Recipes tabs (IEX preset)."}


def analyze_sequence(seq):
    seq = clean_sequence(seq)
    ext = extinction_coefficient_280(seq)
    strat = build_strategy(seq)
    tag = strat["tagMatches"][0]["tag"] if strat["tagMatches"] else None
    col_ids = (tag or {}).get("columnRef") or []
    rec_ids = (tag or {}).get("recipeRef") or []
    return {
        "length": len(seq),
        "mw_da": molecular_weight(seq),
        "pi": strat["pI"],
        "eps280_reduced": ext["reduced"],
        "eps280_oxidized": ext["oxidized"],
        "gravy": strat["gravy"],
        "tags": strat["tagMatches"],
        "strategy": strat,
        "suggested_columns": [c for c in COLUMNS if c["id"] in col_ids],
        "buffers": [r for r in _RECIPES if r["id"] in rec_ids],
    }


# --- buffer recipes: scaling ---------------------------------------------------
def _rows(recipe, variant, imidazole_mm):
    """(component, final concentration in M) for one recipe variant."""
    rows = [(c, c["targetConc"]) for c in recipe["baseComponents"]]
    if variant.get("isElution"):  # GST: elution replaces the PBS base with Tris + glutathione
        rows = [(c, c["targetConc"]) for c in recipe["elutionComponents"]]
    if "imidazoleOptions" in variant:
        rows.append((recipe["imidazoleComponent"], imidazole_mm / 1000))
    if variant.get("extraEdta"):
        rows.append((recipe["edtaComponent"], variant["extraEdta"]))
    for key, comp in (("nacl", "naclComponent"), ("ammoniumSulfate", "ammoniumSulfateComponent"), ("biotin", "biotinComponent")):
        if variant.get(key):
            rows.append((recipe[comp], variant[key]))
    return rows


def list_recipes():
    keep = ("id", "name", "note", "imidazoleOptions", "defaultImidazole")
    return [{"id": r["id"], "name": r["name"], "vendor": r["vendor"], "tag": r.get("tag"), "ph": r.get("ph"),
             "columnRef": r["columnRef"], "source": r["source"],
             "variants": [{k: v for k, v in x.items() if k in keep} for x in r["variants"]]} for r in _RECIPES]


def scale_recipe(recipe_id, variant_id, volume_ml, imidazole_mm=None, use_stocks=False):
    """Amounts for volume_ml of one variant. With use_stocks, components that list a commonStock come out as
    stock volume (mL) instead of solid mass (g) and the rest is water. Assumes volumes add (ideal mixing)."""
    recipe = next((r for r in _RECIPES if r["id"] == recipe_id), None)
    if recipe is None:
        raise KeyError("unknown recipe")
    variant = next((v for v in recipe["variants"] if v["id"] == variant_id), None)
    if variant is None:
        raise KeyError("unknown variant")
    if isinstance(volume_ml, bool) or not isinstance(volume_ml, (int, float)) or not 0 < volume_ml <= 100000:
        raise ValueError("volume_ml must be between 0 and 100000")
    opts = variant.get("imidazoleOptions")
    if opts:
        imidazole_mm = variant["defaultImidazole"] if imidazole_mm is None else imidazole_mm
        if imidazole_mm not in opts:
            raise ValueError("imidazole_mm must be one of %s" % opts)
    out, stock_total = [], 0.0
    for c, conc in _rows(recipe, variant, imidazole_mm):
        mmol = conc * volume_ml  # M * mL = mmol
        row = {"name": c["name"], "conc_mM": round(conc * 1000, 4), "mw": c["mw"]}
        if use_stocks and c.get("commonStock"):
            row.update(stock_M=c["commonStock"], stock_ml=round(mmol / c["commonStock"], 4))
            stock_total += mmol / c["commonStock"]
        else:
            row["mass_g"] = round(mmol * c["mw"] / 1000, 4)
        out.append(row)
    if stock_total > volume_ml:
        raise ValueError("stock solutions alone exceed the target volume")
    return {"recipe": recipe["name"], "variant": variant["name"], "volume_ml": volume_ml, "ph": recipe.get("ph"),
            "imidazole_mM": imidazole_mm, "components": out,
            "water_ml": round(volume_ml - stock_total, 4) if use_stocks else None,
            "titration": recipe.get("titration"), "note": variant.get("note"), "source": recipe["source"]}
