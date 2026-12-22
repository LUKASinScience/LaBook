# Computational Work & Samples

![Analysis tab](../assets/screenshots/analysis.png)

## Dashboard

Opening a project lands you on the **Dashboard** — a one-glance overview
instead of clicking through every tab:

- Today's planned experiments
- Samples expiring within 7 days
- Missing materials (from the [Order List](materials-inventory.md))
- Recent compute jobs
- A search box across this project's experiments, protocols, and samples —
  click a result to jump straight to it

## Computational Record

Any activity type with a **Command** field (Compute Job, Data Analysis,
AlphaFold, ChimeraX, Relion 5, WarpTools, ...) gets a **Computational
Record** card in its activity form. It captures everything about a
computational step in one place:

- A narrative — what you did, in plain text
- Upload the submission script, log, and any output files directly onto the
  activity — dedup'd on disk (uploading the same bytes twice never doubles
  your storage)
- **Data / Scripts / Results Location** — free-text fields with
  autocomplete from your own history, so "where did I save this" has an
  answer next to the activity itself
- The command itself

Activity-type picker buttons show a small monitor icon for any type that
has a Computational Record.

## Analysis tab

The **Analysis** tab is a project-wide, cross-experiment view of every
computational activity — not just ones literally typed "Compute Job", any
activity with a Command field (AlphaFold, ChimeraX, WarpTools, ...):

- **Compute Jobs table** — Job Name/Tool/Status/etc. across the whole
  project, with Script/Log/Output upload buttons on each row (no need to
  reopen the activity), a Protocol column (links back to the protocol a
  job followed) and an Input column (chains one job's output into
  another's input, for provenance).
- **"+ New Analysis"** starts a new computational activity directly from
  here — pick or create the target experiment inline, no need to leave
  the tab first.
- **Edit** on any row opens it pre-filled — editing an existing activity
  jumps straight to its fields, skipping the full activity-type picker.
- Each row's figures/files section (chevron toggle) shows that specific
  analysis's own images and data files, with **Upload new** or
  **Attach existing** (link a file already uploaded elsewhere in the
  project to this specific analysis, after the fact).
- **Figures & Data** sub-tab — a whole-project gallery of every image/data
  file, with its own upload button, plus a "Scripts & Logs" list of every
  bundled file project-wide. CSV output files (e.g. from ChopChopMF's
  Investigator) get an inline **Preview** — rendered as a table, not just
  a download link.

![Analysis tour: analysis, chromatography, tools](../assets/tours/analysis.gif)

## Cluster Log

A sub-tab inside **Analysis**, for debugging recurring compute-node
problems rather than just recording that a job ran:

- **Nodes** — register the nodes you actually use (e.g. `gpu-a`) with an
  optional label for partition/specs. There's no built-in hardware list;
  you type in your own, and it takes under a minute.
- **Runs** — log a run with tool/script name, node, start/finish time,
  status (running / success / failed / timeout), and exit info (error
  message or exit code).
- **Filter by node or status** to spot a node with a disproportionate
  failure rate — the actual debugging payoff, matching how you'd query
  Slurm's `sacct` by node in practice.

## Samples

The **Samples** tab tracks physical samples — proteins, grids, plasmids,
cell lines, anything you can put in a freezer or a box — separately from
the digital record of an experiment:

- Name, type, storage location (autocomplete), status (available / used up
  / discarded)
- Optional link back to the experiment that produced it
- **Derived from** — link a sample back to the sample it was made from
  (e.g. a concentrated fraction from a raw eluate); shows as a "Derived
  from" column in the table, for basic sample genealogy without a full
  lineage graph
- Optional expiry date — samples expiring within 7 days surface on the
  Dashboard automatically
- **Print label** — a clean, print-only label (name, ID, type, storage
  location, date) for physically labeling tubes/boxes

For cell lines specifically, see the dedicated [Cell Lines](cell-lines.md)
tab — it tracks passage history, media, and mycoplasma status, which a
generic sample record doesn't.

## Storage & Files

Click **Files** in the tab bar (or the folder icon in the top bar) to open
**Storage & Files** — this answers "where is everything actually saved on
disk":

- Your data root folder, and what lives in it (`{username}.db`,
  `vaults/{project}/`, `protocols/`)
- This project's total vault size, computed from real files on disk
  (uploaded files are content-addressed and deduplicated, so the same
  file uploaded twice only takes up space once)
- **Vaults** — every project starts with one Default vault; add more
  named vaults (rename/delete non-default ones) to organize files beyond
  what's tied to a specific analysis. Each vault has its own general
  **Upload**/file list, independent of the Compute-Job pipeline below.
- Every script/log/output bundled onto a computational activity project-
  wide, searchable by name — read-only here; upload them from the
  **Analysis** tab (either a specific job's row, or Figures & Data) or
  from the activity's own Computational Record, not from this browser.
