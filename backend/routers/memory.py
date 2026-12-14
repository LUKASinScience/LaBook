"""Local full-text memory over LaBook entries/samples/grids and (optionally) RELION project dirs.

The FTS index lives next to labook.config.json (database.HOME). RELION dirs are only read."""
import json
import sqlite3
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import HOME, get_all_known_users, get_user_data_dir
from labmemory import adapters, core

router = APIRouter()

MEMORY_DB = HOME / "labmemory.db"


def _user_db(user):
    """<data_dir>/<user>.db if it exists and has entries; never creates folders or files."""
    d = get_user_data_dir(user)
    p = d / f"{user}.db" if d else None
    return p if p and p.is_file() else None
MAX_BYTES = 20_000_000


class Reindex(BaseModel):
    relion_dirs: list[str] = []


@router.get("/api/memory/search")
def memory_search(q: str, limit: int = 10):
    n = min(max(limit, 1), 50)
    try:
        rows = core.search(str(MEMORY_DB), q, n)
    except sqlite3.OperationalError:  # not valid FTS syntax (e.g. a stray quote): search it as plain text
        rows = core.search(str(MEMORY_DB), '"' + q.replace('"', '""') + '"', n)
    return [{**dict(zip(("source", "kind", "title", "ts", "path", "snippet"), r)), "meta": json.loads(r[6] or "{}")} for r in rows]


@router.post("/api/memory/reindex")
def memory_reindex(body: Reindex):
    dirs = [Path(d).expanduser().resolve() for d in body.relion_dirs]
    for d in dirs:
        star = d / "default_pipeline.star"
        if not d.is_dir():
            raise HTTPException(400, "Folder not found")
        if star.is_file() and star.stat().st_size > MAX_BYTES:
            raise HTTPException(413, f"default_pipeline.star is larger than {MAX_BYTES // 1_000_000} MB")
    # ponytail: indexes every known user's DB; add a username filter if multi-user installs need it
    recs = (r for u in get_all_known_users() if (p := _user_db(u)) for r in adapters.labook(p))
    out = {"labook": core.index(str(MEMORY_DB), "labook", recs)}
    for d in dirs:
        out[str(d)] = core.index(str(MEMORY_DB), f"reliontree:{d}", adapters.reliontree(d))
    return out
