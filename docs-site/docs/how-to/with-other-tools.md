# Working with other tools

LaBook works alone. The connections below are optional, run on your own machine, and nothing is sent anywhere.

## ScriptOS: look at a run record

[ScriptOS](https://github.com/LUKASinScience/ScriptOS) can write a small `.runrecord.json` next to a run (a deliberate, off-by-default step: the checkbox in the run page, or `scriptos tool run ... --record`). It lists the command, the input and output files with SHA-256 checksums, and the run times. It uses the same record format as LaBook's Provenance tab.

1. Run a tool in ScriptOS with the record switched on.
2. In LaBook open **Provenance RELION**, press **Open record file** and choose the `.runrecord.json`.
3. LaBook checks the file and shows the jobs and files. Opening writes nothing into your database.
4. To keep it, select a project, press **Save as entry**, read the preview and press **Confirm and save**.

The new entry is not signed. It holds one **Compute Job** activity with the job list, the command, the file names with their checksums, and the checksum (SHA-256) of the record file. The files named in the record are not read or copied. Saving the same record file again is refused; nothing is overwritten. Records built from a RELION folder can be saved after downloading them as JSON and opening that file.

What flows: only the record file you pick (at most 20 MB). Check the record before saving or sharing it: a secret passed to a tool as a command-line argument appears in it in clear text.

## RELION projects

LaBook reads RELION project folders itself (**Provenance RELION**, **Lab Memory**), so you do not need any other tool for the Methods draft. [reliontree](https://github.com/LUKASinScience/reliontree) is a separate viewer for the same folders (job tree, parameter diff). It can also write a run record (`reliontree tree <project> --format record -o record.json`) that LaBook opens like any other.

## CryoSTAR-Base

`cryostarbase --export-record <project> > record.json` writes a run record; open it the same way. See [Run records](../explanation/run-records.md).

## Not connected (yet)

ChopChopMF has no export into LaBook today.
