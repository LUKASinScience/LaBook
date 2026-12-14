import { localDate } from '../utils/constants.js'
import { useState, useEffect } from 'react'
import { TOURS } from './TourOverlay.jsx'
import { FlaskConical, ClipboardList, Zap, FileText, BookOpen, RefreshCw, FileStack, X, Download, Folder, CalendarDays, Dna, TestTube, Package, Server, Search, GitBranch, Database } from 'lucide-react'

const SECTIONS = [
  {
    id: 'overview',
    icon: FlaskConical,
    title: 'What is LaBook?',
    content: [
      {
        heading: 'Your local lab notebook',
        text: 'LaBook runs on your machine — no cloud and no sign-up. All data is stored in a SQLite database in a folder you choose. Optional features (AI assistant, UniProt lookup, shared inventory, phone scanning) only use the network when you switch them on.',
      },
      {
        heading: 'Structure',
        text: 'Projects → Experiments → Activities. A Project groups related work (e.g. "TRIM5α Cryo-EM"). Each Experiment is a lab day or session. Activities are the individual methods performed that day (Cell Culture, Cryo-EM Data Collection, Relion 5, etc.).',
      },
      {
        heading: 'Multiple users, multiple machines',
        text: 'Each user has their own database file (Lukas.db, Andy.db, Serhat.db) in a folder of their choice. One user might keep data in ~/Documents/LaBook-Data, another on a cluster in /data/LaBook. Install LaBook on your laptop, workstation, and cluster — each has its own local copy.',
      },
    ],
  },
  {
    id: 'start',
    icon: Database,
    title: 'Open or create a database',
    content: [
      {
        heading: 'First start',
        text: 'LaBook asks one question: "Open an existing database" or "Create a new database". To open one, browse to your .db file (for example Lukas.db) and click it. To create one, choose the folder where it should live (it is created if missing), then enter your name, field of work and an optional PIN.',
      },
      {
        heading: 'The login screen',
        text: 'Every database you have opened is listed as a profile. A profile whose file has been moved or deleted is greyed out with "file not found"; the × removes it from the list and never touches any file. "+ Open another database" adds an existing .db. "New user" creates a new database, in the current folder or in a folder you pick under "Data folder".',
      },
      {
        heading: 'Finding your folder or drive',
        text: 'The folder picker starts on the Desktop, but you can go anywhere: use the shortcuts at the top (Home, Desktop, Documents, Downloads, Computer and every connected drive or network share), click ".. (up)", or type or paste a path and press Enter. If macOS blocks a folder, LaBook says so; allow it under System Settings → Privacy & Security → Files and Folders.',
      },
    ],
  },
  {
    id: 'experiments',
    icon: ClipboardList,
    title: 'Experiments',
    content: [
      {
        heading: 'Creating an experiment',
        text: 'Click "+ New project" in the sidebar to create a project first. Then click the blue "+" button in the Experiments panel. Every experiment gets a date, optional Experiment ID (e.g. EXP20260412_001), people, supervisor, storage path, and notes.',
      },
      {
        heading: 'Experiment ID',
        text: 'Use a consistent format like EXP{YYYYMMDD}_{NNN} to make experiments searchable and citable in papers. LaBook does not auto-generate this — you choose your lab\'s convention.',
      },
      {
        heading: 'Storage path',
        text: 'Enter the path to the raw data on your storage system, e.g. /mnt/cryo/TRIM5a/2026-04/run3. This makes it easy to find the data months later.',
      },
    ],
  },
  {
    id: 'activities',
    icon: Zap,
    title: 'Activities',
    content: [
      {
        heading: 'What is an activity?',
        text: 'An activity is a single method performed during an experiment — e.g. "Cryo-EM Sample Preparation", "Relion 5", "Western Blot". Each activity type has specific fields with smart dropdown suggestions.',
      },
      {
        heading: 'Smart dropdowns',
        text: 'Every field shows suggested values when you click the ▾ button — instruments, cell lines, polymerases, servers, etc. Your own entries are saved as "recent" per field and appear at the top next time.',
      },
      {
        heading: 'ChimeraX plugins',
        text: 'The ChimeraX activity has a multi-select for plugins (ArtiaX, ChopChopMF, CoPick, volseg, isolde, etc.) so you can track exactly which plugins were used in each session.',
      },
      {
        heading: 'Linking papers',
        text: 'Any activity can be linked to papers from your Literature tab. After adding a paper (with DOI or URL), it appears as a selectable option inside the Activity modal.',
      },
      {
        heading: 'Moving activities',
        text: 'Use the ↑ ↓ arrows on each activity header to reorder them within an experiment.',
      },
    ],
  },
  {
    id: 'protocols',
    icon: FileText,
    title: 'Protocols',
    content: [
      {
        heading: 'Two types of protocols',
        text: 'LaBook distinguishes between interactive protocols (.md files) and reference protocols (.pdf files). This determines how LaBook handles the file.',
      },
      {
        heading: 'Interactive protocol (.md) — recommended',
        text: 'A Markdown file with a YAML frontmatter header. LaBook reads the title, type, author, date, version, and verification info. Steps are shown as a checklist during the experiment. Fields from the Materials section can be used to pre-fill Activity fields. You can download a template to get started.',
      },
      {
        heading: 'Reference protocol (.pdf)',
        text: 'A PDF is stored as a non-interactive reference — it can be opened and downloaded but LaBook does not parse its content. Use this for manufacturer manuals, published methods, or protocols from collaborators that you cannot edit.',
      },
      {
        heading: 'Protocol frontmatter (Markdown)',
        text: 'The YAML block at the top of your .md file must include: title, type (matches an activity type), author, date, version, verified_by, verified_date. Optionally: verification_note, tags, and a Changelog section at the bottom.',
      },
      {
        heading: 'Versioning',
        text: 'When you update a protocol, increment the version number and add an entry to the ## Changelog section at the bottom. LaBook stores all uploaded versions — you can always go back.',
      },
      {
        heading: 'Using a protocol in an activity',
        text: 'When adding an activity, click "Templates" → "Protocols" tab. Select your protocol — its fields pre-fill the activity form. A version badge (e.g. "Protocol v3") appears on the activity. You can note any deviations from the protocol in a dedicated field.',
      },
      {
        heading: 'When a protocol changes after you\'ve logged it',
        text: 'The version badge on a logged experiment shows the version you actually followed at the time, not the protocol\'s current version. If the protocol has since been updated, a small warning appears ("Protocol updated since this was logged") so you know the record and the current protocol have diverged.',
      },
    ],
  },
  {
    id: 'templates',
    icon: ClipboardList,
    title: 'Activity templates',
    content: [
      {
        heading: 'Templates vs protocols',
        text: 'Templates are quick-fill presets for activities — e.g. "always use the same Relion 5 server and storage path". Protocols are full method descriptions with steps, materials, and verification. Use templates for convenience, protocols for documentation.',
      },
      {
        heading: 'Creating a template',
        text: 'Click "Templates" in the Activities card → "+ From type" to save pre-filled values for an existing activity type, or "+ Custom" to create a completely new activity type (e.g. FIB Milling, Western Blot variant) with any fields and dropdown options you need.',
      },
    ],
  },
  {
    id: 'literature',
    icon: BookOpen,
    title: 'Literature',
    content: [
      {
        heading: 'Adding papers',
        text: 'Each project has a Literature tab. Add papers with title, authors, journal, year, DOI, and URL. Papers are stored per project.',
      },
      {
        heading: 'Linking to experiments and activities',
        text: 'In the Edit experiment modal, you can link papers to the whole experiment. Inside each activity, you can also link specific papers. Linked papers appear in the experiment view and in the PDF export.',
      },
    ],
  },
  {
    id: 'calendar',
    icon: CalendarDays,
    title: 'Calendar & planning',
    content: [
      {
        heading: 'Planning ahead',
        text: 'The Calendar tab plans experiments before you run them: title, date, notes, linked protocols, and optionally a linked cell line. "Plan experiment" creates an entry with a planned activity; open the entry and click "Mark done" once you have run it. Older planned items from previous versions were turned into such entries automatically.',
      },
      {
        heading: 'Month and week views',
        text: 'Switch between Month (compact overview, dots per day) and Week (full titles per day) with the toggle in the calendar header. Week view is better for seeing what\'s coming up in the next few days.',
      },
      {
        heading: 'Drag to reschedule',
        text: 'To move a planned activity, open its entry and change the activity date. Old-style planned items (if any are left) can still be dragged onto a different day in the calendar grid.',
      },
      {
        heading: 'Repeating plans',
        text: 'For periodic work like media changes or passaging, set "repeat every N days, for M times" when creating a planned item. LaBook adds one planned activity per date to the same entry — each one can be edited, rescheduled, or deleted on its own; there is no linked recurring series to manage.',
      },
      {
        heading: 'Subscribing from Google/Outlook/Apple Calendar',
        text: 'Click "Subscribe" in the calendar header to copy a link. Paste it into your calendar app\'s "subscribe by URL" / "add calendar by URL" option to see your planned experiments there too. This is one-way — edits still happen in LaBook.',
      },
      {
        heading: 'Overdue plans',
        text: 'A planned item whose date has passed without being converted or marked done is highlighted in red, both on the calendar grid and in the day list.',
      },
    ],
  },
  {
    id: 'cell-lines',
    icon: Dna,
    title: 'Cell lines',
    content: [
      {
        heading: 'Registering a cell line',
        text: 'The Cell Lines tab tracks identity (species, source, Cellosaurus ID, vector/construct), storage location, and current passage. Use the quick-pick suggestions (HEK293T, CHO, Sf9, etc.) to pre-fill common species.',
      },
      {
        heading: 'Lineage',
        text: 'If a line is derived from another one you already track (e.g. a stable clone from a parental line), set "Derived from" — it shows up on the detail view so you can trace where a line came from.',
      },
      {
        heading: 'Seeding, splitting, freeze & thaw events',
        text: 'Log events against a cell line with passage numbers, a vessel-size calculator (seeding density / splitting ratio), structured cell-counter fields (per-instrument live/total/dead concentration, viability, diameter), and freeze/thaw details (method, freezing media, cryovial count) with built-in Mr. Frosty/CoolCell guidance.',
      },
      {
        heading: 'Mycoplasma tracking',
        text: 'Log mycoplasma tests per cell line. A badge shows days since the last negative test and flags it once it is overdue (90-day default).',
      },
      {
        heading: 'Linking a protocol and planning ahead',
        text: 'An event can reference the Cell Culture protocol you followed. You can also plan a future seeding/splitting from the Calendar tab by linking a cell line to a planned experiment.',
      },
    ],
  },
  {
    id: 'samples-inventory',
    icon: TestTube,
    title: 'Samples & inventory',
    content: [
      {
        heading: 'Samples',
        text: 'Register aliquots, grids, or preps as they\'re produced. Set "Derived from" to link a sample back to the sample it was made from (e.g. a concentrated fraction from a raw eluate) — it shows as a "Derived from" column in the table.',
      },
      {
        heading: 'Printing labels',
        text: 'Click the printer icon on any sample to print a label with its name, ID, type, and storage location.',
      },
      {
        heading: 'Shared lab inventory',
        text: 'Materials → Inventory is shared across all users on the same machine/network (reagents, chemicals, consumables). Import or export it as .csv or .xlsx — useful for bulk-editing in a spreadsheet and re-importing, or backing it up.',
      },
      {
        heading: 'Barcode scanning',
        text: 'Use the barcode scan button to look up an inventory item by its vendor barcode (GS1-128 codes are parsed automatically for the stable part of the code, so lot/expiry differences don\'t break matching).',
      },
    ],
  },
  {
    id: 'cluster-log',
    icon: Server,
    title: 'Cluster run log',
    content: [
      {
        heading: 'Why track cluster runs',
        text: 'Analysis → Cluster Log tracks which script ran on which compute node, when, and with what outcome — so you can debug recurring node problems ("does job type X keep failing on node Y specifically?") instead of relying on memory.',
      },
      {
        heading: 'Nodes',
        text: 'Register the nodes you actually use (e.g. "gpu-a") with an optional label for partition/specs. There is no built-in hardware list — you type in your own.',
      },
      {
        heading: 'Runs and filtering',
        text: 'Log a run with tool/script name, node, start/finish time, status (running/success/failed/timeout), and exit info. Filter the run list by node or status to spot a node with a disproportionate failure rate.',
      },
    ],
  },
  {
    id: 'memory',
    icon: Search,
    title: 'Lab Memory & Provenance',
    content: [
      {
        heading: 'Lab Memory: search everything',
        text: 'The "Lab Memory" tab searches your entries, samples and grids, and the jobs of RELION projects, all at once and all on your machine. Type words, "an exact phrase", or combine them with OR. The search index refreshes every time you open the tab.',
      },
      {
        heading: 'Adding RELION projects',
        text: 'Click "Add folder" and pick a RELION project folder; it appears as a chip below the results (× removes it). LaBook only reads the project and never writes into it. Clicking a hit that comes from one of your entries opens that entry.',
      },
      {
        heading: 'Provenance: where did this map come from?',
        text: 'The "Provenance RELION" tab reads a RELION project folder and lists every job with its finish date. Choose a job under "Methods" to limit the text to that job and the jobs it depends on; leave it on "All jobs" for the whole project. "Hash files" adds checksums (slower).',
      },
      {
        heading: 'Methods draft',
        text: 'LaBook writes a Methods paragraph from the real job parameters and the RELION version. Parameters it cannot find are left out, never invented, and if the RELION version is not in the job logs the text says "version not recorded". Always read the draft against what you actually did. Use Copy for the text and JSON for the full record.',
      },
    ],
  },
  {
    id: 'sync',
    icon: RefreshCw,
    title: 'Multiple machines & sync',
    content: [
      {
        heading: 'Working on multiple machines',
        text: 'Install LaBook on your laptop, workstation, and cluster. Each has its own local database. You work where you are — no network required.',
      },
      {
        heading: 'Manual sync via .db import',
        text: 'To bring data from one machine to another: copy your .db file (e.g. via scp or a shared folder), then in LaBook go to any experiment → Activities → "Templates" → "Import from .db". Browse all activities from the other database, select what you want, and import them into your current experiment.',
      },
      {
        heading: 'Where is my database?',
        text: 'Your database is the file [your data folder]/[your name].db, e.g. Lukas.db. You can copy it, back it up, or move it to a new machine. Click the folder icon in the top bar to see your current data folder path.',
      },
    ],
  },
  {
    id: 'pdf',
    icon: FileStack,
    title: 'PDF export',
    content: [
      {
        heading: 'Exporting an experiment',
        text: 'Click "⤓ PDF" in the top bar of any open experiment. The PDF includes all metadata, linked papers, all activities with their fields and notes, and a list of attachments. Activity headers use the correct category colours.',
      },
    ],
  },
]

export function TutorialModal({ onClose, onStartTour }) {
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const [active, setActive] = useState('overview')
  const section = SECTIONS.find(s => s.id === active)

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200,
    }} onClick={onClose}>
      <div style={{
        background: 'var(--surface)', borderRadius: 16, width: 780,
        maxHeight: '88vh', display: 'flex', overflow: 'hidden',
        boxShadow: '0 8px 40px rgba(0,0,0,.18)',
      }} onClick={e => e.stopPropagation()}>

        {/* Sidebar nav */}
        <div style={{ width: 200, background: '#111827', padding: '20px 0', flexShrink: 0, overflowY: 'auto' }}>
          <div style={{ padding: '0 16px 16px', borderBottom: '1px solid rgba(255,255,255,.08)', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>LaBook tutorial</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)', marginTop: 2 }}>Click a topic to learn more</div>
          </div>
          {onStartTour && <div style={{ padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,.4)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Guided tours</div>
            {Object.entries(TOURS).map(([k, v]) => (
              <button key={k} className="btn btn-sm" style={{ textAlign: 'left' }} onClick={() => onStartTour(k)}>{v.label}</button>
            ))}
          </div>}
          {SECTIONS.map(s => (
            <div key={s.id} onClick={() => setActive(s.id)} style={{
              padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
              background: active === s.id ? 'rgba(255,255,255,.1)' : 'transparent',
              borderLeft: active === s.id ? '2px solid #1d4ed8' : '2px solid transparent',
              transition: 'all .13s',
            }}>
              <span style={{ fontSize: 14, display: 'flex' }}><s.icon size={14} /></span>
              <span style={{ fontSize: 12, color: active === s.id ? '#fff' : 'rgba(255,255,255,.55)', fontWeight: active === s.id ? 500 : 400 }}>
                {s.title}
              </span>
            </div>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
            <div>
              <div style={{ display: 'flex', marginBottom: 4 }}><section.icon size={20} /></div>
              <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text)' }}>{section.title}</div>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text3)', padding: '4px 8px', display: 'flex' }}><X size={16} /></button>
          </div>

          {section.content.map((item, i) => (
            <div key={i} style={{ marginBottom: 20, paddingBottom: 20, borderBottom: i < section.content.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>{item.heading}</div>
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>{item.text}</div>
            </div>
          ))}

          {/* Protocol template download */}
          {active === 'protocols' && (
            <div style={{ background: 'var(--blue-lt)', border: '1px solid var(--blue)', borderRadius: 10, padding: '14px 16px', marginTop: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--blue)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Download protocol template</div>
              <div style={{ fontSize: 12, color: 'var(--blue-dk)', lineHeight: 1.65, marginBottom: 10 }}>
                A ready-to-fill Markdown template with all required frontmatter fields and example sections. Open it in any text editor (VS Code, Obsidian, TextEdit).
              </div>
              <button
                onClick={() => {
                  const template = `---
title: Your Protocol Title
type: Protein Purification
author: Lukas
date: ${localDate()}
version: 1
verified_by: Lukas
verified_date: ${localDate()}
verification_note: Tested 3x — describe conditions here
tags: your, tags, here
---

## Description
Brief description of what this protocol achieves and when to use it.

## Materials
- Item 1 (supplier, catalog number)
- Item 2
- Buffer A: 50 mM HEPES pH 7.5, 300 mM NaCl

## Steps
1. First step — be specific with volumes and times
2. Second step
3. Third step

## Notes
- Tip or caveat 1
- Tip or caveat 2

## Changelog
- v1 (${localDate()}, Lukas): Initial version
`
                  const blob = new Blob([template], { type: 'text/markdown' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url; a.download = 'protocol_template.md'; a.click()
                  URL.revokeObjectURL(url)
                }}
                style={{
                  padding: '8px 14px', background: 'var(--blue)', color: '#fff',
                  border: 'none', borderRadius: 7, fontSize: 12, fontWeight: 500,
                  cursor: 'pointer', fontFamily: 'var(--font)',
                }}>
                ⤓ Download protocol_template.md
              </button>
            </div>
          )}

          <div style={{ marginTop: 24, padding: '10px 14px', background: 'var(--surface2)', borderRadius: 8, fontSize: 11, color: 'var(--text4)', lineHeight: 1.6 }}>
            LaBook is a local lab notebook: your data is stored on your own machine. Optional features (AI assistant, shared inventory, phone scanning) only send data where you switch them on. Bugs and questions: github.com/LUKASinScience/LaBook/issues. Version {__APP_VERSION__}.
          </div>
        </div>
      </div>
    </div>
  )
}