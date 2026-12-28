"""LaBook actions exposed to the AI assistant (Part B) as tools — one
definition shared across whichever provider (Anthropic/OpenAI/Gemini) is
configured. Each function is a thin wrapper around logic that already
exists in main.py; imports are deferred into each function body to avoid
a circular import (main.py imports ai_assistant, which imports this)."""

TOOL_SCHEMAS = [
    {
        "name": "create_experiment",
        "description": "Create a new experiment (entry) in a LaBook project.",
        "input_schema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "integer"},
                "title": {"type": "string"},
                "notes": {"type": "string", "description": "Optional initial notes"},
            },
            "required": ["project_id", "title"],
        },
    },
    {
        "name": "add_note",
        "description": "Append text to an existing experiment's notes.",
        "input_schema": {
            "type": "object",
            "properties": {
                "entry_id": {"type": "integer"},
                "text": {"type": "string"},
            },
            "required": ["entry_id", "text"],
        },
    },
    {
        "name": "search_entries",
        "description": "Search a project's experiments by title/notes substring.",
        "input_schema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "integer"},
                "query": {"type": "string"},
            },
            "required": ["project_id", "query"],
        },
    },
    {
        "name": "search_protocols",
        "description": "Search this user's protocols by title/tags substring.",
        "input_schema": {
            "type": "object",
            "properties": {
                "username": {"type": "string"},
                "query": {"type": "string"},
            },
            "required": ["username", "query"],
        },
    },
    {
        "name": "list_projects",
        "description": "List all of this user's projects.",
        "input_schema": {
            "type": "object",
            "properties": {"username": {"type": "string"}},
            "required": ["username"],
        },
    },
]


def create_experiment(project_id: int, title: str, notes: str = "") -> dict:
    """Create a new experiment (entry) in a project (the user confirms first)."""
    from routers.entries import create_entry
    from models import EntryCreate
    from datetime import datetime
    entry = EntryCreate(title=title, entry_date=datetime.utcnow().date().isoformat(), notes=notes)
    return create_entry(project_id, entry)


def add_note(entry_id: int, text: str) -> dict:
    """Append text to an existing experiment's notes (the user confirms first; signed-off entries are refused)."""
    from routers.entries import get_entry, update_entry, _assert_unlocked
    from database import _db_for_entry
    _assert_unlocked(_db_for_entry(entry_id)[0], entry_id)  # never touch a signed-off entry, even if the confirm path changes
    from models import EntryCreate
    current = get_entry(entry_id)
    updated_notes = (current.get("notes") or "") + ("\n" if current.get("notes") else "") + text
    payload = EntryCreate(**{**current, "notes": updated_notes})
    return update_entry(entry_id, payload)


def search_entries(project_id: int, query: str) -> list:
    """Search a project's experiments by title or notes."""
    from routers.entries import list_entries
    q = query.lower()
    entries = list_entries(project_id)
    return [e for e in entries if q in e["title"].lower() or q in (e.get("notes") or "").lower()][:10]


def search_protocols(username: str, query: str) -> list:
    """Search a user's protocols by title or tags."""
    from routers.protocols import list_protocols
    q = query.lower()
    protocols = list_protocols(username)
    return [p for p in protocols if q in p["title"].lower() or q in (p.get("tags") or "").lower()][:10]


def list_projects(username: str) -> list:
    """List all projects of a user."""
    from routers.projects import list_projects as _list_projects
    return _list_projects(username)


def get_entry_details(entry_id: int) -> dict:
    """Read one experiment: title, date, notes and its activities with their fields (for summaries and methods sections)."""
    from routers.entries import get_entry
    e = get_entry(entry_id)
    return {k: e.get(k) for k in ("id", "title", "entry_date", "notes", "activities", "conductors", "locked_at")}


def search_papers(project_id: int, query: str) -> list:
    """Search a project's papers (title, authors, journal, notes)."""
    from routers.papers import list_papers
    q = query.lower()
    return [p for p in list_papers(project_id) if q in " ".join(str(p.get(k) or "") for k in ("title", "authors", "journal", "notes")).lower()][:10]


def get_paper(project_id: int, paper_id: int) -> dict:
    """Read one saved paper: citation, DOI, URL, the user's notes and the methods text the user pasted into the paper
    (empty if none: then ask the user to paste it into the paper in the Literature tab or into the chat)."""
    from routers.papers import list_papers, get_paper as _get
    if not any(p["id"] == paper_id for p in list_papers(project_id)):
        return {"error": "paper not found in this project"}
    p = _get(paper_id)
    return {**{k: p.get(k) for k in ("id", "title", "authors", "journal", "year", "doi", "url", "notes")}, "methods_text": p["methods_text"][:60000]}


def get_protocol(username: str, protocol_id: int) -> dict:
    """Read one protocol with its text."""
    from routers.protocols import list_protocols
    p = next((p for p in list_protocols(username) if p["id"] == protocol_id), None)
    return {k: p.get(k) for k in ("id", "title", "activity_type", "tags", "content", "verified_by", "source_citation", "source_url")} if p else {"error": "protocol not found"}


def get_chrom_run_summary(run_id: int) -> dict:
    """Read a chromatography run: technique, peaks (retention, height, share, flags), the comparison with its reference
    (verdict and alerts), warnings. Use it to explain a deviation. Raw curves are not included."""
    from routers.chromatography import get_run
    r = get_run(run_id)
    a = r.get("analysis") or {}
    return {"id": r["id"], "name": r["name"], "technique": (r.get("settings") or {}).get("technique"), "summary": a.get("summary"),
            "peaks": [{k: p.get(k) for k in ("idx", "apex_ml", "height", "pct_area", "kav", "flags")} for p in a.get("peaks", [])][:20],
            "comparison": r.get("comparison"), "warnings": a.get("warnings")}


def get_purification_workflow(workflow_id: int) -> dict:
    """Read a purification workflow: lysis, steps with tests (limits, results, status), the comparison with the reference
    and the open or failed tests. Use it to explain deviations or to draft a summary."""
    from routers.purification import get_workflow
    w = get_workflow(workflow_id)
    return {"name": w["name"], "lysis_method": w["lysis_method"], "lysis_differs": w["lysis_differs"],
            "steps": [{"strategy_step": s["strategy_step"], "column_name": s["column_name"], "buffer": s["buffer"],
                       "comparison": s["comparison"], "checks": [{k: c.get(k) for k in ("kind", "status", "value", "unit", "limit_min", "limit_max", "trigger", "required", "skip_reason")} for c in s["checks"]]}
                      for s in w["steps"]]}


def search_samples(project_id: int, query: str) -> list:
    """Search a project's samples by any text field."""
    from routers.samples import list_samples
    q = query.lower()
    return [s for s in list_samples(project_id) if q in " ".join(str(v) for v in s.values()).lower()][:10]


def search_inventory(query: str) -> list:
    """Search the lab inventory (name, vendor, catalogue number, notes)."""
    from routers.inventory import list_inventory
    q = query.lower()
    return [i for i in list_inventory() if q in " ".join(str(i.get(k) or "") for k in ("name", "vendor", "cat_number", "notes")).lower()][:10]


def draft_protocol(username: str, title: str, steps_markdown: str, source_citation: str, source_url: str = "", gaps: str = "") -> dict:
    """Save a protocol DRAFT written from a paper's method text the user pasted into the chat (the user confirms first).
    steps_markdown: numbered steps with exact amounts, times and temperatures as in the source; quote the source passage per step.
    gaps: everything the source does not state (missing amounts, temperatures, times). Never fill a gap with a guess."""
    from routers.protocols import create_protocol
    from models import ProtocolCreate
    banner = "> **AI draft from a paper. Not verified.** Check every amount, time and temperature against the source before use.\n\n"
    body = banner + steps_markdown.strip() + ("\n\n## Not stated in the source\n" + gaps.strip() if gaps.strip() else "")
    return create_protocol(username, ProtocolCreate(
        title=title.strip()[:200] or "Protocol draft", activity_type="", author="AI draft", tags="ai-draft",
        content=body, source_citation=source_citation.strip()[:500], source_url=source_url.strip()[:500],
        verification_note="AI draft from a paper, not verified"))


# Writes only ever happen after the user confirms, and only these three. Nothing here may delete, lock or sign off
# an entry, or enter or change measured results (test_ai.py checks this list and this file).
WRITE_TOOLS = {"create_experiment", "add_note", "draft_protocol"}

TOOL_FUNCTIONS = {
    "create_experiment": create_experiment,
    "add_note": add_note,
    "search_entries": search_entries,
    "search_protocols": search_protocols,
    "list_projects": list_projects,
    "get_entry_details": get_entry_details,
    "search_papers": search_papers,
    "get_paper": get_paper,
    "get_protocol": get_protocol,
    "get_chrom_run_summary": get_chrom_run_summary,
    "get_purification_workflow": get_purification_workflow,
    "search_samples": search_samples,
    "search_inventory": search_inventory,
    "draft_protocol": draft_protocol,
}
