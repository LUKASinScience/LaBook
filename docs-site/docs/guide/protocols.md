# Protocols

![Protocol list](../assets/screenshots/protocols.png)

![Wet lab tour: protocols, follow a protocol, activity templates](../assets/tours/wet-lab.gif)

Protocols live per-user, independent of any single experiment. **+ New**
creates one from scratch; **Upload** brings in an existing `.md`/`.pdf`
file directly.

- **Interactive (.md)** — Markdown steps, rendered with headings, lists, and
  tables in the viewer
- **Reference (.pdf)** — uploaded PDF, viewed inline

Each protocol card can be collapsed/expanded, exported back to `.md`,
edited, or deleted. A **verified** badge shows when someone has signed off
on it (verified by / date / note, set in the editor), and a **used in ×N**
backlink shows every experiment currently following it.

## Materials

Every protocol has a structured **Materials** list — name, vendor, catalog
number, size, quantity, storage, and notes per item. Add rows with **+ Add
material** in the protocol editor. This list feeds the [Order List](materials-inventory.md)
and is rendered as a table when you export the protocol as Markdown.

## Lab Calculators

Click **Calculators** above the Markdown editor to open a side-by-side
calculator panel while you write:

- **Protein Amount ↔ Molarity** — `molarity(µM) = (amount(µg) / MW(kDa)) / volume(µl) × 1000`
- **Molarity / Mass / Volume** — solve for any one given the other two
- **Dilution (C1V1 = C2V2)** — solve for any of the four variables

## Sync from a folder

Drop `.md`/`.pdf` files into your protocols folder, then click **Sync
folder** to import them without leaving the browser. A banner in the
protocols list offers a downloadable `protocol_template.md` to start from.

## Following a protocol from an experiment

Linking a protocol to an experiment (**+ Follow protocol**, see
[Experiments & Activities](experiments-activities.md#following-a-protocol))
records more than just the link — date used, which steps you followed,
whether it was reproducible, deviations, and notes, all shown alongside the
experiment's activities.

### When a protocol changes after you've logged it

The version badge on a logged experiment shows the version you actually
followed at link time — not the protocol's current version. If you later
bump the protocol's version number, past entries keep showing what they
really followed, and a small warning ("Protocol updated since this was
logged") appears if the two have diverged, so old and new stay
distinguishable instead of silently looking the same.
