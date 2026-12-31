# LaBook

![LaBook tour: all eight guided tours in one clip](assets/tours/trailer.gif)

Lab notebook and lab management for any science, as a desktop app or in the browser.
Your data stays on your own machine: no cloud, no sign-up. A few optional features do use the internet (AI
assistant, UniProt lookup); see [Privacy](explanation/privacy.md).

Track experiments, protocols, materials, and inventory in one place, whether
you're doing cryo-EM, chemistry, physics, or field biology.

New here? Start with [your first experiment](tutorials/first-experiment.md). For inventory, bookings and
several people see [Lab Management](guide/lab-management.md).

## What's inside

- **Experiments** — projects, entries, activities with per-discipline smart fields, activity templates, PDF export
- **Literature** — track papers per project, link them to experiments and activities
- **Protocols** — structured Materials list per protocol, Markdown steps, PDF/Markdown export, versioning & verification
- **Materials & Inventory** — shared lab inventory, order lists, gap analysis, camera barcode scanning (GS1-128 and EAN/UPC aware)
- **Calendar** — plan future experiments, convert them into real entries
- **Dashboard** — one-glance overview per project: today's plans, expiring samples, missing materials, recent compute jobs, search
- **Purification workflow** — lysis, a test after every step, release tests and a comparison with a reference purification that opens a test when a run deviates ([guide](guide/purification-workflow.md))
- **AI assistant** — optional, your own API key: look things up, explain a deviation, draft a protocol from a paper; it only proposes and you confirm ([guide](guide/ai-assistant.md))
- **Computational Record** — script/log/output upload, data/scripts/results locations, on any computational activity
- **Samples** — track physical samples (proteins, grids, plasmids, ...) separately from the digital record, with printable labels
- **Storage & Files** — see exactly where everything is saved on disk, and how much space it takes up, per project
- **Lab Calculators** — protein amount ↔ molarity, molarity/mass/volume, dilutions — built into the protocol editor
- **Several people, one computer** — each person has their own notebook and an optional PIN; the PIN keeps casual snoopers out but is not encryption, see [Accounts](installation.md#accounts)
- **Disciplines** — choose a science-neutral or structural-biology field-of-work pack at setup
- **Lab Memory & Provenance** — search entries, samples, grids and RELION jobs in one place; build a Methods draft and a provenance record from a RELION project
- **Mobile access** — scan a QR code in the sidebar to open LaBook on your phone over the same WiFi, with a tile start page and full-screen barcode scanning that also looks up unknown products ([guide](how-to/phone-scan.md))

[Download the desktop app](https://github.com/LUKASinScience/LaBook/releases/latest){ .md-button .md-button--primary }
[Getting Started](installation.md){ .md-button }

## How it works

Why things are built the way they are: [Data Model](explanation/data-model.md) · [Local vs LAN Mode](explanation/local-vs-lan.md) · [Privacy](explanation/privacy.md) · [Run Records](explanation/run-records.md)

## Quick start

```bash
cd LaBook   # the folder you cloned
bash start.sh
```

Then open [http://localhost:5173](http://localhost:5173). On Windows, or if you prefer an installer, see [Getting Started](installation.md). See [Getting Started](installation.md)
for first-time setup.

## License

LaBook is Apache-2.0 licensed — see [LICENSE](https://github.com/LUKASinScience/LaBook/blob/main/LICENSE).
