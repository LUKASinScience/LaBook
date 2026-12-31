# LaBook

**Lab notebook and lab management for any science, as a desktop app or in the browser. Your data stays on your machine.**

[Download the desktop app](https://github.com/LUKASinScience/LaBook/releases/latest){ .md-button .md-button--primary }
[Your first experiment](tutorials/first-experiment.md){ .md-button }
[Getting Started](installation.md){ .md-button }

![LaBook tour: all eight guided tours in one clip](assets/tours/trailer.gif)

## Why LaBook

- **Yours.** Plain SQLite on your own computer: no cloud, no sign-up, one-click ZIP backup. A few optional features use the internet, see [Privacy](explanation/privacy.md).
- **Fits your field.** Choose a science-neutral or structural-biology pack at setup; activities get smart fields for your discipline.
- **Catches problems early.** The [purification workflow](guide/purification-workflow.md) compares every run with a good one and opens the test that looks different.
- **Works at the bench.** Scan a QR code and use LaBook on your phone: [tile start page and barcode scanner](how-to/phone-scan.md).
- **An assistant that only proposes.** Optional, with your own API key: it explains and drafts, and nothing is saved until you confirm ([guide](guide/ai-assistant.md)).

## See it

<div class="grid cards" markdown>

-   ![Dashboard](assets/screenshots/dashboard.png)

    **Notebook and dashboard**: experiments, calendar and a one-glance overview per project. [Dashboard](guide/dashboard.md)

-   ![Purification workflow](assets/screenshots/purification.png)

    **Wet lab**: protocols, cell lines, chromatography and the purification workflow. [Purification](guide/purification-workflow.md)

-   ![Materials](assets/screenshots/materials.png)

    **Inventory**: materials, order lists, samples with labels, device booking. [Materials & Inventory](guide/materials-inventory.md)

-   ![Phone start page](assets/screenshots/phone-home.png){ width="200" }

    **On your phone**: tile start page and a full-screen barcode scanner. [Scan with your phone](how-to/phone-scan.md)

-   ![Grids](assets/screenshots/grids.png)

    **Cryo-EM**: grids, RELION import, Methods draft and provenance. [Grids](guide/grids.md)

-   ![AI assistant](assets/screenshots/assistant.png)

    **AI assistant**: look things up, explain a deviation, draft a protocol from a paper. [AI Assistant](guide/ai-assistant.md)

</div>

## Start here

<div class="grid cards" markdown>

-   **Learn by doing**

    [First Experiment](tutorials/first-experiment.md) · [Purification Run](tutorials/purification-run.md) · [Cryo-EM Project](tutorials/cryoem-project.md)

-   **Get things done**

    [Back up](how-to/backup.md) · [Share inventory on the LAN](how-to/lab-share.md) · [Plan activities](how-to/planning-activities.md) · [Export](how-to/export.md)

-   **How it works**

    [Data Model](explanation/data-model.md) · [Local vs LAN](explanation/local-vs-lan.md) · [Privacy](explanation/privacy.md) · [Run Records](explanation/run-records.md)

</div>

## All features

Experiments, literature, protocols, materials and inventory (GS1-128 and EAN/UPC aware), calendar, dashboard, purification workflow, AI assistant, computational record, samples, storage and files, lab calculators, several people on one computer (optional PIN, see [Accounts](installation.md#accounts)), disciplines, and [Lab Memory & Provenance](guide/lab-memory-provenance.md). The full list is in the navigation on the left.

## Quick start

```bash
cd LaBook   # the folder you cloned
bash start.sh
```

Then open [http://localhost:5173](http://localhost:5173). On Windows, or if you prefer an installer, see [Getting Started](installation.md).

## License

LaBook is Apache-2.0 licensed, see [LICENSE](https://github.com/LUKASinScience/LaBook/blob/main/LICENSE).
