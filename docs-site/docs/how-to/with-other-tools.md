# Working with other tools

LaBook works alone. The connections below are optional, run on your own machine, and nothing is sent anywhere.

## ScriptOS: look at a run record

[ScriptOS](https://github.com/LUKASinScience/ScriptOS) can write a small `.runrecord.json` next to a run (a deliberate, off-by-default step: the checkbox in the run page, or `scriptos tool run ... --record`). It lists the command, the input and output files with SHA-256 checksums, and the run times. It uses the same record format as LaBook's Provenance tab.

1. Run a tool in ScriptOS with the record switched on.
2. In LaBook open **Provenance RELION**, press **Open record file** and choose the `.runrecord.json`.
3. LaBook checks the file and shows the jobs and files. It does not write anything into your database.

What flows: only the record file you pick. Check the record before sharing it: a secret passed to a tool as a command-line argument appears in it in clear text.

!!! note
    Opening a record only displays it. Saving it as an entry is not built yet.

## RELION projects

LaBook reads RELION project folders itself (**Provenance RELION**, **Lab Memory**), so you do not need any other tool for the Methods draft. [reliontree](https://github.com/LUKASinScience/reliontree) is a separate viewer for the same folders (job tree, parameter diff). The two do not exchange data; use whichever suits the question.

## Not connected (yet)

ChopChopMF and CryoSTAR-Base have no export into LaBook today.
