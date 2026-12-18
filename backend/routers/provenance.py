"""RELION provenance record + draft Methods text (labprov). Reads the project, never writes to it."""
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from labprov.core import from_relion, validate
from labprov.methods import methods

router = APIRouter()

MAX_BYTES = 20_000_000


class RecordReq(BaseModel):
    project_dir: str
    hash: bool = False


class RecordIn(BaseModel):
    record: dict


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


@router.post("/api/provenance/validate")
def provenance_validate(body: RecordIn):
    """Check a record file produced elsewhere (e.g. ScriptOS --record). Nothing is stored, so opening it twice cannot duplicate anything."""
    errs = validate(body.record)
    if errs:
        raise HTTPException(422, errs[:5])
    return {"ok": True, "source": body.record.get("source")}
