# Changelog

## v0.8.2

- Phone: start page with tiles for notes and logs, inbox, protocols, purification and materials; the first-start tour and the other areas are not shown on small screens; at most three buttons per row
- Phone access: the QR code uses the Wi-Fi address (not the VPN address); optional secure mode where the phone talks only to LaBook's own server; saving and signing in work again through the phone link
- Barcode scan: also finds items by catalog number and suggests a name for unknown products from public databases (UPCitemdb, Open Food Facts; only the barcode number is sent)

## v0.8.1

- Purification: the steps and tests are listed above the **New step** form, so the results stay in view
- Assistant: the tool calls under an answer are collapsed; click one to see what it looked up
- Guides for the purification workflow and the AI assistant rewritten in plain language, with screenshots and a longer tour

## v0.8.0

- AI assistant: reads experiments, papers, protocols, samples, inventory, chromatography runs and purification workflows; explains deviations; drafts a protocol from a paper (asks which procedure first, lists what the paper does not state, saved as an unverified draft after you confirm). It cannot enter results, sign off, lock or delete; every change is a proposal you confirm ([guide](guide/ai-assistant.md))
- Papers: optional **Methods text**, stored with the paper
- Accessibility: every form field is tied to its label, dialogs announce themselves and keep the keyboard focus inside, focus returns to the button that opened them, and clickable rows work with Enter and Space
- Chromatography: chart legend, Run B shares the scale and the x-range, `;` and tab files with decimal commas are read, text columns are preselected as fraction names, server errors show their real reason
- Fixes: a failed write no longer locks the database until restart; huge ids, unknown users, NaN and infinite numbers, over-long file names, bad inventory CSV files and repeat dates give a clear error instead of a crash; a run cannot be added to a signed-off entry; the vault no longer overwrites a file with the same name; user names that differ only in case are refused
- New Wet lab → Purification tab; the workflow moved there from Chromatography
- Cell Lysis activity (French press, sonication, freeze-thaw, bead beating, homogenizers, osmotic shock, detergent, enzymatic and more, with parameters) and a lysis method on the purification workflow, compared with the reference
- Purification workflow: tests after every step (SDS-PAGE, Western blot, DLS, melting curve) with limits, results and attached files, plus release tests (activity, sterility, endotoxin) on the last step
- Reference purification: a finished workflow can be the reference; new workflows start from it, each run is compared with the reference run, and a deviation opens the matching test
- A workflow can be saved as a protocol (Wet lab → Protocols) and exported from there as PDF or Markdown
- A protocol saved from a workflow can be the reference for new workflows, independent of the original runs
- Chromatography: runs load from Excel (`.xlsx`) and UTF-16 text exports; optional peak table from the instrument software is compared with LaBook's own peaks; hand-picked integration window; A260/A280 curve; PNG, SVG and CSV export
- Chromatography: assign the columns of any CSV or Excel table yourself
- Chromatography: compare with a second run (overlay, shift, align peaks, B/A area), choose smoothing method (Savitzky-Golay, moving average, median, Gaussian), window and baseline
- Fix: a broad noisy peak was reported as several peaks
- Fix: a signed-off entry showed "database busy" instead of "entry is locked"; activity fields in the Markdown export
- Skipping a test needs a reason, stored with name and time; attached files are checked against their upload hash

## v0.7.0

- Provenance tab: open run record files from ScriptOS, reliontree and CryoSTAR-Base and save one as an entry
- Fixes: long notes in the PDF export, broken characters in entries, wrong value types in records
- Guide: screenshots, chapters follow the areas of the app, new pages for Dashboard, Inbox, Files, Grids and lab management

## v0.6.3

- The sidebar and the login screen show the name "LaBook" next to the icon, so it stays readable at any size
- Tours: the Wet lab tour ends with Activity templates, the Phone tour has four steps (the Inbox is part of the notebook step), and the RELION step points at the New Analysis button
- New guide media: a 17-second teaser on the README and an all-tours clip on the guide start page, plus one clip per tour (Lab, Wet lab and Cryo-EM are new), recorded at twice the resolution
- `scripts/record_tours.py` records the tour frames for these clips
- Small updates and fixes

## v0.6.2

- Esc now closes every dialog, not only some
- Fixed error messages in the background when no project is selected yet (Inbox and Devices)
- Accessibility: all dialog close buttons, the search fields and the Tools inputs have names; notifications are announced by screen readers; the tour dialog is marked modal
- Guide: the backup page now correctly says the shared-inventory database is included; corrected the Tools, Lab Memory, Provenance, first-experiment, phone QR and Tutorial descriptions; added Stocks; removed internal notes

## v0.6.1

- The Tutorial button now opens a tour overview with eight guided tours, grouped by area: *Getting started*, *Lab*, *Wet lab* (protocols and templates), *Cell culture setup*, *Cryo-EM*, *Inventory*, *Analysis* and *Phone*
- Every tour ends with an "All tours" button that returns to the overview
- The tour card moves above its target when the target is low on the screen
- Desktop app: links that open in a new tab (the Guides on the dashboard, GitHub and others) now open in your system browser; before, they did nothing
- The dashboard Guides list includes RELION-Tree

## v0.6.0

- The real app icon now appears in the sidebar, on the login screen and as the browser tab icon
- Guided tours: *Getting started*, *Cell culture setup*, *Phone* (scanner, protocol at the bench, notebook, inbox), *Inventory* and *Analysis*, started from the Tutorial window; Esc closes a tour and Tab stays inside it
- Layout fixes: the tab bar no longer collapses into a tall list on narrow windows, the calendar fits its column, the stock table keeps readable names, the Devices panel has headings and labels, the insert bar wraps on phones
- Accessibility: icon buttons have names, the project colour picker works with the keyboard, time fields have labels, Esc closes Help and Tutorial, better text contrast on the login card
- The Tutorial window shows the app version, links to the issue tracker and describes the optional online features accurately
- Tutorial is reachable from the phone menu; clearer hint on the phone when no experiment is selected

## v0.5.0

- Desktop installers for macOS (Apple Silicon and Intel), Windows and Linux (AppImage, deb, rpm); the Linux and Windows builds are new and not yet tried on real machines
- Data safety: fixed several cases that lost or mixed up data (users sharing project numbers, deleting entries that other records point to, same-name attachments, saving over a newer version, locked entries, backup now includes the shared inventory and no longer contains API keys)
- Security: the local server checks the request host and origin, the desktop app protects its local API with a per-run token, the page has a content security policy, protocol text is escaped, PDF text and user names are validated, restore only writes inside the app's own folders
- AI assistant: it only writes after you click *Allow*; only Claude (Anthropic) is offered, because the other providers were never implemented
- Inventory import accepts semicolon CSV and decimal commas and keeps barcodes and notes
- Dates use your local day instead of UTC
- Fonts are bundled, so the app no longer contacts Google Fonts
- Privacy page lists exactly which optional features use the internet
- Added `SECURITY.md`, `CONTRIBUTING.md` and `THIRD_PARTY_NOTICES.md`

## v0.3.0 to v0.4.0

These versions were not recorded here. Their changes are part of v0.5.0 and later.

## v0.2.0

- Chromatography tool — read ÄKTA/UNICORN runs, find and assess peaks, compare new runs with a reference protocol; linked to the protein calculators
- Lab Memory — one search over entries, samples, grids and RELION jobs (local, offline)
- Provenance — provenance record and Methods draft from a RELION project, with target-job selection and JSON export
- New start: "Open an existing database" or "Create a new database", profiles for every database, and a folder picker
  with shortcuts for drives and a path field
- Login: profiles whose database file is gone are shown as "file not found" and can be removed; nothing is created silently
- Tutorial: new sections for the start screen, Lab Memory and Provenance
- Fix: Inbox note field collapsed to a sliver in the flex layout
- Fix: toast messages were unstyled and squeezed the page
- Fix: `start.sh` no longer depends on the location of the Python environment, and stops if the backend does not start
- Fix: the updated UI could be hidden behind a cached `index.html` in the desktop app
- Desktop app: asset compression is off, so the Brotli dictionary is no longer embedded in the binary

## Previous changes (before v0.2.0)

- Cell Lines — dedicated tab for identity, lineage, seeding/splitting/
  freeze-thaw events with per-instrument cell-counter fields, mycoplasma
  tracking, and protocol/calendar linkage
- Sample lineage — "Derived from" on Samples for basic sample genealogy
- Cluster Log — node registry and run history (tool, node, status, exit
  info) inside Analysis, filterable by node/status for debugging recurring
  node failures
- Calendar — Month/Week toggle, drag-to-reschedule, "repeat every N days"
  for periodic plans, overdue highlighting, and a `.ics` subscribe link for
  Google/Outlook/Apple Calendar
- Protocol version-drift warning — a logged entry keeps the protocol
  version it actually followed and flags it if the protocol has since
  been updated
- Shared lab Inventory — `.csv` export, `.csv` alongside `.xlsx` import
- Mobile access on the same WiFi — HTTPS dev server, LAN address printed by
  `start.sh`, and a QR code in the sidebar for one-tap connect from a phone
- Responsive mobile layout — slide-in sidebar/experiment-list drawers,
  full-screen barcode scanner, comfortable touch targets
- Barcode scanning for Inventory — full-screen camera scan (phone/webcam) or
  USB handheld scanner, GS1-128 and EAN/UPC aware (Thermo Fisher, Cytiva,
  Promega, ...), plus a manual Capture fallback for tricky lighting/angles
- Dashboard — default landing tab per project: today's plans, expiring
  samples, missing materials, recent compute jobs, in-project search
- Computational Record — script/log/output upload plus Data/Scripts/Results
  Location fields on any activity with a Command field
- Samples registry — track physical samples with storage location, status,
  expiry, and printable labels
- Storage & Files browser — see the on-disk folder layout, per-project vault
  size, search and upload files directly
- Lucide icons replace all emoji throughout the app
- Discipline packs — Generic and Structural Biology / Cryo-EM, chosen at
  registration
- Lab Calculators built into the protocol editor (protein/molarity, molarity/
  mass/volume, dilution)
- Protocol Materials as a structured list per protocol, with Markdown export
  as a table
- Calendar — plan experiments, convert to real entries
- Shared lab Inventory with `.xlsx` import
- Fix: `login()` now re-runs the database schema migration for existing users

## v0.1

- Initial release — projects, experiments, activities, protocols, literature,
  PDF export
