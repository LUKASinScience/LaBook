# Tools

![Lab calculators](../assets/screenshots/tools.png)

The **Tools** tab sits next to Analysis in the **Computational & analysis**
group — a home for standalone, project-independent utilities. Everything here works without
picking an experiment first.

## Calculators

The same three calculators available in the Protocol editor
([Lab Calculators](calculators.md)) — Protein Amount ↔ Molarity,
Molarity/Mass/Volume, Dilution — also live here as a standalone page, for
when you just need a quick calculation without opening a protocol.

## Plasmid viewer

Upload a GenBank, FASTA, or SnapGene file to see a circular or linear
plasmid map with annotated features. View-only — nothing is uploaded to a
server or saved; it's rendered entirely in your browser.

## Protein viewer

Upload a PDB or mmCIF structure file (e.g. a ChimeraX/AlphaFold output) to
see an interactive 3D view — rotate and zoom a cartoon representation.
Also view-only, nothing saved.

## Barcode scanner

The same camera-based scanner used in [Materials & Inventory](materials-inventory.md),
available standalone here — scan a barcode and get the decoded value with
a copy button. Self-hides on devices without a camera.

## Project Boost

Runs real analyses through your own local installation of **ChimeraX +
ChopChopMF** — not a reimplementation. LaBook detects whether both are
installed and drives ChimeraX headless
(`ChimeraX --nogui --cmd "chopchop <analysis> #1" --exit`) to run:

- Health check
- Phosphorylation site scan
- Signal peptide scan
- Transmembrane helix scan
- PAE domain analysis
- PDF report

Enter a PDB ID or a UniProt/AlphaFold ID, pick which analyses to run, and
the real ChimeraX output comes back split into labeled sections. Requires
ChimeraX and the ChopChopMF bundle installed locally — the status banner
tells you if either is missing.

A separate **pI / Molecular weight** section below it is calculated by
LaBook itself (ChopChopMF has no such command) — enter a UniProt ID, it
fetches the sequence from UniProt's public API and computes both locally.

## Assistant

An AI chat assistant that can act on your LaBook data — create
experiments, search protocols/experiments, and write or improve text.
Claude (Anthropic) is the only provider so far. Paste your own Anthropic API key; LaBook
stores it locally and never sends it anywhere except to Anthropic.

Every action the assistant actually takes is shown under its reply (e.g.
"→ created experiment 'X'") so you always see what happened, not just what
it said.
