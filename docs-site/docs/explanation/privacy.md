# Privacy

LaBook is a local application. This page describes what the code does; it is
not a legal promise.

## Where data lives

Your entries, files and databases are stored in the data folder you chose. A
backup is a ZIP in your `Downloads` folder. Neither feature uploads anything.

## PIN

You can protect a user with a PIN.

- A PIN is stored as a salted scrypt hash, not as plain text. Older SHA-256 hashes still work and are upgraded at the next login.
- A wrong PIN is refused at login. After 5 wrong PINs the login is locked for 30 seconds, doubling each time up to 15 minutes. The lock is kept in memory and is shared by all local logins.
- A user without a PIN logs in directly.
- The PIN gates the login screen. It does not encrypt the files or database
  on disk.

Treat the PIN as a convenience lock, not as strong protection. The PIN is
checked by the login screen; the local server itself does not ask for it, so on
a shared computer another user of the same machine can reach the local port.
Run LaBook only on a computer you do not share.

## Network access

See [Local vs LAN Mode](local-vs-lan.md). Without phone scanning or Shared
Inventory, other machines get "Not Found". Phone scanning and sharing each use
a random secret that is regenerated when you turn the feature on again.

## What does not leave your device

Entries, activities, files, samples, logs, bookings and backups stay on your
computer, unless you turn on Shared Inventory (inventory and stock data only)
or pair a phone (your own phone, on your network).

## What can leave it

- **UniProt lookup.** In the Tools tab, looking up a UniProt ID sends that ID
  to `rest.uniprot.org`.
- **AI assistant** (optional). If you enter an API key and use it, your
  messages go to the Anthropic API, in the United States. The assistant can
  search entries, protocols and project names; whatever it finds is sent to
  Anthropic as well. It can propose new experiments and notes; they are saved
  only after you click Allow. Do not put
  personal data about people into entries you let the assistant read. Only
  Anthropic works today, although the settings also list other providers.
- Anything you export, copy or share yourself.

## Overview for lab heads

| Data / feature | Stays local | Leaves the computer | Where to |
|----------------|-------------|---------------------|----------|
| Entries, files, samples, logs, bookings, backups | yes | no | data folder only |
| UniProt lookup (Tools tab) | rest of the app | the UniProt ID you type | `rest.uniprot.org` |
| AI assistant (off unless you enter an API key) | nothing by default | your messages and the entries/protocols it reads | Anthropic API |
| Shared Inventory (off by default) | everything else | inventory and stock data | another LaBook in your LAN |
| Phone scanning (off by default) | everything else | the app served to your phone | your own phone, same network |
| Outbound links (Cellosaurus ID, DOI, dashboard project links) | n/a | only when you click them, in your browser | cellosaurus.org, doi.org, github.io |

LaBook sends no telemetry and no analytics, and the UI loads no fonts or
scripts from third parties. Shared Inventory traffic inside the LAN is
unencrypted HTTP. Whether the AI assistant is allowed at all in your lab
(personal data, unpublished results) is a decision for the lab head and the
data protection officer, not something this page can answer.

## Secrets on disk

The API key and the pairing tokens for phone scanning and Shared Inventory are
stored in plain text in `labook.config.json` (readable only by you on
macOS/Linux). They are not included in backups.

## No encryption

Databases, files and backups are not encrypted. If the data folder is in a
cloud-synced folder, your sync provider holds a copy.
