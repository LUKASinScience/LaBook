# Lab Memory & Provenance

Two tabs: **Lab Memory** in the **Lab** group and **Provenance RELION** in the **Cryo-EM** group. Both work on your own machine; nothing is sent anywhere.

## Lab Memory

Search your **entries, samples and grids** and the **jobs of RELION projects** in one place.

- Type words, an `"exact phrase"`, or combine them with `OR`. Text that is not valid search syntax (for example a single quote
  mark) is searched as plain text.
- Matches are highlighted. Click a hit that comes from one of your entries to open that entry.
- The index is refreshed every time you open the tab. It covers every database listed on the login screen of this computer.
- **Add folder** (below the results) adds a RELION project folder; the chip shows its name and the **×** removes it. LaBook only
  reads RELION folders and never writes into them. Added folders are remembered in your browser.
- The index lives in `labmemory.db` next to `labook.config.json`. You can delete it; it is rebuilt automatically.

## Provenance RELION

The tab is called **Provenance RELION**. Where did this map come from? Pick a RELION project folder (**Browse**, or paste a path) and press **Build record**.

- The list shows every job with its finish date.
- **Methods** is a draft paragraph written from the real job parameters (pixel size, classes, iterations, symmetry,
  masks, ...) and the RELION version. Parameters LaBook cannot find are left out, never invented. If the RELION version is not
  in the job logs the text says "version not recorded".
- Choose a job in the drop-down to limit the text to that job and the jobs it depends on. Leave it on *All jobs* for the whole
  project (long when jobs repeat).
- **Copy** copies the text. **JSON** downloads the full record: software, files, jobs with parameters, and which job used or
  produced what. **Hash files** adds SHA-256 checksums (slower, off by default).
- Supported job families: import (single particle and tomography), motion correction, CTF, picking, extraction, subtomogram
  extraction, 2D and 3D classification, initial model, refinement and post-processing. Other jobs are skipped.

!!! warning
    The Methods text is a starting point. Read it against what you actually did before it goes into a manuscript.
