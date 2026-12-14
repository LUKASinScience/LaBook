# Analysing a purification run

## Goal

Load a chromatography run, inspect its peaks, pool fractions and log the purification in an experiment. The tutorial uses an invented demo file, so you can follow it without an instrument.

## Prerequisites

- A project and an experiment ([first experiment](first-experiment.md)).
- The demo file: [demo_purification.csv](../assets/examples/demo_purification.csv). It contains made-up data for an imaginary affinity purification (UV, conductivity, %B, 19 fractions). It is not a real measurement.

## Steps

1. Open the **Computational & analysis** group at the top, then **Analysis**, and click the **Chromatography** button. (The same tool is also available under **Tools**.)
2. In the **New run** card click **Choose .res or CSV export…** and select `demo_purification.csv`.
3. Enter a **Name**, for example `Demo IMAC`. The target protein sequence, column settings and **Compare with protocol** are optional; leave them as they are.
4. Click **Analyse…**. The run appears under **Runs** and opens with its chromatogram.
5. Look at the peaks table. The demo has a large flow-through peak near 3 ml and the elution peak near 26 ml, during the %B gradient.
6. Use the **Channel** selector and the overlay checkboxes to show conductivity or %B over the UV trace. **Reset zoom** returns to the full view.
7. Under **Fractions to select** type `8-11` and click **Select**. LaBook shows the statistics for the selected fractions.
8. Type a **Pool name**, for example `Pool 1`, and click **Save pool…**.
9. Optional: to use this run as a yardstick for later ones, enter a **Protocol name** and click **Save as reference…**. Later runs can then be chosen under **Compare with protocol**.
10. Go to the **Experiment** tab, click **+ Add activity** and choose **Protein Chemistry** → **Protein Purification**. Fill in fields such as **Column**, **Binding Buffer**, **Elution Buffer**, **Flow Rate (ml/min)** and **Peak Fraction (ml)**, then click **Add activity**.

## Result

An analysed run with a saved pool, and a Protein Purification activity in your experiment that documents it.

![Analysis tour: analysis, chromatography, tools](../assets/tours/analysis.gif)

## Next steps

- [Chromatography](../guide/chromatography.md): peak metrics, reference protocols, pass/warn/fail.
- [Lab Calculators](../guide/calculators.md)
- [Tutorial: a cryo-EM project](cryoem-project.md)
