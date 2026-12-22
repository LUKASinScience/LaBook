"""RELION provenance record + draft Methods text (labprov). Reads the project, never writes to it."""
import hashlib, json, shlex
from datetime import date
from pathlib import Path
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from database import _db_for_project
from labprov.core import from_relion, validate
from labprov.methods import methods
from models import EntryCreate
from routers.entries import create_entry

router = APIRouter()

MAX_BYTES = 20_000_000


class RecordReq(BaseModel):
    project_dir: str
    hash: bool = False


class MethodsReq(BaseModel):
    record: dict
    target: str | None = None


@router.post("/api/provenance/record")
def provenance_record(body: RecordReq):
    d = Path(body.project_dir).expanduser().resolve()
    if not d.is_dir():
        raise HTTPException(400, "Folder not found")
    star = d / "default_pipeline.star"
    if not star.is_file():
        raise HTTPException(400, "No default_pipeline.star — pick the RELION project folder")
    if star.stat().st_size > MAX_BYTES:
        raise HTTPException(413, f"default_pipeline.star is larger than {MAX_BYTES // 1_000_000} MB")
    return from_relion(d, body.hash)


@router.post("/api/provenance/methods")
def provenance_methods(body: MethodsReq):
    errs = validate(body.record)
    if errs:
        raise HTTPException(422, errs[:5])
    return {"text": methods(body.record, body.target)}


async def _limited_body(request: Request) -> bytes:
    """Request body, refused as soon as it passes MAX_BYTES (Content-Length can be absent or wrong)."""
    buf = bytearray()
    async for chunk in request.stream():
        buf += chunk
        if len(buf) > MAX_BYTES:
            raise HTTPException(413, f"Record file is larger than {MAX_BYTES // 1_000_000} MB")
    return bytes(buf)


def _parse(raw: bytes):
    try:
        obj = json.loads(raw.decode("utf-8-sig"))
        # a lone surrogate ("\ud800") parses, but once stored it makes the whole entry list unreadable
        json.dumps(obj, ensure_ascii=False).encode()
        return obj
    except (ValueError, RecursionError):
        raise HTTPException(400, "Not a readable JSON file (broken or not a record)")


def _check(rec):
    # 400 with one string: the frontend replaces 422 details with a generic text
    errs = validate(rec)
    if errs:
        raise HTTPException(400, "Not a usable record: " + "; ".join(errs[:5]))


@router.post("/api/provenance/validate")
async def provenance_validate(request: Request):
    """Check a record file produced elsewhere (e.g. ScriptOS --record). Body: {"record": {...}}. Nothing is stored."""
    body = _parse(await _limited_body(request))
    rec = body.get("record") if isinstance(body, dict) else None
    _check(rec)
    return {"ok": True, "source": rec.get("source")}


def _entry_from_record(rec: dict, sha: str) -> EntryCreate:
    """One entry with one Compute Job activity. Uses only what the record says; never opens the files it lists."""
    acts = rec["activities"]
    if not acts:
        raise HTTPException(400, "Not a usable record: it has no activities")
    source = str(rec.get("source") or "unknown source")
    names = [str(a.get("type_label") or a["type"]) for a in acts]
    title = f"{source} run: {names[0]}" if len(acts) == 1 else f"{source} record: {len(acts)} jobs"
    ended = max((str(a.get("ended") or "") for a in acts), default="")
    stamp = ended or str(rec.get("created") or "")
    try:
        day = date.fromisoformat(stamp[:10]).isoformat()
    except ValueError:
        raise HTTPException(400, "Not a usable record: missing or invalid date (activities[].ended or created)")
    commands, lines = [], [f"Saved from a provenance record ({source}).", "", "Jobs:"]
    for a, name in zip(acts, names):
        lines.append(f"- {a['id']}: {name} {a.get('status') or ''}".rstrip())
        cmd = a.get("params", {}).get("command")
        if cmd:
            commands.append(shlex.join(map(str, cmd)) if isinstance(cmd, list) else str(cmd))
    lines += ["", "Files listed in the record (not copied):"]
    lines += [f"- {e['path']}" + (f"  sha256 {e['sha256']}" if e.get("sha256") else "") for e in rec["entities"]]
    software = ", ".join(dict.fromkeys(
        " ".join(str(v) for v in (s.get("name"), s.get("version")) if v) for s in rec["software"]))
    details = {"Job Name": title, "Finished At": ended, "Command": "\n".join(commands),
               "Notes": "\n".join(lines), "Record SHA-256": sha}
    return EntryCreate(title=title[:200], entry_date=day, software=software, activities=[
        {"type": "Compute Job", "date": day, "details": details, "files": [], "paper_ids": []}])


@router.post("/api/projects/{pid}/provenance/entry")
async def provenance_entry(pid: int, request: Request, confirm: bool = False):
    """Body: the record file itself. confirm=false previews; confirm=true creates an unsigned entry."""
    raw = await _limited_body(request)
    rec = _parse(raw)
    _check(rec)
    sha = hashlib.sha256(raw).hexdigest()
    entry = _entry_from_record(rec, sha)
    db, _ = _db_for_project(pid)
    # no await from here to the insert, so two quick confirms cannot both pass the check
    dup = db.execute("""SELECT e.id, e.title, p.name AS project FROM entries e JOIN projects p ON p.id=e.project_id
        WHERE p.user_id=(SELECT user_id FROM projects WHERE id=?) AND e.activities LIKE ?""",
        (pid, f'%"Record SHA-256": "{sha}"%')).fetchone()
    if not confirm:
        return {"entry": entry.model_dump(), "duplicate": dict(dup) if dup else None}
    if dup:
        raise HTTPException(409, f"Already saved as \"{dup['title'][:60]}\"")
    return create_entry(pid, entry)
