PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE users (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL UNIQUE,
        pin_hash   TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
    );
INSERT INTO users VALUES(1,'Lukas','scrypt$783c12b2fe0b774fe8271a0d72f9b2df$e616287583fac910473dc1947facb10453e5a462f9d6fc2634ec89ccc21f84112e7e023311de1dec4d7757ca9119568b30e50fcf2dc5b5700b6e2cc232cbaaff','2026-12-14T19:06:44.788144');
CREATE TABLE projects (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name           TEXT NOT NULL,
        description    TEXT DEFAULT '',
        color          TEXT DEFAULT '#1d4ed8',
        notion_page_id TEXT DEFAULT '',
        created_at     TEXT NOT NULL
    , investigators TEXT DEFAULT '');
INSERT INTO projects VALUES(1,1,'Demo Project','migration test','#1d4ed8','','2026-12-14T19:06:44.816062','');
CREATE TABLE entries (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title         TEXT NOT NULL,
        entry_date    TEXT NOT NULL,
        experiment_id TEXT DEFAULT '',
        conductors    TEXT DEFAULT '',
        supervisor    TEXT DEFAULT '',
        storage_path  TEXT DEFAULT '',
        software      TEXT DEFAULT '',
        notes         TEXT DEFAULT '',
        activities           TEXT DEFAULT '[]',
        attachments          TEXT DEFAULT '[]',
        paper_ids            TEXT DEFAULT '[]',
        protocol_ids         TEXT DEFAULT '[]',
        protocol_deviations  TEXT DEFAULT '{}',
        protocol_details     TEXT DEFAULT '{}',
        created_at           TEXT NOT NULL,
        updated_at           TEXT NOT NULL
    , status TEXT DEFAULT '', locked_at TEXT DEFAULT '', locked_hash TEXT DEFAULT '');
INSERT INTO entries VALUES(1,1,'Alpha','2026-03-01','E-1','Lukas','','','','','[{"type": "PCR", "date": "2026-03-01", "details": {"Notes": "n1"}, "files": [], "paper_ids": [], "protocol_id": null, "input_bundle_id": null, "start_time": null, "end_time": null, "status": null}, {"type": "Cell Culture", "date": "2026-03-01", "details": {"Cell Line": "HEK293T"}, "files": [], "paper_ids": [], "protocol_id": null, "input_bundle_id": null, "start_time": null, "end_time": null, "status": null}]','[]','[]','[]','{}','{}','2026-12-14T19:06:44.819278','2026-12-14T19:06:44.819278','','','');
INSERT INTO entries VALUES(2,1,'Beta','2026-03-02','E-2','Lukas','','','','','[{"type": "Protein Purification", "date": "2026-03-01", "details": {"Notes": "n2"}, "files": [], "paper_ids": [], "protocol_id": null, "input_bundle_id": null, "start_time": null, "end_time": null, "status": null}]','[]','[]','[]','{}','{}','2026-12-14T19:06:44.822057','2026-12-14T19:06:44.822057','','','');
CREATE TABLE papers (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title      TEXT NOT NULL,
        authors    TEXT DEFAULT '',
        journal    TEXT DEFAULT '',
        year       TEXT DEFAULT '',
        doi        TEXT DEFAULT '',
        url        TEXT DEFAULT '',
        notes      TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );
CREATE TABLE protocols (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title           TEXT NOT NULL,
        activity_type   TEXT DEFAULT '',
        author          TEXT DEFAULT '',
        date            TEXT DEFAULT '',
        version         INTEGER DEFAULT 1,
        verified_by     TEXT DEFAULT '',
        verified_date   TEXT DEFAULT '',
        verification_note TEXT DEFAULT '',
        tags            TEXT DEFAULT '',
        content         TEXT DEFAULT '',
        file_type       TEXT DEFAULT 'md',
        created_at      TEXT NOT NULL,
        updated_at      TEXT NOT NULL
    , source_citation TEXT DEFAULT '', source_url TEXT DEFAULT '');
INSERT INTO protocols VALUES(1,1,'Test protocol','PCR','Lukas','',1,'','','','',unistr('# Steps\u000a1. Mix\u000a2. Run'),'md','2026-12-14T19:06:44.849457','2026-12-14T19:06:44.849457','','');
CREATE TABLE activity_templates (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        activity_type TEXT NOT NULL DEFAULT 'Custom',
        fields        TEXT DEFAULT '{}',
        created_at    TEXT NOT NULL
    );
CREATE TABLE protocol_materials (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        protocol_id INTEGER NOT NULL REFERENCES protocols(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        vendor      TEXT DEFAULT '',
        cat_number  TEXT DEFAULT '',
        size        TEXT DEFAULT '',
        quantity    TEXT DEFAULT '',
        storage     TEXT DEFAULT '',
        notes       TEXT DEFAULT ''
    );
CREATE TABLE planned_experiments (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id         INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title              TEXT NOT NULL,
        planned_date       TEXT NOT NULL,
        notes              TEXT DEFAULT '',
        protocol_ids       TEXT DEFAULT '[]',
        status             TEXT NOT NULL DEFAULT 'planned',
        converted_entry_id INTEGER,
        created_at         TEXT NOT NULL,
        updated_at         TEXT NOT NULL
    , cell_line_id INTEGER REFERENCES cell_lines(id), migrated_entry_id INTEGER);
INSERT INTO planned_experiments VALUES(1,1,'Planned one','2026-04-01','x','[]','planned',NULL,'2026-12-14T19:06:44.825213','2026-12-14T19:06:44.825213',NULL,NULL);
CREATE TABLE vaults (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        description TEXT DEFAULT '',
        is_default  INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    );
CREATE TABLE samples (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id       INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        parent_sample_id INTEGER REFERENCES samples(id),
        name             TEXT NOT NULL,
        sample_type      TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        status           TEXT NOT NULL DEFAULT 'available',
        source_entry_id  INTEGER,
        expiry_date      TEXT DEFAULT '',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    );
INSERT INTO samples VALUES(1,1,NULL,'Pool A','Protein','','available',NULL,'','','2026-12-14T19:06:44.836403','2026-12-14T19:06:44.836403');
CREATE TABLE cell_lines (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id       INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        parent_cell_line_id INTEGER REFERENCES cell_lines(id),
        name             TEXT NOT NULL,
        source           TEXT DEFAULT '',
        species          TEXT DEFAULT '',
        vector_construct TEXT DEFAULT '',
        cellosaurus_id   TEXT DEFAULT '',
        storage_location TEXT DEFAULT '',
        current_passage  INTEGER DEFAULT 0,
        status           TEXT NOT NULL DEFAULT 'active',
        notes            TEXT DEFAULT '',
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL
    );
INSERT INTO cell_lines VALUES(1,1,NULL,'HEK293T','','Human','','','',12,'active','','2026-12-14T19:06:44.827577','2026-12-14T19:06:44.827577');
CREATE TABLE media_stocks (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id          INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name                TEXT NOT NULL,
        base_media          TEXT DEFAULT '',
        storage_location    TEXT DEFAULT '',
        prepared_date       TEXT DEFAULT '',
        expiry_date         TEXT DEFAULT '',
        volume_total_ml     REAL DEFAULT 0,
        volume_remaining_ml REAL DEFAULT 0,
        status              TEXT NOT NULL DEFAULT 'available',
        notes               TEXT DEFAULT '',
        created_at          TEXT NOT NULL,
        updated_at          TEXT NOT NULL
    );
CREATE TABLE media_additives (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        media_id      INTEGER NOT NULL REFERENCES media_stocks(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        concentration TEXT DEFAULT '',
        unit          TEXT DEFAULT ''
    );
CREATE TABLE cell_line_events (
        id                     INTEGER PRIMARY KEY AUTOINCREMENT,
        cell_line_id           INTEGER NOT NULL REFERENCES cell_lines(id) ON DELETE CASCADE,
        event_type             TEXT NOT NULL DEFAULT 'splitting',
        date                   TEXT NOT NULL,
        vessel_type            TEXT DEFAULT '',
        passage_from           INTEGER,
        passage_to             INTEGER,
        splitting_ratio        TEXT DEFAULT '',
        seeding_density_target TEXT DEFAULT '',
        cell_count_actual      TEXT DEFAULT '',
        viability_pct          REAL,
        media_id               INTEGER REFERENCES media_stocks(id),
        volume_ml              REAL,
        entry_id               INTEGER,
        protocol_id            INTEGER REFERENCES protocols(id),
        counter_method          TEXT DEFAULT '',
        total_conc_cells_ml     REAL,
        live_conc_cells_ml      REAL,
        dead_conc_cells_ml      REAL,
        avg_diameter_um         REAL,
        cell_count_notes        TEXT DEFAULT '',
        freezing_method         TEXT DEFAULT '',
        freezing_media          TEXT DEFAULT '',
        cryovial_count          INTEGER,
        cells_per_vial          REAL,
        volume_per_vial_ml      REAL,
        storage_location        TEXT DEFAULT '',
        notes                  TEXT DEFAULT '',
        created_at             TEXT NOT NULL
    );
CREATE TABLE cell_line_mycoplasma_tests (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        cell_line_id  INTEGER NOT NULL REFERENCES cell_lines(id) ON DELETE CASCADE,
        date          TEXT NOT NULL,
        result        TEXT NOT NULL DEFAULT 'pending',
        method        TEXT DEFAULT '',
        notes         TEXT DEFAULT '',
        created_at    TEXT NOT NULL
    );
CREATE TABLE cluster_nodes (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        label       TEXT DEFAULT '',
        notes       TEXT DEFAULT '',
        created_at  TEXT NOT NULL
    );
CREATE TABLE cluster_runs (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id   INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        tool         TEXT NOT NULL DEFAULT '',
        node_id      INTEGER REFERENCES cluster_nodes(id),
        entry_id     INTEGER,
        started_at   TEXT DEFAULT '',
        finished_at  TEXT DEFAULT '',
        status       TEXT NOT NULL DEFAULT 'running',
        exit_info    TEXT DEFAULT '',
        notes        TEXT DEFAULT '',
        created_at   TEXT NOT NULL
    );
CREATE TABLE grid_boxes (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        puck_name   TEXT NOT NULL DEFAULT '',
        box_name    TEXT NOT NULL,
        owner       TEXT DEFAULT '',
        notes       TEXT DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    );
INSERT INTO grid_boxes VALUES(1,1,'P1','Box A','Lukas','','2026-12-14T19:06:44.839209','2026-12-14T19:06:44.839209');
CREATE TABLE grids (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        box_id              INTEGER NOT NULL REFERENCES grid_boxes(id) ON DELETE CASCADE,
        slot                INTEGER NOT NULL,
        sample_id           INTEGER REFERENCES samples(id),
        sample_name         TEXT DEFAULT '',
        grid_type           TEXT DEFAULT '',
        glow_discharge      TEXT DEFAULT '',
        freezing_instrument TEXT DEFAULT '',
        freezing_settings   TEXT DEFAULT '',
        screened            INTEGER NOT NULL DEFAULT 0,
        data_acquired       INTEGER NOT NULL DEFAULT 0,
        acquisition_date    TEXT DEFAULT '',
        data_location       TEXT DEFAULT '',
        data_name           TEXT DEFAULT '',
        discarded           INTEGER NOT NULL DEFAULT 0,
        comments            TEXT DEFAULT '',
        updated_at          TEXT NOT NULL
    );
INSERT INTO grids VALUES(1,1,1,NULL,'','','','','',0,0,'','','',0,'','2026-12-14T19:06:44.839209');
INSERT INTO grids VALUES(2,1,2,NULL,'','','','','',0,0,'','','',0,'','2026-12-14T19:06:44.839209');
INSERT INTO grids VALUES(3,1,3,NULL,'','','','','',0,0,'','','',0,'','2026-12-14T19:06:44.839209');
INSERT INTO grids VALUES(4,1,4,NULL,'','','','','',0,0,'','','',0,'','2026-12-14T19:06:44.839209');
CREATE TABLE bench_log_entries (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id      INTEGER REFERENCES entries(id),
        protocol_id   INTEGER REFERENCES protocols(id),
        sample_id     INTEGER REFERENCES samples(id),
        title         TEXT DEFAULT '',
        text          TEXT NOT NULL DEFAULT '',
        activity_type TEXT DEFAULT '',
        logged_at     TEXT NOT NULL,
        ended_at      TEXT DEFAULT '',
        created_at    TEXT NOT NULL
    );
CREATE TABLE inbox_items (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        kind       TEXT NOT NULL,
        text       TEXT DEFAULT '',
        filename   TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        entry_id   INTEGER REFERENCES entries(id)
    );
INSERT INTO inbox_items VALUES(1,1,'text','a note','','2026-12-14T19:06:44.846975',NULL);
CREATE TABLE resources (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        notes      TEXT DEFAULT ''
    );
INSERT INTO resources VALUES(1,1,'Centrifuge','');
CREATE TABLE bookings (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
        start       TEXT NOT NULL,
        "end"       TEXT NOT NULL,
        title       TEXT DEFAULT '',
        entry_id    INTEGER REFERENCES entries(id),
        created_at  TEXT NOT NULL
    );
CREATE TABLE chrom_protocols (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        protein_seq TEXT DEFAULT '',
        column_name TEXT DEFAULT '',
        fingerprint TEXT DEFAULT '{}',
        created_at  TEXT NOT NULL
    );
CREATE TABLE chrom_runs (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id   INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id     INTEGER REFERENCES entries(id) ON DELETE SET NULL,
        protocol_id  INTEGER REFERENCES chrom_protocols(id) ON DELETE SET NULL,
        name         TEXT NOT NULL,
        source_name  TEXT DEFAULT '',
        protein_seq  TEXT DEFAULT '',
        settings     TEXT DEFAULT '{}',
        run          TEXT DEFAULT '{}',
        analysis     TEXT DEFAULT '{}',
        comparison   TEXT DEFAULT '{}',
        created_at   TEXT NOT NULL
    );
CREATE TABLE purif_workflows (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        entry_id    INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        protein_seq TEXT DEFAULT '',
        created_at  TEXT NOT NULL
    );
CREATE TABLE purif_steps (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        workflow_id        INTEGER NOT NULL REFERENCES purif_workflows(id) ON DELETE CASCADE,
        position           INTEGER NOT NULL DEFAULT 0,
        strategy_step      TEXT DEFAULT '',
        column_name        TEXT DEFAULT '',
        buffer             TEXT DEFAULT '',
        chrom_run_id       INTEGER REFERENCES chrom_runs(id) ON DELETE SET NULL,
        pool_id            INTEGER,
        volume_ml          REAL,
        protein_mg         REAL,
        specific_activity  REAL,
        sds_purity_pct     REAL,
        note               TEXT DEFAULT '',
        created_at         TEXT NOT NULL
    );
PRAGMA writable_schema=ON;
CREATE TABLE IF NOT EXISTS sqlite_sequence(name,seq);
DELETE FROM sqlite_sequence;
INSERT INTO sqlite_sequence VALUES('users',1);
INSERT INTO sqlite_sequence VALUES('projects',1);
INSERT INTO sqlite_sequence VALUES('entries',2);
INSERT INTO sqlite_sequence VALUES('planned_experiments',1);
INSERT INTO sqlite_sequence VALUES('cell_lines',1);
INSERT INTO sqlite_sequence VALUES('samples',1);
INSERT INTO sqlite_sequence VALUES('grid_boxes',1);
INSERT INTO sqlite_sequence VALUES('grids',4);
INSERT INTO sqlite_sequence VALUES('resources',1);
INSERT INTO sqlite_sequence VALUES('inbox_items',1);
INSERT INTO sqlite_sequence VALUES('protocols',1);
PRAGMA writable_schema=OFF;
COMMIT;
