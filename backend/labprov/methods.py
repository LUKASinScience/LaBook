"""Methods paragraph from a labprov record. Only values present in the record are written; nothing invented."""
from .core import upstream

# (label of the step, [(param key, template)]) per RELION job family. Keys are RELION job-option names.
_P = {
    "Import": ("Movies/micrographs were imported", [("angpix", "at a pixel size of {} Å"), ("kV", "acquired at {} kV"),
               ("Cs", "with a spherical aberration of {} mm"), ("Q0", "and an amplitude contrast of {}")]),
    "ImportTomo": ("Tilt series were imported", [("angpix", "at a pixel size of {} Å"), ("kV", "acquired at {} kV"),
                   ("Cs", "with a spherical aberration of {} mm"), ("Q0", "and an amplitude contrast of {}")]),
    "PseudoSubtomo": ("Subtomograms were extracted", [("box_size", "in a box of {} px"),
                      ("crop_size", "cropped to {} px"), ("binfactor", "with binning factor {}")]),
    "MotionCorr": ("Beam-induced motion was corrected", [("do_own_motioncor", None), ("patch_x", "using {} patches in x"),
                   ("patch_y", "and {} in y"), ("dose_per_frame", "with a dose of {} e-/Å2 per frame"),
                   ("bin_factor", "and binning factor {}")]),
    "CtfFind": ("The contrast transfer function was estimated", [("box", "with a box of {} px"),
               ("resmin", "from {} Å"), ("resmax", "to {} Å"), ("dfmin", "searching defocus from {} Å"),
               ("dfmax", "to {} Å")]),
    "AutoPick": ("Particles were picked automatically", [("log_diam_min", "with LoG diameters from {} Å"),
                 ("log_diam_max", "to {} Å"), ("threshold", "(threshold {})")]),
    "Extract": ("Particles were extracted", [("extract_size", "in a box of {} px"),
                ("rescale", "rescaled to {} px")]),
    "Class2D": ("2D classification was performed", [("nr_classes", "into {} classes"), ("nr_iter", "for {} iterations"),
                ("tau_fudge", "with T = {}"), ("particle_diameter", "and a {} Å mask diameter")]),
    "InitialModel": ("An initial 3D model was generated", [("nr_classes", "with {} classes"),
                     ("sym_name", "applying {} symmetry"), ("particle_diameter", "and a {} Å mask diameter")]),
    "Class3D": ("3D classification was performed", [("nr_classes", "into {} classes"), ("nr_iter", "for {} iterations"),
                ("tau_fudge", "with T = {}"), ("sym_name", "applying {} symmetry"),
                ("ini_high", "starting from a reference low-pass filtered to {} Å"),
                ("particle_diameter", "and a {} Å mask diameter")]),
    "Refine3D": ("3D auto-refinement was performed", [("sym_name", "applying {} symmetry"),
                 ("ini_high", "from a reference low-pass filtered to {} Å"),
                 ("particle_diameter", "with a {} Å mask diameter")]),
    "PostProcess": ("The map was post-processed", [("angpix", "at {} Å/px"), ("adhoc_bfac", "with an ad-hoc B-factor of {}"),
                   ("autob_lowres", "(automatic B-factor fit from {} Å)")]),
}
_SKIP = {"-1", "", "None"}  # ponytail: -1/empty/None are RELION "unset" markers; real -1 values get dropped too


def _sentence(a):
    fam = a["type"]
    p = a.get("params", {})
    if fam not in _P:
        return "%s (%s) was run" % (fam, a["id"].replace("job:", ""))
    head, parts = _P[fam]
    bits = []
    for key, tpl in parts:
        v = p.get(key)
        if tpl is None or v is None or str(v) in _SKIP:
            continue
        bits.append(tpl.format(v))
    return " ".join([head] + bits)


def methods(rec, target=None):
    if rec.get("source", "relion") != "relion":  # the sentences and the closing "RELION" line only fit RELION records
        return ""
    sw = {s["id"]: s for s in rec["software"]}
    keep = upstream(rec, target) if target else None
    acts = [a for a in rec["activities"] if (keep is None or a["id"] in keep) and a.get("status") in ("succeeded", "")]
    order = {f: i for i, f in enumerate(_P)}
    # ponytail: keep job-number order within the chain; steps are not grouped or deduplicated
    sents = [_sentence(a) + "." for a in acts if a["type"] in _P]
    vers = sorted({str(sw[a["software"]]["version"]) for a in acts if sw.get(a["software"], {}).get("version")})
    tail = "Processing was done in RELION%s." % (" " + "/".join(vers) if vers else " (version not recorded)")
    return " ".join(sents + [tail])
