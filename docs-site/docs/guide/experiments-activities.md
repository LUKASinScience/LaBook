# Experiments & Activities

![An experiment with two activities](../assets/screenshots/experiment.png)

![Lab tour: dashboard, experiment, calendar, logs, inbox, literature, memory, files](../assets/tours/lab.gif)

An experiment (entry) holds metadata (title, date, experiment ID, people,
supervisor, storage path, software, notes) plus a list of **activities** —
one per step of the work.

## The Insert bar

At the bottom of every experiment, quick-add buttons for the most common
things you'll want to do next:

- **File** — attach a file to the experiment
- **Activity** — add a new activity
- **Templates** — open the Templates panel (below)
- **Import .db** — import activities from another `.db` file
- **Path** / **Notes** — jump straight to those fields in Edit

## Adding an activity

**+ Add** opens the activity picker, grouped by category (from your active
[discipline pack](disciplines.md)) — pick a type, then fill in its fields.
Every text field is a **SmartField**: it remembers what you typed before
(per field, stored locally) and suggests it next time, so units and naming
stay consistent without retyping.

Reorder activities with the ↑/↓ buttons, or delete one with the × on its
header. Any activity type with a **Command** field gets a
[Computational Record](computational-work.md#computational-record) card
automatically.

## Templates

Rather than filling the same activity out from scratch every time:

- **+ From type** — save an existing activity's field values as a reusable
  starting point
- **+ Custom** — define a brand-new activity type with your own fields and
  dropdown options, without touching any code

## Import from .db

On a different machine, or working with a colleague's database? The
**Import from .db** tab lets you pick a `.db` file, preview its activities
grouped by project, and select exactly which ones to pull into the current
experiment.

## Following a protocol

**+ Follow protocol** links one or more [protocols](protocols.md) to this
experiment and records how it went: date used, which steps you followed,
whether it was reproducible (yes / no / partial), a link to a reference
paper, deviations, and notes.

## Attachments and export

The **Attachments** card accepts drag-and-drop or click-to-upload for any
file tied to the experiment as a whole (as opposed to a specific activity's
[Computational Record](computational-work.md#computational-record) bundle).

Every experiment can be exported as a **PDF** (top-right, next to Edit) —
useful for sharing outside LaBook or for a physical lab book printout.
