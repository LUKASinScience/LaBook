"""labprov: synthetic RELION project -> record, validation, Methods text."""
import json
import tempfile
from pathlib import Path

from labprov.core import from_relion, validate
from labprov.methods import methods

PIPE = """data_pipeline_general
_rlnPipeLineJobCounter 4

data_pipeline_processes
loop_
_rlnPipeLineProcessName #1
_rlnPipeLineProcessAlias #2
_rlnPipeLineProcessTypeLabel #3
_rlnPipeLineProcessStatusLabel #4
Import/job001/ None relion.importtomo Succeeded
MotionCorr/job002/ None relion.motioncorr.own Succeeded
Class2D/job003/ None relion.class2d Succeeded
Refine3D/job004/ None relion.refine3d Failed

data_pipeline_nodes
loop_
_rlnPipeLineNodeName #1
_rlnPipeLineNodeTypeLabel #2
Import/job001/movies.star MicrographMovieGroupMetadata
MotionCorr/job002/corrected_micrographs.star MicrographGroupMetadata
Class2D/job003/run_it025_classes.mrcs ParticleGroupMetadata

data_pipeline_input_edges
loop_
_rlnPipeLineEdgeFromNode #1
_rlnPipeLineEdgeProcess #2
Import/job001/movies.star MotionCorr/job002/
MotionCorr/job002/corrected_micrographs.star Class2D/job003/

data_pipeline_output_edges
loop_
_rlnPipeLineEdgeProcess #1
_rlnPipeLineEdgeToNode #2
Import/job001/ Import/job001/movies.star
MotionCorr/job002/ MotionCorr/job002/corrected_micrographs.star
Class2D/job003/ Class2D/job003/run_it025_classes.mrcs
"""


def jobstar(**kv):
    rows = "\n".join("%s %s" % kv_ for kv_ in kv.items())
    return ("data_job\n_rlnJobTypeLabel x\n\ndata_joboptions_values\nloop_\n_rlnJobOptionVariable #1\n"
            "_rlnJobOptionValue #2\n" + rows + "\n")


def test_labprov():
    with tempfile.TemporaryDirectory() as d:
        p = Path(d)
        (p / "default_pipeline.star").write_text(PIPE)
        for j, kv in {"Import/job001": dict(angpix=0.83, kV=300, Cs=2.7, Q0=0.1),
                      "MotionCorr/job002": dict(dose_per_frame=1.2, patch_x=5, patch_y=5, bin_factor=1),
                      "Class2D/job003": dict(nr_classes=50, nr_iter=25, tau_fudge=2, particle_diameter=200),
                      "Refine3D/job004": dict(sym_name="C3")}.items():
            (p / j).mkdir(parents=True)
            (p / j / "job.star").write_text(jobstar(**kv))
        (p / "MotionCorr/job002/run.out").write_text("RELION version: 4.0.1-commit-abc\n")
        (p / "MotionCorr/job002/RELION_JOB_EXIT_SUCCESS").write_text("")
        (p / "Import/job001/movies.star").write_text("x")

        rec = from_relion(p, do_hash=True)
        assert validate(rec) == [], validate(rec)
        ents = {e["path"]: e for e in rec["entities"]}
        assert len(ents["Import/job001/movies.star"]["sha256"]) == 64
        assert ents["Class2D/job003/run_it025_classes.mrcs"]["sha256"] is None  # file absent -> no hash
        text = methods(rec)
        assert "0.83 Å" in text and "300 kV" in text and "50 classes" in text and "25 iterations" in text
        assert "1.2 e-/Å2" in text and "4.0.1-commit-abc" in text
        assert "C3" not in text  # failed job excluded
        assert "200 Å mask" in text and "T = 2" in text
        assert "classes" not in methods(rec, "job:MotionCorr/job002")  # upstream-only
        # validator catches breakage
        bad = json.loads(json.dumps(rec))
        bad["links"][0]["used"].append("file:nope")
        bad["schema_version"] = 9
        assert len(validate(bad)) == 2


def test_tomo_and_router():
    from fastapi import HTTPException
    from routers.provenance import provenance_record, provenance_methods, RecordReq, MethodsReq
    with tempfile.TemporaryDirectory() as d:
        try:  # no default_pipeline.star
            provenance_record(RecordReq(project_dir=d)); assert False
        except HTTPException as e:
            assert e.status_code == 400
        (Path(d) / "default_pipeline.star").write_text(PIPE.replace("Import/job001/ None relion.importtomo", "ImportTomo/job001/ None relion.importtomo"))
        rec = provenance_record(RecordReq(project_dir=d))
        assert provenance_methods(MethodsReq(record=rec))["text"].startswith("Tilt series were imported")
    try:
        provenance_methods(MethodsReq(record={"schema_version": 9})); assert False
    except HTTPException as e:
        assert e.status_code == 422


def test_scriptos_record_opens():
    from fastapi import HTTPException
    from routers.provenance import provenance_validate, provenance_methods, RecordIn, MethodsReq
    rec = json.loads((Path(__file__).parent / "test_data" / "scriptos-run.json").read_text())  # same file as ScriptOS examples/
    assert provenance_validate(RecordIn(record=rec)) == {"ok": True, "source": "scriptos"}
    assert provenance_methods(MethodsReq(record=rec))["text"] == ""  # no Methods for script runs, the panel says so
    assert "/Users/" not in json.dumps(rec)
    rec["schema_version"] = 2
    try:
        provenance_validate(RecordIn(record=rec)); assert False
    except HTTPException as e:
        assert e.status_code == 422 and "schema_version" in e.detail[0]


def test_validate_never_crashes():
    from labprov.core import validate
    rec = json.loads((Path(__file__).parent / "test_data" / "scriptos-run.json").read_text())
    def bad(**kw): return validate({**rec, **kw})
    for r in (bad(entities={}), bad(entities=[1]), bad(links=[{"used": []}]), bad(links=[{"activity": ["x"]}]),
              bad(links=[{"activity": "a", "used": "x"}]), bad(software=[{"id": ["x"]}]), bad(software=[{"id": 5}]),
              bad(activities=[{"id": "a", "type": "t", "software": ["s"], "params": []}])):
        assert r and all(isinstance(m, str) for m in r)


if __name__ == "__main__":
    test_labprov(); test_tomo_and_router(); test_scriptos_record_opens(); test_validate_never_crashes(); print("ok")
