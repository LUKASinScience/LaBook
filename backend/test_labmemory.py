import json, os, sqlite3, tempfile
from pathlib import Path
from labmemory import adapters, core

def test_labmemory():
    t = Path(tempfile.mkdtemp()); lb = t / "lab.db"
    c = sqlite3.connect(lb)
    c.executescript("""CREATE TABLE entries(id INTEGER PRIMARY KEY,title,entry_date,experiment_id,conductors,software,notes,storage_path,activities,protocol_deviations,protocol_details);
CREATE TABLE samples(id INTEGER PRIMARY KEY,name,sample_type,storage_location,status,notes,created_at);
CREATE TABLE grid_boxes(id INTEGER PRIMARY KEY,box_name,puck_name);
CREATE TABLE grids(id INTEGER PRIMARY KEY,box_id,slot,sample_name,grid_type,glow_discharge,freezing_instrument,freezing_settings,comments,data_name,acquisition_date,updated_at,data_location,discarded);
INSERT INTO entries VALUES(1,'Vitrobot day','2026-01-05','E1','LB','','Grid 3 thick ice, used 20 mM HEPES pH 7.5 buffer','','[{"name":"blot"}]','{}','{}');
INSERT INTO grid_boxes VALUES(1,'BoxA','P1');
INSERT INTO grids VALUES(1,1,3,'ProtX','Quantifoil','30s','Vitrobot','4C 95%','ice too thick','', '2026-01-06','2026-01-06','/data/x',0);""")
    c.commit(); c.close()
    pr = t / "proj"; (pr / ".reliontree/annotations").mkdir(parents=True)
    (pr / "default_pipeline.star").write_text("""data_pipeline_general\n_rlnPipeLineJobCounter 5\n\ndata_pipeline_processes\n\nloop_\n_rlnPipeLineProcessName #1\n_rlnPipeLineProcessAlias #2\n_rlnPipeLineProcessTypeLabel #3\n_rlnPipeLineProcessStatusLabel #4\nClass3D/job004/ None relion.class3d Succeeded\n""")
    (pr / ".reliontree/annotations/qc.json").write_text(json.dumps({"Class3D/job004": [{"label": "preferred orientation", "level": "warn"}]}))
    db = str(t / "m.db")
    assert core.index(db, "labook", adapters.labook(lb)) == 2
    assert core.index(db, "reliontree", adapters.reliontree(pr)) == 1
    assert core.index(db, "reliontree", adapters.reliontree(pr)) == 1  # re-index replaces
    r = core.search(db, "ice")
    assert {x[1] for x in r} == {"entry", "grid"}, r
    assert any("HEPES" in x[5] for x in core.search(db, "HEPES"))
    assert core.search(db, "orientation")[0][1] == "job"
    assert len(core.search(db, "ice")) == 2  # no duplicates after re-index

if __name__ == "__main__":
    test_labmemory(); print("ok")
