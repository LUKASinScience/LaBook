from fastapi import APIRouter, HTTPException, Query
from datetime import datetime
from models import *
from database import *
from database import _db_for
from database import _db_for_project

router = APIRouter()

def _db_for_node(nid: int):
    return _db_for("cluster_nodes", nid)

def _db_for_run(rid: int):
    return _db_for("cluster_runs", rid)

# ── Cluster Nodes ────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/cluster-nodes", response_model=list[ClusterNodeOut])
def list_cluster_nodes(pid: int):
    db, _ = _db_for_project(pid)
    return [dict(r) for r in db.execute(
        "SELECT * FROM cluster_nodes WHERE project_id=? ORDER BY name ASC", (pid,)
    ).fetchall()]

@router.post("/api/projects/{pid}/cluster-nodes", response_model=ClusterNodeOut)
def create_cluster_node(pid: int, n: ClusterNodeCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("INSERT INTO cluster_nodes (project_id,name,label,notes,created_at) VALUES (?,?,?,?,?)",
                      (pid, n.name, n.label, n.notes, now))
    db.commit()
    row = db.execute("SELECT * FROM cluster_nodes WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/cluster-nodes/{nid}", response_model=ClusterNodeOut)
def update_cluster_node(nid: int, n: ClusterNodeCreate):
    db, _ = _db_for_node(nid)
    db.execute("UPDATE cluster_nodes SET name=?,label=?,notes=? WHERE id=?", (n.name, n.label, n.notes, nid))
    db.commit()
    row = db.execute("SELECT * FROM cluster_nodes WHERE id=?", (nid,)).fetchone()
    return dict(row)

@router.delete("/api/cluster-nodes/{nid}")
def delete_cluster_node(nid: int):
    db, _ = _db_for_node(nid)
    null_refs(db, "cluster_nodes", nid)
    db.execute("DELETE FROM cluster_nodes WHERE id=?", (nid,))
    db.commit()
    return {"ok": True}

# ── Cluster Runs ─────────────────────────────────────────────────────────────
@router.get("/api/projects/{pid}/cluster-runs", response_model=list[ClusterRunOut])
def list_cluster_runs(pid: int, node_id: int | None = None, tool: str | None = None,
                       status: str | None = None, date_from: str | None = None, date_to: str | None = None):
    db, _ = _db_for_project(pid)
    q = "SELECT * FROM cluster_runs WHERE project_id=?"
    params: list = [pid]
    if node_id is not None:
        q += " AND node_id=?"; params.append(node_id)
    if tool:
        q += " AND tool=?"; params.append(tool)
    if status:
        q += " AND status=?"; params.append(status)
    if date_from:
        q += " AND started_at>=?"; params.append(date_from)
    if date_to:
        q += " AND started_at<=?"; params.append(date_to)
    q += " ORDER BY started_at DESC, id DESC"
    return [dict(r) for r in db.execute(q, params).fetchall()]

@router.post("/api/projects/{pid}/cluster-runs", response_model=ClusterRunOut)
def create_cluster_run(pid: int, r: ClusterRunCreate):
    db, _ = _db_for_project(pid)
    now = datetime.utcnow().isoformat()
    cur = db.execute("""INSERT INTO cluster_runs
        (project_id,tool,node_id,entry_id,started_at,finished_at,status,exit_info,notes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (pid, r.tool, r.node_id, r.entry_id, r.started_at, r.finished_at, r.status, r.exit_info, r.notes, now))
    db.commit()
    row = db.execute("SELECT * FROM cluster_runs WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@router.put("/api/cluster-runs/{rid}", response_model=ClusterRunOut)
def update_cluster_run(rid: int, r: ClusterRunCreate):
    db, _ = _db_for_run(rid)
    db.execute("""UPDATE cluster_runs SET tool=?,node_id=?,entry_id=?,started_at=?,finished_at=?,
        status=?,exit_info=?,notes=? WHERE id=?""",
        (r.tool, r.node_id, r.entry_id, r.started_at, r.finished_at, r.status, r.exit_info, r.notes, rid))
    db.commit()
    row = db.execute("SELECT * FROM cluster_runs WHERE id=?", (rid,)).fetchone()
    return dict(row)

@router.delete("/api/cluster-runs/{rid}")
def delete_cluster_run(rid: int):
    db, _ = _db_for_run(rid)
    db.execute("DELETE FROM cluster_runs WHERE id=?", (rid,))
    db.commit()
    return {"ok": True}
