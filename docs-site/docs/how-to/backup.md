# Back Up Your Data

LaBook can write one ZIP file with all of your data.

## Make a backup

- **Dashboard:** click **Back up now** in the backup row.
- **Sidebar:** click **Back up all data (ZIP → Downloads)**.

LaBook shows the saved path in a message. The file is called
`LaBook-backup-YYYY-MM-DD_HHMM.zip` and is written to your `Downloads` folder.

## What is in the ZIP

- The LaBook configuration file (`labook.config.json`), if it exists.
- For every user known to this install, that user's whole data folder,
  stored under the user's name.

Database files (`.db`) are copied with SQLite's backup function, so a backup
taken while you are saving does not produce a half-written database.

## Check when you last backed up

The Dashboard backup row reads **Last backup today**, **Last backup N days
ago** or **No backup yet**. It is based on the newest
`LaBook-backup-*.zip` in `Downloads`, and turns amber after more than 7 days.

## Restore

Choose **Restore from backup…** in the sidebar and pick a LaBook backup ZIP.

1. LaBook first checks the ZIP and shows which users it contains. Nothing changes yet.
2. After you confirm, LaBook saves a safety backup of your current data to `Downloads` (`…-before-restore.zip`).
3. It unpacks the backup next to your data and swaps the folders. The replaced folders stay as `<folder>.before-restore-<time>`, and if anything fails, nothing is changed.
4. You are signed out and sign in again.

The backup includes the shared-inventory database (`lab.db`) next to every user's data. On Windows, restoring can fail while a database file is still open; close other LaBook windows first.
