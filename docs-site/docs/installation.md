# Getting Started

## Requirements

| Tool | Minimum version | Check |
|------|----------------|-------|
| Python | 3.11+ | `python3 --version` |
| Node.js + npm | 18+ | `node --version` |

**macOS** — install both with Homebrew:
```bash
brew install python node
```

**Linux (Ubuntu/Debian)**:
```bash
sudo apt install python3 python3-venv nodejs npm
```

**Windows** — `winget install Python.Python.3.12 OpenJS.NodeJS` (or download both from python.org and nodejs.org).

!!! tip "No Python or Node.js?"
    The desktop app (`.dmg` for macOS, `.msi`/`.exe` for Windows, `.AppImage`/`.deb`/`.rpm` for Linux, from the repository's *Releases* page) bundles everything. The installers are not code-signed: on macOS right-click the app and choose *Open* (if macOS says the app is "damaged", run `xattr -cr /Applications/LaBook.app` in Terminal), on Windows choose *More info*, then *Run anyway*, on Linux make the AppImage executable with `chmod +x`.

## First-time installation

```bash
git clone https://github.com/LUKASinScience/LaBook.git
cd LaBook
bash start.sh
```

On **Windows** `start.sh` is not supported. Start the two parts by hand (PowerShell; not tested on Windows yet):

```powershell
cd LaBook\backend
py -3 -m venv labook_env
.\labook_env\Scripts\pip install -r requirements.txt
.\labook_env\Scripts\python -m uvicorn main:app --port 8080
```

and in a second window `cd LaBook\frontend`, `npm install`, `npm run dev`. Then open <http://localhost:5173>.

On first start LaBook asks one question: **Open an existing database** or
**Create a new database**.

- *Open* — browse to your `Name.db` file (for example `Lukas.db`) and click it.
- *Create* — choose the folder where the database should live (it is created if
  it does not exist), then enter your name, field of work and an optional PIN.

The folder picker starts on the Desktop. Use the shortcuts at the top (Home,
Desktop, Documents, Downloads, Computer and every connected drive or network
share), click `.. (up)`, or type or paste a path and press Enter. Every database
you open becomes a profile on the login screen; the folders are saved to
`backend/labook.config.json` and remembered for all future starts.

When creating your account, you'll also pick a **field of work** — *Generic*
(science-neutral) or *Structural Biology / Cryo-EM* (pre-loaded with wet-lab,
protein chemistry, and cryo-EM activity types). See [Disciplines](guide/disciplines.md).

## Daily use

```bash
cd LaBook   # the folder you cloned
bash start.sh
```

`start.sh` prints the addresses to use:

```
Frontend: http://localhost:5173
Backend:  http://localhost:8080
```

Phone access is off by default. After you turn it on (below), `start.sh` also prints `On your phone (same WiFi): https://192.168.x.x:5174`.

Stop with `Ctrl+C`.

## Mobile access, same WiFi

Phone access is **opt-in**: in the sidebar choose **Turn on phone scanning**, then restart LaBook with `bash start.sh`. It then serves a second, HTTPS copy of the page on your network interface (port 5174); `localhost:5173` stays plain HTTP. On your phone, open the `https://<ip>:5174` address printed by `start.sh`.

- **Accept the certificate warning once** — every browser shows one here,
  because the certificate is self-signed (generated locally for dev use, not
  issued by a public authority). The connection itself is still encrypted
  and never leaves your WiFi. It's expected, not a sign anything is broken:
    - **Chrome / Android**: "Your connection is not private" → **Advanced**
      → **Proceed to \<address\> (unsafe)**.
    - **Safari / iOS**: "This Connection Is Not Private" → **Show Details**
      → **visit this website** → confirm **Visit Website**.
  Without HTTPS here, phone browsers refuse camera access entirely, which is
  what [barcode scanning](guide/materials-inventory.md#barcode-scanning) needs.
- **Same WiFi only** — this doesn't punch through your router or reach the
  internet; it only works for devices on the same local network.
- **Set a PIN** (see below) before doing this if anyone else shares your
  WiFi — without one, any device on the network that finds the address can
  open your data.

On a phone-sized screen, the sidebar and the experiment list become
slide-in drawers instead of fixed columns — tap **☰** for projects, and the
project name at the top for the experiment list. Everything else (tabs,
forms, modals) uses the same responsive layout you'd see if you shrank a
desktop browser window. Sign out and Help move into the sidebar drawer on
a phone too (the desktop topbar that normally holds them is hidden there
to save vertical space).

## Quick connect with the sidebar QR code

No need to type the address by hand: click **Turn on phone scanning** in the sidebar (it is off until you do), and a QR
code appears for your machine's LAN address. Scan it with
your phone's camera app and it opens LaBook directly at the right
`https://<ip>:5174` address — you'll still see the one-time certificate
warning above, but nothing to type.

It only appears on the desktop sidebar (scanning it from your own phone
once you're already on it wouldn't do anything useful, so it's hidden in
the mobile drawer).

## Accounts

Each user gets their own `.db` file in the shared data folder. The login
screen lists every account already found there — click a name to sign in.

- **PIN (optional)** — set one at registration if others might use the same
  machine; leave it off if you're the only user
- **+ Connect another folder** — point at a different data folder and scan
  it for existing `.db` files, to log in to an account that lives elsewhere
  (e.g. on a shared drive, or copied over from another machine)
- **? Help** on this screen covers local data, finding existing databases,
  multiple users, and multi-machine sync in more detail:

## Projects

Once signed in, **+ New project** in the sidebar creates a project (name,
description, investigators, Notion page ID, color). Hover a project to
reveal its edit/delete pencil. Each project's [vault size](guide/computational-work.md#storage-files)
shows as a small badge next to its name.

## In-app tutorial

The **Tutorial** button (top bar) opens an overview of eight guided tours (Getting started, Lab, Wet lab, Cell culture, Cryo-EM, Inventory, Analysis, Phone), plus the full tutorial, without leaving the app.
