<p align="center">
  <img src="docs-site/docs/assets/labook-icon.png" width="96" height="96" alt="LaBook logo" />
</p>

<h1 align="center">LaBook</h1>

<p align="center">
  Lab notebook and lab management for any science, as a desktop app or in the browser.<br />
  Your data stays on your machine: no cloud, no sign-up.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" /></a>
  <img alt="Version 0.8.2" src="https://img.shields.io/badge/version-0.8.2-informational.svg" />
  <a href="https://github.com/LUKASinScience/LaBook/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/LUKASinScience/LaBook/actions/workflows/tests.yml/badge.svg" /></a>
  <a href="https://lukasinscience.github.io/LaBook/"><img alt="Docs" src="https://img.shields.io/badge/docs-Zensical-blue.svg" /></a>
</p>

<p align="center">
  <a href="https://lukasinscience.github.io/LaBook/"><img src="https://img.shields.io/badge/%F0%9F%93%96_Open_the_guide-2563eb?style=for-the-badge" alt="Open the guide" /></a>
  <a href="https://github.com/LUKASinScience/LaBook/releases/latest"><img src="https://img.shields.io/badge/%E2%AC%87_Download_the_app-059669?style=for-the-badge" alt="Download the app" /></a>
</p>
<p align="center">macOS · Windows · Linux · <a href="#installation">run from source</a> · <a href="docs-site/docs/changelog.md">changelog</a></p>

<p align="center"><img src="docs-site/docs/assets/tours/teaser.gif" alt="LaBook in 41 seconds: experiments, protocols, cell culture, inventory, analysis and phone scanning, then the purification workflow step by step and the AI assistant" width="720" /></p>

> **New in 0.8.2: Phone scanner.** Open LaBook on your phone over the same WiFi (QR code in the sidebar). The phone shows a tile overview with Timestamps, Inbox, Protocols, Purification and Materials, and a full-screen barcode scanner. A scanned code is matched against your inventory (barcode or catalog number) and, if unknown, looked up online; only the number is sent. [Read the guide](docs-site/docs/how-to/phone-scan.md)
>
> **New in 0.8: Purification workflow.** Keep all steps of one protein purification in one place, with a test after each step (for example a gel). LaBook compares every new run with an earlier one that went well, and opens the matching test when something looks different. You can save the workflow as a protocol. [Read the guide](docs-site/docs/guide/purification-workflow.md)
>
> **New in 0.8: AI assistant** (optional, needs your own Anthropic API key). Ask questions about your own notebook, let it explain why a run deviates, or turn a paper's methods text into a protocol draft. It only makes suggestions: nothing is saved until you click Allow, and it cannot enter results, sign off or delete. [Read the guide](docs-site/docs/guide/ai-assistant.md)

| <img src="docs-site/docs/assets/screenshots/dashboard.png" alt="Dashboard" /> | <img src="docs-site/docs/assets/screenshots/experiment.png" alt="Experiment with activities" /> |
|:---:|:---:|
| Dashboard | Experiments |
| <img src="docs-site/docs/assets/screenshots/calendar.png" alt="Calendar" /> | <img src="docs-site/docs/assets/screenshots/samples.png" alt="Samples" /> |
| Calendar | Samples and storage |
| <img src="docs-site/docs/assets/screenshots/purification.png" alt="Purification workflow with reference comparison" /> | <img src="docs-site/docs/assets/screenshots/assistant.png" alt="AI assistant proposing a protocol draft" /> |
| Purification workflow | AI assistant |
| <img src="docs-site/docs/assets/screenshots/phone-home.png" alt="Phone start page with tiles" width="220" /> | <img src="docs-site/docs/assets/screenshots/materials.png" alt="Materials and inventory" /> |
| Phone start page | Materials and inventory |

---

## What you get

- **A notebook that fits your field:** experiments and activities with smart fields, protocols, calendar, literature, PDF export
- **Lab management:** materials and order lists, stock solutions, samples, device booking, cell lines, cryo-EM grids
- **Purification workflow** (Wet lab → Purification): lysis method, tests after every step (SDS-PAGE, Western blot, DLS, melting curve), release tests (activity, sterility, endotoxin), each run compared with a reference purification that opens a test when it deviates, and the whole workflow saved as a protocol with PDF/Markdown export ([guide](docs-site/docs/guide/purification-workflow.md))
- **AI assistant** (optional): look things up, explain deviations, draft a protocol from a paper; it only proposes, you confirm ([guide](docs-site/docs/guide/ai-assistant.md))
- **Phone scanner:** scan a QR code in the sidebar, then use tiles for Timestamps, Inbox, Protocols, Purification and Materials, and scan barcodes with the phone camera; unknown codes are looked up online ([guide](docs-site/docs/how-to/phone-scan.md))
- **Computational record:** compute jobs, RELION import, chromatography, Methods draft from a RELION project
- **For several people:** own notebook and optional PIN per person, shared inventory on the LAN
- **Yours:** plain SQLite on your machine, one-click ZIP backup, SHA-256 sign-off

## Installation

**Desktop app:** get the file for your system from the [latest release](https://github.com/LUKASinScience/LaBook/releases/latest) (`.dmg`, `.msi`/`.exe`, `.AppImage`/`.deb`/`.rpm`). No Python or Node.js needed. The app is **not code-signed**, so your system warns on first start.

**From source** (Python 3.11+, Node.js 18+):

```bash
git clone https://github.com/LUKASinScience/LaBook.git
cd LaBook
bash start.sh
```

<details>
<summary><b>First start of the desktop app, and what has been tested</b></summary>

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

</details>

<details>
<summary><b>From source on Windows, and more detail</b></summary>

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

</details>

<details>
<summary><b>All features by area</b></summary>

| Area | What you get |
|------|--------------|
| **Lab** | Dashboard per project, experiments with entries and activities (per-discipline smart fields, templates, PDF export), Calendar (Month/Week, drag-to-reschedule, repeating plans, `.ics` feed), Timestamps & Logs, Inbox for quick capture, Literature per project, Lab Memory search, Files browser |
| **Wet lab** | Protocols (structured Materials list, Markdown steps, PDF/Markdown export, version-drift warning), Cell Lines (lineage, seeding/splitting/freeze-thaw events, mycoplasma tracking), Purification (lysis, tests per step, reference comparison) |
| **Cryo-EM** | Grid storage (boxes, slots, screening status), Provenance record and Methods draft from a RELION project |
| **Inventory** | Materials with `.csv`/`.xlsx` import, order lists, camera barcode scanning, Samples with lineage and printable labels, Devices booking with conflict detection, optional [Shared Inventory](docs-site/docs/how-to/lab-share.md) on the LAN |
| **Purification** | Purification workflow: lysis method, steps with purification table, tests per step with limits and attached files, release tests, reference purification with early deviation warning, save as protocol ([guide](docs-site/docs/guide/purification-workflow.md)) |
| **Computational** | Analysis (compute jobs, Cluster Log, RELION job import, chromatography for ÄKTA/UNICORN runs), Tools (protein calculators, UniProt lookup, optional AI assistant) |
| **Several people, one computer** | Each person gets their own notebook with their own optional PIN (the PIN keeps casual snoopers out; it is not encryption); the inventory is shared |
| **Integrity** | Entry status and SHA-256 sign-off (changes become detectable, *Verify*), `[[Entry title]]` links, one-click ZIP backup |
| **Disciplines** | Pick Generic or Structural Biology / Cryo-EM at setup; the activity types follow your field |


</details>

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

## Security, contributing, license

- Security: [SECURITY.md](SECURITY.md) (report privately via the GitHub Security tab)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)
- License: Apache License 2.0, see [LICENSE](LICENSE); citation: [CITATION.cff](CITATION.cff)
- Third-party licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## Author

Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.

---

*Disclaimer: the calculators and example protocols are not validated; check results against your own lab's methods. LaBook is not GLP/GMP software, and the SHA-256 sign-off only detects later changes, it is not a qualified signature. Provided as is (Apache-2.0, sections 7 and 8). Product names (Cytiva, Thermo Fisher, ÄKTA and others) belong to their owners; LaBook is not affiliated with or endorsed by them.*
