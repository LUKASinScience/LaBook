# Run records: how the tools connect

A run record is one JSON file (`kind: "labprov-record"`, `schema_version: 1`). Tools write it only when you ask; LaBook reads it only when you open it.

```mermaid
flowchart LR
    S[ScriptOS<br/>run --record] --> F[(record.json)]
    R[reliontree<br/>tree --format record] --> F
    C[CryoSTAR-Base<br/>--export-record] --> F
    F -- Open record file --> P[LaBook<br/>Provenance tab]
    P -- preview, confirm --> E[unsigned entry]
```

## Example

```bash
scriptos run --record my_script.py data.csv
```

Then in LaBook: **Provenance RELION** → **Open record file** → choose the `.runrecord.json` → **Save as entry** → **Confirm and save**. The same file cannot be saved twice.

## Other writers

```bash
reliontree tree <project> --format record -o record.json
cryostarbase --export-record <project> > record.json
```

The format is checked by `validate()` in `backend/labprov/core.py`. ScriptOS carries a copy; change both together (`examples/scriptos-run.json` there equals `backend/test_data/scriptos-run.json` here).

## Privacy

- **Read:** only the record file you pick. Files listed in it are never opened or copied.
- **Written:** one unsigned entry, after you confirm.
- **Sent:** nothing.
- **Check before sharing:** commands and free-text parameters can contain names or secrets. ScriptOS masks values from its wallet; anything else stays as typed. reliontree and CryoSTAR-Base records have no file checksums.
