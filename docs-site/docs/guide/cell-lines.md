# Cell Lines

![Cell lines table](../assets/screenshots/cell-lines.png)

![Cell culture tour: cell lines, register a line, Cell Culture activity, plan the next passage](../assets/tours/cell-culture.gif)

A dedicated tab for tracking cell culture identity, passage history, and
cryopreservation — separate from the general-purpose [Samples](computational-work.md#samples)
tracker, since cell lines carry their own structure (passage numbers,
media, mycoplasma status) that a generic sample doesn't need.

## Registering a cell line

**+ New cell line** captures name, species, source, Cellosaurus ID,
vector/construct (for transfected lines), storage location, and current
passage. Use the quick-pick suggestions (HEK293T, CHO, Sf9, Sf21, ...) to
speed up entry — picking one pre-fills species automatically.

## Lineage

If a line is derived from another one you already track (a stable clone
picked from a parental line, for example), set **Derived from** on the
cell line form. The parent shows up on the detail view, so you can trace
where a line actually came from without digging through notes.

## Logging events

Every seeding, splitting, freeze, or thaw is a structured event against
the cell line, not a free-text note:

- **Seeding / splitting** — vessel type (with a recommended cell
  count/media volume lookup), passage from/to, and a built-in calculator:
  seeding solves stock volume + media top-up for a target vessel;
  splitting solves transfer volume + media top-up for a given ratio
  (e.g. 1:5).
- **Cell counter** — structured fields matching what real counters report
  (Bio-Rad TC20/TC10, Thermo Countess, Beckman Coulter Vi-CELL, ChemoMetec
  NucleoCounter, Nexcelom Cellometer, Logos LUNA, or manual Neubauer
  chamber): total/live/dead concentration, viability, average diameter.
  The seeding calculator uses the live concentration you enter here
  directly.
- **Freeze / thaw** — freezing method (Mr. Frosty / CoolCell) with
  built-in guidance on cooling rate and hold times, freezing media,
  cryovial count, cells per vial, and storage location.

## Protocol linkage

An event can reference the Cell Culture (or similar) protocol you
followed, the same way an [experiment activity](experiments-activities.md#following-a-protocol)
does.

## Mycoplasma tracking

Log a test (date, result, method) per cell line. A badge on the detail
view shows days since the last negative test, turning to a warning once
it passes the 90-day default retest interval.

## Planning a future seeding or splitting

From the [Calendar](calendar.md) tab, a planned experiment can optionally
link to a cell line — useful for scheduling ahead, especially combined
with the calendar's repeat option for routine passaging.
