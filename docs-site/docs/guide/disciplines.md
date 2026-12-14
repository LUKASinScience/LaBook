# Disciplines

LaBook's activity types, dropdown suggestions, and default fields come from a
**discipline pack**, chosen once per account at registration.

## Built-in packs

- **Generic** — science-neutral: Experiment, Observation, Measurement, Sample
  Preparation, Data Analysis, Literature Review, Custom
- **Structural Biology / Cryo-EM** — wet lab, protein chemistry, cryo-EM
  sample prep, data processing (Relion, WarpTools, AreTomo, ...), and analysis
  (AlphaFold, ChimeraX, COOT, PyMOL, ...)

The choice is stored per account in the browser (not synced across devices).
You can select **more than one pack** — their activity types and fields are
merged, not replaced — and change your selection any time from the
Discipline picker (registration screen, or re-open it from your profile).

## Sharing a custom pack

Export your current selection as a `.json` file (**Export pack**) to hand to
a colleague, or **Import pack (.json)** to load one someone else made —
no rebuild needed, it's available to pick immediately.

## Adding your own pack from scratch

Each pack is a plain module in `frontend/src/disciplines/` exporting
`categories`, `fieldOptions`, and `activityDefaults` — see
`frontend/src/disciplines/generic.js` for the minimal shape. Register it in
`frontend/src/disciplines/index.js`'s `DISCIPLINES` map. For most cases,
the **+ Custom** activity type in [Templates](experiments-activities.md#templates)
is a faster way to add a one-off activity type without touching code.
