# labmemory

One local, offline, full-text index (SQLite FTS5, stdlib only) over LaBook entries, samples and grids and over
RELION projects. It powers the **Lab Memory** tab (`routers/memory.py`).

Command line, from `backend/`:

    python -m labmemory index labook /path/to/Name.db
    python -m labmemory index reliontree /path/to/relion_project
    python -m labmemory search "ice OR buffer"      # FTS5 syntax

The index file is `labmemory.db` next to `labook.config.json` in the app data folder (CLI default: `./labmemory.db`,
override with `LABMEMORY_DB`). `core.py` knows nothing about sources; adapters in `adapters.py` are `iter_records(path)`
functions that read files directly (SQLite `mode=ro`, RELION folders read-only).

## Limits
- Re-indexing replaces all records of that source (no incremental update).
- LaBook: entries, samples and grids only (not protocols, cell lines or cluster logs).
- RELION: job names, aliases, type and status from `default_pipeline.star` plus `.reliontree/annotations/*.json`.
  The STAR parser is minimal (no quoted values) and does not read particle contents.
- Raw FTS5 query syntax; invalid syntax falls back to a plain-text phrase search in the app.
