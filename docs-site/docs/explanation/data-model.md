# Data Model

LaBook stores each user's data in one SQLite database file, named after the
user, in that user's data folder. Uploaded files are stored next to it.

```mermaid
erDiagram
    PROJECT ||--o{ EXPERIMENT : contains
    EXPERIMENT ||--o{ ACTIVITY : "has (stored inside)"
    PROJECT ||--o{ SAMPLE : tracks
    EXPERIMENT }o--o{ PROTOCOL : "links to"
    EXPERIMENT ||--o{ CLUSTER_RUN : "optional link"
    EXPERIMENT ||--o{ CHROM_RUN : "optional link"
    EXPERIMENT |o--o{ SAMPLE : "source of"
```

## How to read it

- **Project** holds experiments, samples, planned experiments, bench-log
  entries, inbox items, devices and bookings, cell lines and more.
- **Experiment** (an *entry* in the database) has a title, date, notes, and
  lists of linked protocols and papers.
- **Activity** is not a table. Activities are a JSON list inside the
  experiment, which is why moving one between experiments also moves its
  files.
- **Sample** has a name, type, storage location, status and an optional parent
  sample (lineage). It can point to the experiment it came from.
- **Protocol** belongs to the user, not to one project.
- **Run:** a processing job (cluster run) or a chromatography run can be tied
  to an experiment.

Inventory and stock solutions live in a separate lab database
(`lab.db`), which is what [Shared Inventory](../how-to/lab-share.md) shares.

## Note

The diagram shows the main relations only; not every table is drawn.
