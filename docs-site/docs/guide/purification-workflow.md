# Purification Workflow

## What is it for?

Purifying a protein usually takes several steps: you open the cells, then run the mixture over one or more columns until only your protein is left. After each step you check how clean and how much is left.

The **purification workflow** is the place where LaBook keeps all of this together for one purification: the steps, the chromatography run of each step, the tests you did afterwards and the amounts. It also compares a new purification with an earlier one that went well, and tells you when something looks different.

You find it under **Wet lab → Purification**.

![Purification 2 against the reference: the shifted peak opens an SDS-PAGE test](../assets/screenshots/purification.png)
*Demo data: the second run elutes later than the reference, so the matching test opens by itself.*

## Words you will meet

| Word | What it means here |
|------|--------------------|
| **Workflow** | One purification, from opening the cells to the finished protein. It belongs to one experiment entry. |
| **Lysis** | Opening the cells to get the protein out (for example by sonication or a French press). |
| **Step** | One column or purification stage, for example IMAC (a nickel column) or SEC (size-exclusion). |
| **Run** | The chromatography curve of a step, loaded in **Computational & analysis → Analysis → Chromatography**. |
| **Pool** | The fractions of a run that you collected together because they contain your protein. You save a pool in the Chromatography tool. |
| **Test** | A check after a step, for example **SDS-PAGE** (a gel that shows how pure the protein is), **Western blot**, **DLS** (shows whether the protein clumps) or a **melting curve** (shows how stable it is). |
| **Release test** | A check of the finished protein: activity, sterility or endotoxin. |
| **Reference purification** | An earlier purification that went well. New runs are compared with it. |
| **Deviation** | A run that looks different from the reference, for example a peak in the wrong place. |
| **Yield** | How much of the protein of the first step is still there after a step, in percent. |
| **Enrichment** | How many times purer the protein is than in the first step. |

## Before you start

You do not need anything else. If you want volume, protein and yield to fill in by themselves, load the chromatography runs first and save a pool for each (see the [purification tutorial](../tutorials/purification-run.md)). Otherwise you can type the numbers in by hand.

## Your first purification, step by step

1. **Start the workflow.** Open **Wet lab → Purification**. Pick the experiment entry, give the workflow a name, and click **New workflow**. Leave **Start from reference** empty: you do not have a reference yet.
2. **Write down the lysis.** Choose the method (for example *Sonication*) and add the details, for example "6 × 30 s, 40 % amplitude, on ice". Click **Save lysis**.
3. **Add a step per column.** Under **New step** choose the stage, the column and the buffer. Pick the run and the pool, or type volume and protein by hand. Click **Add step**. The finished steps are listed above the form under **Steps and tests**.
4. **Add a test after each step.** Under the step click **Add test**, choose for example *SDS-PAGE*, and enter the result when you have it. If you set a lower or upper limit (for example "at least 90 %"), LaBook marks the test **passed** or **failed** by itself. Without limits you choose the verdict yourself. You can attach the gel image or instrument file.
5. **Add the release tests at the end.** Activity, sterility and endotoxin belong to the finished protein. They have their own block, **Release tests**, under the last step.
6. **Read the purification table.** At the bottom, the table shows volume, protein and yield for every step. Example: 4.2 mg after the first step and 3.4 mg after the second means a yield of 81 %. The enrichment column only fills in if the first step and the step both have a specific activity or an SDS-PAGE purity typed in, because only then the two can be compared fairly.
7. **Keep it as your reference.** If this purification went well, click **Use as reference**. Now every later purification can be compared with it. This also works after the entry is signed off.

## Your next purification: compare with the reference

1. Create the new workflow as before, but choose your reference under **Start from reference**. LaBook copies the steps and the test limits (without results) and the lysis details.
2. Link each run as soon as it is finished.
3. If a run looks different from the reference run of the same step, the step shows a red or yellow note in plain words, for example *"P1 missing at ~15.0 ml (required peak not found)"*, and LaBook **opens a test for you**:

| What looks different | Test that opens |
|----------------------|-----------------|
| An extra or missing peak, or a changed share of the peak area | SDS-PAGE |
| A new aggregate peak | DLS |
| The yield dropped clearly | Activity |
| Only a shifted position, a tailing peak or a pressure change | none, the reasons are just listed |

A **significant** deviation opens a **required** test, a smaller one a recommended test. Nothing is blocked: you can always add the next step. The purification table shows how many tests are still open or failed per step.

If your lysis differs from the reference, the workflow says so too, because the lysis changes DNA/RNA, clumps and yield before the first column. That is often the reason for a deviation further down.

## Use a protocol as the reference

**Save as protocol** turns the workflow into a protocol under **Wet lab → Protocols** (type *Protein Purification*). It holds the lysis, the steps with column, buffer and expected volume, protein and yield, and the tests with their limits. From there you can export it as PDF or Markdown. Results of the run itself are not part of the protocol.

Such a protocol can also be the reference, even after the original workflow and its runs are deleted. Choose it under **Start from reference**.

## The Cell Lysis activity

For the lab notebook itself there is a **Cell Lysis** activity (Protein Chemistry, or Molecular / Cell Biology in the generic pack). It lists the methods and the settings that matter: volumes, additives, temperature, sonication amplitude, pulses and time, pressure, passes or cycles, the clarification spin and the soluble fraction. Leave fields empty that do not apply. The **Protein purification** experiment template starts with Buffer Preparation, Cell Lysis, Protein Purification and SDS-PAGE.

## Skipping a test

If you decide not to do a test, click **Skip…**. LaBook asks for a reason and stores it with your name and the time. That way a conscious decision can be told from a forgotten test.

## Good to know

- An attached file gets a fingerprint (SHA-256) when you upload it. Every time the workflow is opened, LaBook checks it again and shows *file changed since upload* if it differs.
- Once the entry is signed off, steps and tests can no longer be changed. The sign-off of the entry itself does **not** cover the workflow tables.
- The comparison needs a run with a usable peak analysis on both sides. If one is missing, the step says so and no test is opened.
- Limits and verdicts are your lab's, not LaBook's. LaBook is not GLP/GMP software.
