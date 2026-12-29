# Chromatography

**Tools → Chromatography** reads an ÄKTA / UNICORN run, analyses it and compares it with a reference protocol, so you can see at a glance whether a new run behaves like a good one.

## Load a run

- **UNICORN `.res` file** — only UNICORN 3.10 files are read for now. Other versions are refused with a clear message.
- **CSV / text export** from UNICORN (tab, semicolon or comma separated; decimal comma works). Columns are found by their header names (UV, Cond, %B, pH, pressure, fractions).
- **Excel (`.xlsx`)** — the first sheet, laid out like the CSV: a row with the curve names, a row with the units (`ml`, `mAU`, …), then the data. UNICORN text exports in UTF-16 work too.
- **Any other table:** tick **Assign the columns myself** after choosing a CSV or Excel file. LaBook shows the first rows; you mark the volume or time axis, the curves (with name and unit), the fraction-name column and the first data row.
- Optional: the target protein sequence, Vo and Vt (or column volume) in ml, and a reference protocol.

Files are limited to 50 MB. The raw series is stored in your LaBook database; nothing leaves your computer.

## What you get

- The chromatogram with detected peaks, fraction marks and an overlay of conductivity, %B or other channels.
- Per peak: elution volume, height, % area, USP tailing factor, asymmetry at 10 % height, plate number, Kav, and plain flags (symmetric, tailing, fronting, shoulder, void peak, nucleic acid suspected).
- Resolution between neighbouring peaks, and the aggregate share when Vo is known.

All thresholds are standard chromatography conventions. Check them against your column and instrument handbook before relying on a pass or fail.

## Peak table, integration window, export

- **Peak table from the instrument software:** add an exported table (text or Excel with Retention and Area or Height) to a run. LaBook matches each peak by retention and flags a difference above 10 % in area or height, which usually means a different baseline or different peak limits, and peaks found on one side only. LaBook's own detection stays the basis for the reference comparison, so runs are always judged the same way.
- **Integration window:** type a start and end in ml, or zoom first and the range is taken over. You get area above the straight line between the ends, apex, height, FWHM, A260/A280 and, with sequence and UV path, the protein mass.
- **A260/A280 curve:** tick it under the chart when the run has both UV channels (shown where A280 is above 5 mAU).
- **Compare with another run:** pick a second run under the chart. It is drawn dashed on the same scale. Shift it along the volume by hand, or **Align tallest peaks**. With an integration window, the area of run B over the same (shifted) window and the B/A ratio are shown.
- **Smoothing and baseline:** under *Column and analysis settings* of a loaded run, choose the smoothing (Savitzky-Golay keeps peak heights, moving average, median removes single-point spikes, Gaussian), set the window (odd number of points, empty is automatic) and the baseline (straight line from the run edges, or following the lowest values). Both change the peak detection and areas; the drawn curve stays raw. Use them when LaBook's areas differ from the instrument software's peak table.
- **Export:** PNG and SVG of the chart, and the curves as CSV (up to 3000 points per curve, as shown).

## Protein link

Paste the target sequence and LaBook shows molecular weight, pI, extinction coefficient and detected tags, using the same calculations as the Protein-Purification dashboard. Saving a reference protocol stores this target information with it.

## Reference protocols

Open a good run and choose **Save as reference…**. The protocol stores the expected peaks with tolerance bands (retention, height, area share, symmetry) and global limits. Later runs can be compared with it:

- **pass** — everything inside the bands.
- **warn** — something drifted, for example retention shifted or a peak got broader.
- **fail** — a required peak is missing or the aggregate share rose clearly.

The comparison lists the reasons in plain words.

To keep a whole purification together, with tests after each step and a comparison against a good purification, see [Purification Workflow](purification-workflow.md).
