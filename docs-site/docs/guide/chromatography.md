# Chromatography

**Tools → Chromatography** reads an ÄKTA / UNICORN run, analyses it and compares it with a reference protocol, so you can see at a glance whether a new run behaves like a good one.

## Load a run

- **UNICORN `.res` file** — only UNICORN 3.10 files are read for now. Other versions are refused with a clear message.
- **CSV / text export** from UNICORN (tab, semicolon or comma separated; decimal comma works). Columns are found by their header names (UV, Cond, %B, pH, pressure, fractions).
- Optional: the target protein sequence, Vo and Vt (or column volume) in ml, and a reference protocol.

Files are limited to 50 MB. The raw series is stored in your LaBook database; nothing leaves your computer.

## What you get

- The chromatogram with detected peaks, fraction marks and an overlay of conductivity, %B or other channels.
- Per peak: elution volume, height, % area, USP tailing factor, asymmetry at 10 % height, plate number, Kav, and plain flags (symmetric, tailing, fronting, shoulder, void peak, nucleic acid suspected).
- Resolution between neighbouring peaks, and the aggregate share when Vo is known.

All thresholds are standard chromatography conventions. Check them against your column and instrument handbook before relying on a pass or fail.

## Protein link

Paste the target sequence and LaBook shows molecular weight, pI, extinction coefficient and detected tags, using the same calculations as the Protein-Purification dashboard. Saving a reference protocol stores this target information with it.

## Reference protocols

Open a good run and choose **Save as reference…**. The protocol stores the expected peaks with tolerance bands (retention, height, area share, symmetry) and global limits. Later runs can be compared with it:

- **pass** — everything inside the bands.
- **warn** — something drifted, for example retention shifted or a peak got broader.
- **fail** — a required peak is missing or the aggregate share rose clearly.

The comparison lists the reasons in plain words.

To keep a whole purification together, with tests after each step and a comparison against a good purification, see [Purification Workflow](purification-workflow.md).
