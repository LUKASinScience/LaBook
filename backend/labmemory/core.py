"""Core: one sqlite FTS5 index. No LaBook/reliontree imports."""
import json, sqlite3

def connect(db):
    c = sqlite3.connect(db)
    c.executescript("""CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, source, kind, title, body, ts, path, meta_json);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(title, body, content='records', content_rowid='id');""")
    return c

def index(db, source, records):
    """Replace all records of `source` (full re-index). ponytail: no incremental update."""
    c = connect(db)
    with c:
        c.execute("INSERT INTO fts(fts,rowid,title,body) SELECT 'delete',id,title,body FROM records WHERE source=?", (source,))
        c.execute("DELETE FROM records WHERE source=?", (source,))
        n = 0
        for r in records:
            cur = c.execute("INSERT INTO records(source,kind,title,body,ts,path,meta_json) VALUES(?,?,?,?,?,?,?)",
                (source, r.get("kind", ""), r.get("title", ""), r.get("body", ""), r.get("ts", ""), r.get("path", ""), json.dumps(r.get("meta", {}))))
            c.execute("INSERT INTO fts(rowid,title,body) VALUES(?,?,?)", (cur.lastrowid, r.get("title", ""), r.get("body", "")))
            n += 1
    return n

def search(db, q, limit=10):
    # ponytail: raw FTS5 syntax; a bad query raises sqlite3.OperationalError
    rows = connect(db).execute("""SELECT r.source,r.kind,r.title,r.ts,r.path,snippet(fts,-1,'<mark>','</mark>','…',12),r.meta_json
        FROM fts JOIN records r ON r.id=fts.rowid WHERE fts MATCH ? ORDER BY rank LIMIT ?""", (q, limit))
    return list(rows)
