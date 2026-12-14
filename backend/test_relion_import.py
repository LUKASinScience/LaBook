"""RELION job import: parser reads type, options, exit state, resolution."""
import tempfile
from pathlib import Path
from routers.relion_import import parse_relion_job

JOB_STAR = """# version 50001

data_job

_rlnJobTypeLabel             relion.refine3d
_rlnJobIsContinue                       0

# version 50001

data_joboptions_values

loop_
_rlnJobOptionVariable #1
_rlnJobOptionValue #2
fn_img   Select/job005/particles.star
nr_classes   1
particle_diameter   180
fn_mask
"""

def test_parse():
    job = Path(tempfile.mkdtemp()) / "Refine3D" / "job012"
    job.mkdir(parents=True)
    (job / "job.star").write_text(JOB_STAR)
    r = parse_relion_job(job)
    assert r["tool"] == "relion.refine3d" and r["status"] == "running"
    assert "fn_img = Select/job005/particles.star" in r["notes"] and "fn_mask" not in r["notes"]
    (job / "run_model.star").write_text("data_model_general\n_rlnCurrentResolution   3.42\n")
    (job / "RELION_JOB_EXIT_SUCCESS").touch()
    r = parse_relion_job(job)
    assert r["status"] == "success" and "resolution = 3.42" in r["notes"] and r["finished_at"]
    (job / "RELION_JOB_EXIT_SUCCESS").unlink(); (job / "RELION_JOB_EXIT_ABORTED").touch()
    r = parse_relion_job(job)
    assert r["status"] == "failed" and r["exit_info"] == "aborted"

if __name__ == "__main__":
    test_parse(); print("ok")
