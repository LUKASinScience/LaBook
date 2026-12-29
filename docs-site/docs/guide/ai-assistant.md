# AI Assistant

## What is it?

The assistant is a chat window inside LaBook. You ask a question in plain words, and it looks through your experiments, protocols, papers, samples and inventory to answer. It can also **suggest** a change, for example a new note or a protocol draft written from a paper.

It is **optional** and **off** until you add your own key (see below). It never changes anything on its own: every change is shown to you first and only happens after you click **Allow**.

You find it under **Computational & analysis → Tools → Assistant**. The dashboard also has a small **Ask the assistant** box that opens the same chat.

## Set it up (once)

1. The assistant uses the Claude service of the company Anthropic. For this you need an **API key**, a long password-like text that lets LaBook talk to that service in your name. You create it in your account at [console.anthropic.com](https://console.anthropic.com). Anthropic bills the use of the key to you, so check their prices first.
2. Open **Tools → Assistant** in LaBook and paste the key into the field.
3. LaBook stores the key on your computer only and sends it only to Anthropic.

Without a key the assistant stays off and nothing leaves your computer.

**What is sent to Anthropic?** Your messages, plus the entries, papers, protocols or runs the assistant has to read to answer you. Nothing else. See [Privacy](../explanation/privacy.md).

## What can you ask?

| You want to | Example question | What the assistant does |
|-------------|------------------|-------------------------|
| Find something | *Which experiments used HEK293T cells in November?* | Looks it up, changes nothing. |
| Understand a deviation | *Why does my second purification deviate from the reference?* | Reads the run and the tests, explains in plain words and names a test that would check a possible cause. It does not claim a cause as certain. |
| Get a methods section | *Write a methods section for experiment "Purification 2".* | Writes the text; you copy it. |
| Turn a paper into a protocol | *Draft a protocol from the saved paper.* | Writes a draft, saved only after you click **Allow** (see below). |
| Add a note or an experiment | *Add a note to today's entry: buffer was made fresh.* | Shows the note first; it is added only after **Allow**. |

Under each answer you see a small grey line with a wrench, for example `get_purification_workflow`. It shows which part of LaBook the assistant looked at. Click it to see what it looked up.

## A protocol from a paper, step by step

1. **Save the paper.** In **Literature**, open the paper and paste its methods section into **Methods text**. LaBook never fetches papers from the internet, so this pasted text is the only source the assistant uses.
2. **Ask.** In the assistant type: *Draft a protocol from the paper "…".*
3. **Say which procedure.** A paper usually describes several procedures (expression, lysis, purification, assays). The assistant lists them and **asks which one** you want. It writes nothing before you answer.
4. **Read the draft.** You get numbered steps with the exact amounts, times and temperatures of the paper, and the passage each step comes from. Everything the paper does **not** say is listed under **Not stated in the source**. The assistant never fills a gap with a guess.
5. **Click Allow.** Only now the draft is saved, as a protocol tagged `ai-draft` with the source citation and the note *AI draft, not verified*.
6. **Check it.** Compare every number with the paper, then verify the protocol like any other one.

![The assistant asks which procedure, then proposes a draft with Allow](../assets/screenshots/assistant.png)
*Demo data: the assistant lists what the paper does not state and waits for Allow.*

## What it cannot do

These limits are built into the app, not only into the instructions given to the assistant:

- It has **no way** to enter or change results or measurements.
- It cannot sign off, lock or delete anything, and it cannot change an entry that is signed off. Such a request is refused.
- Every change (a new experiment, a note, a protocol draft) is only a proposal until you click **Allow**.
- It does not invent amounts, times, temperatures or concentrations.

The assistant can still be wrong, like any AI. Treat its answers as a starting point and check them against your own data.
