# AI Assistant

The assistant is an optional chat under **Computational & analysis → Tools → Assistant**. It reads what you have in LaBook, answers questions about it and **proposes** changes. Nothing is written until you click **Allow**.

## Set up

Paste your own Anthropic API key under **Tools → Assistant**. LaBook stores it on your machine and sends it only to Anthropic. Without a key the assistant stays off and nothing leaves your computer. Only your messages and the entries, papers, protocols or runs it reads to answer go to the Anthropic API ([privacy](../explanation/privacy.md)).

## What it can do

| Task | What it reads | What it proposes |
|------|---------------|------------------|
| Look things up | experiments, protocols, papers, samples, inventory | nothing |
| Explain a deviation | a chromatography run with its alerts and reference comparison, or a purification workflow with its tests and lysis comparison | nothing; it names the test that would check a suspected cause and does not claim a cause as certain |
| Write a methods section | an experiment with its activities | nothing; you copy the text |
| Draft a protocol from a paper | the methods text saved with the paper, or text you paste into the chat | a protocol draft, saved only after you click **Allow** |
| Create an experiment, add a note | project and entry | the new experiment or note |

## Protocol from a paper

1. In **Literature**, open the paper and paste the methods section into **Methods text**. LaBook stores no full text and fetches nothing from the internet, so this text is the only source the assistant uses.
2. Ask: *Draft a protocol from the paper "…".*
3. A paper usually describes several procedures (expression, lysis, purification, assays). The assistant lists them and **asks which one** to draft. It drafts nothing before you answer.
4. It proposes numbered steps with the exact amounts, times and temperatures of the source and the passage each step comes from. Everything the source does not state is listed under **Not stated in the source**. It never fills a gap with a guess.
5. Click **Allow** to save. The draft is tagged `ai-draft`, carries the source citation and starts as *AI draft, not verified*. Check every number against the paper, then verify it like any other protocol.

![The assistant asks which procedure, then proposes a draft with Allow](../assets/screenshots/assistant.png)
*Demo data: the assistant lists what the paper does not state and waits for Allow.*

## What it cannot do

These limits are built into the app, not only into the prompt:

- It has **no tool** to enter or change results or measurements.
- It cannot sign off, lock or delete anything, and it cannot change a signed-off entry (the request is refused).
- Every write (create an experiment, add a note, save a protocol draft) is only a proposal that runs after you click **Allow**.
- It does not invent amounts, times, temperatures or concentrations.

The assistant can be wrong. Treat its answers as a starting point and check them against your data.
