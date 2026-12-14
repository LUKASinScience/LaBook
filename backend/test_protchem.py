"""protchem: golden values vs. the JS originals, tag-position fix, input validation.

Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""
import protchem as pc

# Golden values computed with the JS originals under node (ubiquitin, GFP, lysozyme).
GOLDEN = {
    "ubq": dict(seq="MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG",
        mw=8564.740199999997, pi=6.5616455078125, q7=-0.39803655525759574,
        red=1490, ox=1490, gravy=-0.48947368421052634),
    "gfp": dict(seq="MSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLVTTFSYGVQCFSRYPDHMKQHDFFKSAMPEGYVQERTIFFKDDGNYKTRAEVKFEGDTLVNRIELKGIDFKEDGNILGHKLEYNYNSHNVYIMADKQKNGIKVNFKIRHNIEDGSVQLADHYQQNTPIGDGPVLLPDNHYLSTQSALSKDPNEKRDHMVLLEFVTAAGITHGMDELYK",
        mw=26886.008820000017, pi=5.67083740234375, q7=-7.613593351991277,
        red=21890, ox=22015, gravy=-0.5210084033613448),
    "hewl": dict(seq="KVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL",
        mw=14313.011679999981, pi=9.32379150390625, q7=7.772433124286126,
        red=37470, ox=37970, gravy=-0.47209302325581387),
}

FILLER = "GSAGTLLVAEQ" * 60  # ~660 aa, no tag signature
SUMO = "SDSEVNQEAKPEVKPEVKP"


def approx(a, b, tol=1e-9):
    assert abs(a - b) <= tol * max(1, abs(b)), (a, b)


def test_golden_values():
    for name, g in GOLDEN.items():
        approx(pc.molecular_weight(g["seq"]), g["mw"])
        approx(pc.isoelectric_point(g["seq"]), g["pi"])
        approx(pc.net_charge(g["seq"], 7), g["q7"])
        approx(pc.gravy(g["seq"]), g["gravy"])
        e = pc.extinction_coefficient_280(g["seq"])
        assert (e["reduced"], e["oxidized"]) == (g["red"], g["ox"]), name


def test_clean_sequence():
    assert pc.clean_sequence(">sp|X\n  mqif 10\nVKT\r\n") == "MQIFVKT"
    for bad in ("", ">only header", "123 ", "MQIXB"):
        try:
            pc.clean_sequence(bad)
        except ValueError:
            continue
        raise AssertionError(bad)


def test_concentration():
    c = pc.concentration_from_a280(1.0, 10000, 20000)
    approx(c["molar"], 1e-4)
    approx(c["mass_per_ml"], 2.0)
    assert pc.concentration_from_a280(1.0, 0, 20000)["molar"] == 0


def test_his_tev_strategy():
    s = GOLDEN["ubq"]["seq"]
    a = pc.analyze_sequence("MGSSHHHHHHSSGLVPRGSHMENLYFQGS" + s)
    assert a["tags"][0]["tag"]["id"] == "his6" and a["tags"][0]["terminus"] == "N"
    assert [x["stage"] for x in a["strategy"]["steps"]] == ["Capture", "Cleavage", "Tag removal", "Polishing"]
    assert a["strategy"]["steps"][1]["title"] == "TEV protease"
    assert a["suggested_columns"] and a["buffers"]
    for key in ("mw_da", "pi", "eps280_reduced", "eps280_oxidized", "gravy", "tags", "strategy", "suggested_columns", "buffers"):
        assert key in a


def test_tag_position_fix():
    ids = lambda s: [m["tag"]["id"] for m in pc.detect_tags(s)]
    assert "sumo" in ids(SUMO + FILLER)
    assert pc.build_strategy(SUMO + FILLER)["steps"][1]["title"].startswith("SUMO protease")
    # SUMO fingerprint at the C-terminus or mid-sequence is NOT a SUMO tag -> no SUMO cleavage step
    for s in (FILLER + SUMO, FILLER[:300] + SUMO + FILLER[300:]):
        assert "sumo" not in ids(s)
        assert not pc.build_strategy(s)["steps"][1]["title"].startswith("SUMO")
    # "either"-terminus whole tags (GST) still match at both ends, with their real position
    gst = "MSPILGYWKIKGLVQPTRLLLEYLEEKYEEHLYERDEGDKWRNKKFELGLEFPNLPYYIDGDVKLTQSMAIIRYIADKHNMLGGCPKERAEISMLEGAVLDIRYGVSRIAYSKDFETLKVDFLSKLPEMLKMFEDRLCHKTYLNGDHVTHPDFMLYDALDVVLYMDPMCLDAFPKLVCFKKRIEAIPQIDKYLKSSKYIAWPLQGWQATFGGGDHPPK"
    n = [m for m in pc.detect_tags(gst + FILLER) if m["tag"]["id"] == "gst"][0]
    c = [m for m in pc.detect_tags(FILLER + gst) if m["tag"]["id"] == "gst"][0]
    assert (n["terminus"], c["terminus"]) == ("N", "C")


if __name__ == "__main__":
    tests = [(k, v) for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for name, fn in tests:
        fn()
        print("ok  ", name)
    print(f"{len(tests)} passed")
