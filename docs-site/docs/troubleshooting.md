# Troubleshooting

**Port already in use:**
```bash
pkill -f uvicorn; pkill -f vite
```

**Old UI showing after update:**
```bash
rm -rf ~/LaBook/frontend/node_modules/.vite
```

**DB locked error:**
```bash
pkill -f uvicorn
# then restart
```

**Python version error (pydantic):**
Make sure Python ≥ 3.11 is used. Check with `python3 --version`. On macOS with
multiple Pythons, you may need to explicitly call `python3.11` or `python3.12`.

**npm not found (macOS):**
```bash
brew install node
```

**Schema out of date after updating (missing table/column errors):**
Log out and back in — `login()` re-runs the database migration for existing
users automatically.

**A profile on the login screen says "file not found":**
The database file was moved, renamed or sits on a drive that is not connected. Reconnect the drive, or press **×** to remove
the profile from the list (the file is never touched) and use **+ Open another database** to pick the file again.

**"LaBook backend not reachable" in the folder picker:**
The backend is not running. Quit and start LaBook again (`bash start.sh` or the app). If `start.sh` stops with
"Backend failed to start", read the error printed above that line.

**The folder picker says "No permission" (macOS):**
Allow LaBook under System Settings → Privacy & Security → Files and Folders (or Full Disk Access) and try again.
