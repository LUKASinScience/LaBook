<p align="center">
  <img src="docs-site/docs/assets/labook-icon.png" width="96" height="96" alt="LaBook logo" />
</p>

<h1 align="center">LaBook</h1>

<p align="center">
  A local, browser-based lab notebook for any science.<br />
  Your data stays on your machine: no cloud, no sign-up.
</p>

<p align="center"><img src="docs-site/docs/assets/tours/teaser.gif" alt="LaBook in 17 seconds: experiments, protocols, cell culture, inventory, analysis and phone scanning" width="720" /></p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" /></a>
  <img alt="Version 0.6.3" src="https://img.shields.io/badge/version-0.6.3-informational.svg" />
  <a href="https://github.com/LUKASinScience/LaBook/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/LUKASinScience/LaBook/actions/workflows/tests.yml/badge.svg" /></a>
  <a href="https://lukasinscience.github.io/LaBook/"><img alt="Docs" src="https://img.shields.io/badge/docs-Zensical-blue.svg" /></a>
</p>

<p align="center">
  <a href="docs-site/docs/index.md"><b>Read the guide</b></a> ·
  <a href="https://lukasinscience.github.io/LaBook/">Online guide</a> ·
  <a href="docs-site/docs/changelog.md">Changelog</a>
</p>

---

## Features

| Area | What you get |
|------|--------------|
| **Lab** | Dashboard per project, experiments with entries and activities (per-discipline smart fields, templates, PDF export), Calendar (Month/Week, drag-to-reschedule, repeating plans, `.ics` feed), Timestamps & Logs, Inbox for quick capture, Literature per project, Lab Memory search, Files browser |
| **Wet lab** | Protocols (structured Materials list, Markdown steps, PDF/Markdown export, version-drift warning), Cell Lines (lineage, seeding/splitting/freeze-thaw events, mycoplasma tracking) |
| **Cryo-EM** | Grid storage (boxes, slots, screening status), Provenance record and Methods draft from a RELION project |
| **Inventory** | Materials with `.csv`/`.xlsx` import, order lists, camera barcode scanning, Samples with lineage and printable labels, Devices booking with conflict detection, optional [Shared Inventory](docs-site/docs/how-to/lab-share.md) on the LAN |
| **Computational** | Analysis (compute jobs, Cluster Log, RELION job import, chromatography for ÄKTA/UNICORN runs), Tools (protein calculators, UniProt lookup, optional AI assistant) |
| **Several people, one computer** | Each person gets their own notebook with their own optional PIN (the PIN keeps casual snoopers out; it is not encryption); the inventory is shared |
| **Integrity** | Entry status and SHA-256 sign-off (changes become detectable, *Verify*), `[[Entry title]]` links, one-click ZIP backup |
| **Disciplines** | Pick Generic or Structural Biology / Cryo-EM at setup; the activity types follow your field |

Details for every tab: [guide](docs-site/docs/index.md).

## Installation

Pick one way. The **desktop app** needs no Python or Node.js; **running from source** works on all three systems.

### Desktop app (macOS, Windows, Linux)

Download the installer for your system from the repository's *Releases* page (once a release is published). Each app bundles the Python backend and runs entirely on your machine. The installers are **not code-signed**, so each system shows a warning on first start:

| System | File | First start |
|--------|------|-------------|
| **macOS** (Apple Silicon or Intel) | `.dmg` | Drag LaBook to *Applications*. Right-click the app, then *Open*. If macOS says LaBook is "damaged", run `xattr -cr /Applications/LaBook.app` in Terminal (the app is not code-signed). |
| **Windows** 10/11 | `.msi` or `.exe` | Run the installer. If SmartScreen warns: *More info*, then *Run anyway*. |
| **Linux** (x64) | `.AppImage`, `.deb` or `.rpm` | AppImage: `chmod +x LaBook*.AppImage`, then run it. Deb/RPM: install with your package manager. |

Settings and data of the desktop app live in your user folder (macOS: `~/Library/Application Support/com.labook.app`). The builds come from `.github/workflows/desktop.yml`; only macOS (Apple Silicon) has been tried on a real machine so far.

**Tested on** (honest status; "untested" means nobody has tried it yet)

| Platform | Desktop app | From source |
|----------|-------------|-------------|
| macOS, Apple Silicon | tried on a real machine | tried on a real machine |
| macOS, Intel | untested (built by CI only) | untested |
| Windows 10/11 | untested (built by CI only) | untested (`start.ps1` too) |
| Linux (Ubuntu) | untested (built by CI only) | untested |

The backend tests also run in CI on Ubuntu and Windows (`.github/workflows/tests.yml`); a green run there says the tests pass, not that the app was used on that system.

### From source (browser)

Requirements: **Python 3.11+** and **Node.js 18+** (with npm). The first start installs the Python packages and needs internet once.

**macOS / Linux**

```bash
git clone https://github.com/LUKASinScience/LaBook.git
cd LaBook
bash start.sh
```

**Windows** (PowerShell; `start.sh` is not supported there. `.\start.ps1` does the steps below in one go, **untested on Windows**; if it fails, start both parts by hand)

```powershell
git clone https://github.com/LUKASinScience/LaBook.git
cd LaBook\backend
py -3 -m venv labook_env
.\labook_env\Scripts\pip install -r requirements.txt
.\labook_env\Scripts\python -m uvicorn main:app --port 8080
```

In a second PowerShell window:

```powershell
cd LaBook\frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The first start asks whether to **open an existing database** or **create a new one**, and lets you pick a [discipline pack](docs-site/docs/guide/disciplines.md). Python and Node.js can be installed with `brew install python node` (macOS), `sudo apt install python3 python3-venv nodejs npm` (Debian/Ubuntu) or `winget install Python.Python.3.12 OpenJS.NodeJS` (Windows). More in [Getting Started](docs-site/docs/installation.md).

Building the desktop app yourself, restoring a backup and phone scanning: see [Getting Started](docs-site/docs/installation.md), [Back Up Your Data](docs-site/docs/how-to/backup.md) and [Scan with Your Phone](docs-site/docs/how-to/phone-scan.md).

## Privacy

LaBook is local: entries, files, samples, logs and backups stay in the data
folder you chose. Other machines get "Not Found" unless you turn on phone
scanning or Shared Inventory. Two features can send data over the internet:

- **UniProt lookup** (Tools tab) sends the ID you look up to `rest.uniprot.org`.
- **AI assistant** (optional): only if you enter an API key; your messages and
  the entries it reads go to the Anthropic API.

The PIN is a convenience lock, and databases and backups are not encrypted.
Full details: [Privacy](docs-site/docs/explanation/privacy.md) and
[Local vs LAN Mode](docs-site/docs/explanation/local-vs-lan.md).

## Documentation

The guide lives in [`docs-site/`](docs-site/docs/index.md) and is built with
[Zensical](https://zensical.org). Online: <https://lukasinscience.github.io/LaBook/>.
Build it locally (Python 3.10+):

```bash
cd docs-site
python3 -m venv .venv && source .venv/bin/activate
pip install zensical
zensical serve
```

## Technology stack

| Layer | Technology |
|-------|-----------|
| Backend | Python, FastAPI, uvicorn |
| Database | SQLite |
| PDF | ReportLab |
| Frontend | React, Vite |
| Desktop | Tauri |
| Guide | [Zensical](https://zensical.org) |

## Security, contributing, license

- Security: [SECURITY.md](SECURITY.md) (report privately via the GitHub Security tab)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)
- License: Apache License 2.0, see [LICENSE](LICENSE); citation: [CITATION.cff](CITATION.cff)
- Third-party licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## Author

Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.

---

*Disclaimer: the calculators and example protocols are not validated; check results against your own lab's methods. LaBook is not GLP/GMP software, and the SHA-256 sign-off only detects later changes, it is not a qualified signature. Provided as is (Apache-2.0, sections 7 and 8). Product names (Cytiva, Thermo Fisher, ÄKTA and others) belong to their owners; LaBook is not affiliated with or endorsed by them.*
