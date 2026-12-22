"""labprov: synthetic RELION project -> record, validation, Methods text."""
import hashlib
import json
import os
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["LABOOK_HOME"] = _tmp + "/home"  # before any LaBook import: never touch real data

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
    from fastapi.testclient import TestClient
    import main
    from routers.provenance import provenance_methods, MethodsReq
    rec = json.loads((Path(__file__).parent / "test_data" / "scriptos-run.json").read_text())  # same file as ScriptOS examples/
    c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    r = c.post("/api/provenance/validate", json={"record": rec})
    assert r.json() == {"ok": True, "source": "scriptos"}
    assert provenance_methods(MethodsReq(record=rec))["text"] == ""  # no Methods for script runs, the panel says so
    assert "/Users/" not in json.dumps(rec)
    r = c.post("/api/provenance/validate", json={"record": {**rec, "schema_version": 2}})
    assert r.status_code == 400 and "schema_version" in r.json()["detail"]


def test_save_as_entry():
    from fastapi.testclient import TestClient
    import main
    import routers.provenance as prov
    raw = (Path(__file__).parent / "test_data" / "scriptos-run.json").read_bytes()
    c = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    data = os.path.join(_tmp, "data"); os.makedirs(data)
    assert c.post("/api/auth/register", json={"name": "u", "pin": "", "data_dir": data}).status_code == 200
    pid = c.post("/api/users/u/projects", json={"name": "P"}).json()["id"]
    url = f"/api/projects/{pid}/provenance/entry"
    entries = lambda: c.get(f"/api/projects/{pid}/entries").json()

    p = c.post(url, content=raw).json()
    assert p["duplicate"] is None and p["entry"]["entry_date"] == "2026-12-18" and entries() == []  # preview writes nothing
    e = c.post(url + "?confirm=true", content=raw).json()
    d = e["activities"][0]["details"]
    assert not e["locked_at"] and d["Record SHA-256"] == hashlib.sha256(raw).hexdigest()
    assert d["Command"].startswith("python3 tests/fixtures/analyze.py") and "samples.csv" in d["Notes"]
    # same file again: refused, also after the entry was edited, and from another project
    assert c.put(f"/api/entries/{e['id']}", json={**e, "title": "renamed", "updated_at": ""}).status_code == 200
    assert c.post(url + "?confirm=true", content=raw).status_code == 409
    pid2 = c.post("/api/users/u/projects", json={"name": "Q"}).json()["id"]
    assert c.post(f"/api/projects/{pid2}/provenance/entry", content=raw).json()["duplicate"]["title"] == "renamed"
    assert len(entries()) == 1 and entries()[0]["title"] == "renamed"
    assert c.post("/api/projects/999/provenance/entry", content=raw).status_code == 404

    rec = json.loads(raw)
    for body, word in ((b"{broken", "JSON"), (b"[1]", "object"), ({**rec, "schema_version": 2}, "schema_version"),
                       ({k: v for k, v in rec.items() if k != "links"}, "links"), ({**rec, "activities": [], "links": []}, "activities"),
                       ({**rec, "created": None, "activities": [{**rec["activities"][0], "ended": None}]}, "date")):
        r = c.post(url + "?confirm=true", content=body if isinstance(body, bytes) else json.dumps(body))
        assert r.status_code == 400 and word in r.json()["detail"], (word, r.text)
    old, prov.MAX_BYTES = prov.MAX_BYTES, 100
    try:
        assert c.post(url, content=raw).status_code == 413
        assert c.post("/api/provenance/validate", json={"record": rec}).status_code == 413
        assert c.post("/api/provenance/validate", content=iter([b"x" * 60, b"x" * 60])).status_code == 413  # no Content-Length
    finally:
        prov.MAX_BYTES = old
    assert len(entries()) == 1

    # a lone surrogate must be refused: once stored, the project's entry list could not be read any more
    bad = {**rec, "entities": [{**rec["entities"][0], "path": "a\ud800"}], "links": []}
    assert c.post(url + "?confirm=true", content=json.dumps(bad)).status_code == 400
    assert len(entries()) == 1
    # many files make long notes: the PDF export must split them over pages
    big = {**rec, "links": [], "entities": [{"id": f"f{i}", "path": f"out/{i}.mrc", "sha256": "a" * 64} for i in range(200)]}
    eid = c.post(url + "?confirm=true", content=json.dumps(big)).json()["id"]
    assert c.get(f"/api/entries/{eid}/pdf").status_code == 200


def test_validate_never_crashes():
    from labprov.core import validate
    rec = json.loads((Path(__file__).parent / "test_data" / "scriptos-run.json").read_text())
    def bad(**kw): return validate({**rec, **kw})
    for r in (bad(entities={}), bad(entities=[1]), bad(links=[{"used": []}]), bad(links=[{"activity": ["x"]}]),
              bad(links=[{"activity": "a", "used": "x"}]), bad(software=[{"id": ["x"]}]), bad(software=[{"id": 5}]),
              bad(activities=[{"id": "a", "type": "t", "software": ["s"], "params": []}])):
        assert r and all(isinstance(m, str) for m in r)


if __name__ == "__main__":
    test_labprov(); test_tomo_and_router(); test_scriptos_record_opens(); test_save_as_entry(); test_validate_never_crashes(); print("ok")
