# Screenshots: what still needs to be taken

Put the images in `docs-site/docs/assets/screenshots/` (PNG, 1500x900), named exactly as below. Then replace the "screenshot missing" note in the pages with `![Alt](path)`, or run `python3 scripts/guide_screenshots.py` with Playwright.

**Rules:** invented demo data only, the user "Lukas" is fine. No real paths (`/Users/...`), cluster names, IPs, third-party PDFs or real sample names.

| File | What to show | Used in |
|---|---|---|
| `activity-modal-computational.png` | Activity picker with the "Computational" category visible. | guide/experiments-activities.md |
| `activity-modal-picker.png` | Activity picker (all categories) when adding an activity. | tutorials/first-experiment.md |
| `analysis.png` | Analysis tab of a project with several compute jobs (invented job names). | guide/computational-work.md, tutorials/purification-run.md |
| `dashboard.png` | Dashboard tab of a demo project: project name, key figures/cards, a few activities. Invented data only. | README.md, guide/computational-work.md, index.md, tutorials/first-experiment.md |
| `experiment.png` | Experiment tab with several activities. | README.md, tutorials/first-experiment.md |
| `follow-protocol.png` | A protocol in "Follow" view. Use only the example protocol Example_Protocol, no third-party PDF. | guide/experiments-activities.md, guide/protocols.md |
| `help-modal.png` | Help window (question-mark icon) open. | installation.md |
| `inventory-scan-button.png` | Inventory toolbar with the scan button and a few invented items. | guide/materials-inventory.md |
| `inventory-scan-fullscreen.png` | Full-screen scanner with the manual capture button; camera image neutral or empty. | guide/materials-inventory.md |
| `literature.png` | Literature tab with 2-3 public papers (title/DOI). | guide/literature.md |
| `login-screen.png` | Login screen with the name field and the data folder field. Show only the placeholder folder (e.g. ~/LaBook-Data), never a real path. | installation.md |
| `new-project-modal.png` | "New project" dialog with an invented name (e.g. "Demo project"). | installation.md, tutorials/first-experiment.md |
| `purification-workflow.png` | Purification workflow with a reference: one step with "significant deviation", one open required test, the "Release tests" block. Invented demo data. | guide/purification-workflow.md |
| `samples.png` | Samples tab with 2-3 invented samples. | guide/computational-work.md, tutorials/cryoem-project.md |
| `sidebar-qr-code.png` | Bottom of the sidebar with the QR code for phone access. Blur the address/IP. | installation.md |
| `storage-files.png` | Storage & Files browser. The path at the top must be a demo folder, not a real path. | README.md, guide/computational-work.md |
| `templates-modal.png` | Window with activity templates. | guide/experiments-activities.md |
| `tutorial-modal.png` | Tutorial window on first start. No cluster paths or host names visible. | installation.md |
