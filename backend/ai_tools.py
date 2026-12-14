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
    from routers.entries import create_entry
    from models import EntryCreate
    from datetime import datetime
    entry = EntryCreate(title=title, entry_date=datetime.utcnow().date().isoformat(), notes=notes)
    return create_entry(project_id, entry)


def add_note(entry_id: int, text: str) -> dict:
    from routers.entries import get_entry, update_entry
    from models import EntryCreate
    current = get_entry(entry_id)
    updated_notes = (current.get("notes") or "") + ("\n" if current.get("notes") else "") + text
    payload = EntryCreate(**{**current, "notes": updated_notes})
    return update_entry(entry_id, payload)


def search_entries(project_id: int, query: str) -> list:
    from routers.entries import list_entries
    q = query.lower()
    entries = list_entries(project_id)
    return [e for e in entries if q in e["title"].lower() or q in (e.get("notes") or "").lower()][:10]


def search_protocols(username: str, query: str) -> list:
    from routers.protocols import list_protocols
    q = query.lower()
    protocols = list_protocols(username)
    return [p for p in protocols if q in p["title"].lower() or q in (p.get("tags") or "").lower()][:10]


def list_projects(username: str) -> list:
    from routers.projects import list_projects as _list_projects
    return _list_projects(username)


WRITE_TOOLS = {"create_experiment", "add_note"}  # need the user's confirmation

TOOL_FUNCTIONS = {
    "create_experiment": create_experiment,
    "add_note": add_note,
    "search_entries": search_entries,
    "search_protocols": search_protocols,
    "list_projects": list_projects,
}
