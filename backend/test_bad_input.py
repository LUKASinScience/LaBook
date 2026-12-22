"""Bad input must not turn into a 500 or an unreadable entry list."""
import json
import os
import tempfile

os.environ["LABOOK_HOME"] = tempfile.mkdtemp()  # before any LaBook import: never touch real data

from labprov.core import validate
from labprov.methods import methods
from models import EntryCreate

rec = {"schema_version": 1, "software": [{"id": "s", "name": "RELION", "version": 5}],
       "entities": [], "links": [{"activity": "job:a"}],
       "activities": [{"id": "job:a", "type": "Class3D", "software": "s", "status": "succeeded",
                       "params": {"nr_classes": [4], "nr_iter": {"x": 1}}}]}
assert validate(rec) == [], validate(rec)
assert "RELION 5" in methods(rec) and methods(rec, "job:a")
rec["activities"][0]["type"] = ["Class3D"]
assert any("type" in e for e in validate(rec))

entry = EntryCreate(title="a\ud800", entry_date="2026-01-01", activities=[{"type": "Note", "n": "b\udfff é 🧪"}])
json.dumps(entry.model_dump(), ensure_ascii=False).encode()  # raised before the fix
assert entry.activities[0]["n"].endswith("é 🧪")  # normal text is untouched
print("ok")
