# Purification Workflow

A purification rarely ends with a chromatogram. The **purification workflow** keeps every step of one purification together with the tests you run after it, and compares each new run with a purification that went well. You find it under **Wet lab → Purification**. Load the chromatography runs first (**Computational & analysis → Analysis → Chromatography**), then link them to the steps here.

![Purification 2 against the reference: the shifted peak opens an SDS-PAGE test](../assets/screenshots/purification.png)
*Demo data: the second run elutes later than the reference, so the matching test opens by itself.*

## What it does

- **Lysis:** record how the cells were opened (French press, sonication, freeze-thaw cycles, bead beating, homogenizers, osmotic shock, detergents, enzymes and more) and the details. A reference purification passes its lysis on to new workflows, and if yours differs, the workflow says so: the lysis changes DNA/RNA, aggregates and yield before the first column, so it is a likely cause of a deviation further down.
- **Steps:** capture, intermediate, polishing. Each step links a chromatography run and a pool, so volume, protein, yield and enrichment fill the **purification table** by themselves.
- **Tests per step:** SDS-PAGE, Western blot, DLS, melting curve, or *Other*. Enter a result, attach the gel image or instrument export, and give the test a lower and upper limit. With limits, the value decides *passed* or *failed*; without limits you pick the verdict yourself.
- **Release tests:** activity, sterility and endotoxin belong to the finished material. On the last step they appear in their own **Release tests** block.
- **Reference protocol:** a workflow saved as a protocol (**Save as protocol**) can also be the reference, even after the original workflow and its runs are deleted: the protocol keeps the steps, tests and a frozen fingerprint of each run. Pick it under **Start from reference**.
- **Reference purification:** mark a finished workflow with **Use as reference**. New workflows can start from it: the steps, columns, buffers and test limits are copied (without results), and every run you link is compared with the run of the matching reference step.
- **Early warning:** if a run deviates, the step shows the reasons in plain words and LaBook opens a test for you:

| Deviation from the reference | Test opened |
|------------------------------|-------------|
| Extra or missing peak, changed area share | SDS-PAGE |
| New aggregate peak | DLS |
| Yield dropped clearly | Activity |
| Only a shifted retention, tailing or pressure | none, the reasons are just listed |

A *significant* deviation (the **fail** of the [reference comparison](chromatography.md#reference-protocols)) opens a **required** test; a smaller one opens a recommended test. Nothing is blocked: the next step can always be added, and the purification table shows how many tests are still open or failed per step.

## Work with it

1. Run and save the first purification as usual: add a step per column and link its run and pool.
2. Add the tests you want after each step (**Add test**, with limits if you have them). Enter results as they come in.
3. When it went well, choose **Use as reference**. This also works after the entry is signed off.
4. Next time, create the new workflow with **Start from reference**. Link each run as it finishes and watch the step for a deviation.

## The Cell Lysis activity

For the lab notebook itself there is a **Cell Lysis** activity (Protein Chemistry, or Molecular / Cell Biology in the generic pack) with the method list and the parameters that matter: pellet and buffer volume, additives, temperature, sonication amplitude, pulses and time, pressure, passes or cycles, clarification spin and the soluble fraction. Fields that do not apply to your method stay empty. The **Protein purification** experiment template starts with Buffer Preparation, Cell Lysis, Protein Purification and SDS-PAGE.

## Save it as a protocol

**Save as protocol** turns the workflow into a protocol (Wet lab → Protocols, type *Protein Purification*): the lysis, the steps with column, buffer, expected volume, protein and yield from the reference run, the tests with their limits after each step, and the release tests. From there the usual **PDF** and **Markdown** export applies. Results of the run itself are not part of the protocol; they stay with the workflow and its purification table.

## Skipping a test

**Skip…** asks for a reason and stores it with your name and the time, so a conscious decision can be told from a forgotten test.

## What is checked, and what is not

- An attached file gets a SHA-256 hash when you upload it. Every time the workflow is opened the file is checked again, and *file changed since upload* appears if it differs.
- Once the entry is signed off, steps and tests can no longer be changed. The SHA-256 sign-off of the entry itself does **not** cover the workflow tables.
- The comparison uses the same tolerance bands as the reference protocols for chromatography runs; it needs a run with a usable peak analysis on both sides. Otherwise the step says so and no test is opened.
- Limits and verdicts are your lab's, not LaBook's. LaBook is not GLP/GMP software.
