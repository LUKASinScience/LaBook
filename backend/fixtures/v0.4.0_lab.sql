PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE inventory_items (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL,
        vendor     TEXT DEFAULT '',
        cat_number TEXT DEFAULT '',
        quantity   REAL DEFAULT 0,
        unit       TEXT DEFAULT '',
        notes      TEXT DEFAULT '',
        updated_at TEXT NOT NULL
    , barcode TEXT DEFAULT '');
CREATE TABLE stock_solutions (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        name             TEXT NOT NULL,
        concentration    TEXT DEFAULT '',
        solvent          TEXT DEFAULT '',
        volume           TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        owner            TEXT DEFAULT '',
        shared           INTEGER NOT NULL DEFAULT 1,
        prepared_date    TEXT DEFAULT '',
        expiry_date      TEXT DEFAULT '',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    );
INSERT INTO stock_solutions VALUES(1,'1 M Tris','1 M','','500 ml','','Lukas',1,'','','','2026-12-14T19:06:44.832061','2026-12-14T19:06:44.832061');
PRAGMA writable_schema=ON;
CREATE TABLE IF NOT EXISTS sqlite_sequence(name,seq);
DELETE FROM sqlite_sequence;
INSERT INTO sqlite_sequence VALUES('stock_solutions',1);
PRAGMA writable_schema=OFF;
COMMIT;
