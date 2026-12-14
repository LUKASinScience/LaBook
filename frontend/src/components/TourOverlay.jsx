import { useState, useEffect, useLayoutEffect } from 'react'

// go: data-tour markers to click first (area chip, then tab) so the target is on screen.
export const TOURS = {
  start: { area: 'Start', label: 'Getting started', desc: 'Your first experiment in four steps.', steps: [
    { t: 'new', title: 'New experiment', text: 'Start here: one experiment per question or day at the bench.' },
    { t: 'activity', go: ['grp-lab', 'tab-experiment'], title: 'Add activity', text: 'Inside an experiment, add one activity per method you run (PCR, gel, purification…).' },
    { t: 'tabs', title: 'Tab groups', text: 'Lab, Wet lab, Cryo-EM, Inventory and Analysis: pick a group, then a tab.' },
    { t: 'palette', title: 'Jump anywhere', text: 'Press Ctrl/⌘ K and type to open any tab or experiment.' },
  ] },
  lab: { area: 'Lab', label: 'Lab: the daily workflow', desc: 'Dashboard, experiment, calendar, notebook, inbox, literature, search, files.', steps: [
    { t: 'tab-dashboard', go: ['grp-lab', 'tab-dashboard'], title: 'Dashboard', text: 'Today\'s plans, expiring samples, missing materials and recent compute jobs at a glance.' },
    { t: 'tab-experiment', go: ['grp-lab', 'tab-experiment'], title: 'Experiment', text: 'The open entry: info, protocols, activities and attachments.' },
    { t: 'tab-calendar', go: ['grp-lab', 'tab-calendar'], title: 'Calendar', text: 'Plan experiments before you run them and turn them into real entries.' },
    { t: 'tab-log', go: ['grp-lab', 'tab-log'], title: 'Timestamps & Logs', text: 'Quick bench notes and time tracking, filed by day or by entry.' },
    { t: 'tab-inbox', go: ['grp-lab', 'tab-inbox'], title: 'Inbox', text: 'Photos, voice and notes captured on the phone wait here until you file them.' },
    { t: 'tab-literature', go: ['grp-lab', 'tab-literature'], title: 'Literature', text: 'Papers for this project, linked to experiments and activities.' },
    { t: 'tab-memory', go: ['grp-lab', 'tab-memory'], title: 'Lab Memory', text: 'Search across entries, protocols and processing jobs.' },
    { t: 'tab-vault', go: ['grp-lab'], title: 'Files', text: 'Browse and manage uploaded files and see where everything is stored.' },
  ] },
  wet: { area: 'Wet lab', label: 'Wet lab: protocols and templates', desc: 'Write or upload protocols, follow them in an experiment, reuse templates.', steps: [
    { t: 'tab-protocols', go: ['grp-wet', 'tab-protocols'], title: 'Protocols', text: 'Written methods and SOPs. Upload a .md file (interactive) or a .pdf (reference), or create one here.' },
    { t: 'follow', go: ['grp-lab', 'tab-experiment'], title: 'Follow a protocol', text: 'Link a protocol to the open experiment. Its steps become a checklist you tick off while you work.' },
    { t: 'templates', go: ['grp-lab', 'tab-experiment'], title: 'Activity templates', text: 'Quick-fill presets for activities, for example always the same instrument and path.' },
  ] },
  cells: { area: 'Wet lab', label: 'Cell culture setup', desc: 'Register cell lines, log passages and plan the next split.', steps: [
    { t: 'tab-cell-lines', go: ['grp-wet', 'tab-cell-lines'], title: 'Cell lines', text: 'One entry per line: species, source, passage, media, storage place and where it was derived from.' },
    { t: 'cl-new', go: ['grp-wet', 'tab-cell-lines'], title: 'Register a line', text: 'Pick HEK293T, CHO, Sf9 and others from the quick list. Then log seedings, splits, cell counts, freezes and thaws as events; mycoplasma tests show a badge.' },
    { t: 'activity', go: ['grp-lab', 'tab-experiment'], title: 'Cell Culture activity', text: 'In an experiment, add a Cell Culture activity for the day at the bench: cell line, passage, media, confluence, incubator.' },
    { t: 'tab-calendar', go: ['grp-lab', 'tab-calendar'], title: 'Plan the next passage', text: 'A planned experiment can link a cell line; use the repeat option for routine splitting.' },
  ] },
  cryo: { area: 'Cryo-EM', label: 'Cryo-EM: grids and provenance', desc: 'Grid storage, RELION provenance and importing processing jobs.', steps: [
    { t: 'tab-grids', go: ['grp-cryo', 'tab-grids'], title: 'Grids', text: 'Cryo-EM grid storage: boxes, slots and screening status.' },
    { t: 'tab-provenance', go: ['grp-cryo', 'tab-provenance'], title: 'Provenance RELION', text: 'A provenance record and a Methods draft for a RELION project.' },
    { t: 'an-new', go: ['grp-comp', 'tab-analysis'], title: 'RELION jobs', text: 'New Analysis logs a processing job, for example a RELION job folder, with its parameters. Import the folder to keep the step.' },
  ] },
  inventory: { area: 'Inventory', label: 'Inventory, stocks, orders', desc: 'Reagents, order list, stock solutions, samples and shared devices.', steps: [
    { t: 'tab-materials', go: ['grp-inv', 'tab-materials'], title: 'Materials', text: 'Reagents, stocks and the order list live here.' },
    { t: 'mat-orders', go: ['grp-inv', 'tab-materials', 'mat-orders'], title: 'Order list', text: 'Materials your linked protocols need and your inventory is missing; export it when you order.' },
    { t: 'mat-stocks', go: ['grp-inv', 'tab-materials', 'mat-stocks'], title: 'Stocks', text: 'Buffers and working solutions you prepared: concentration, volume, storage place and expiry. Shared with the lab.' },
    { t: 'tab-samples', go: ['grp-inv', 'tab-samples'], title: 'Samples', text: 'Track physical samples and their lineage.' },
    { t: 'tab-devices', go: ['grp-inv', 'tab-devices'], title: 'Devices', text: 'Book shared equipment; conflicts are detected.' },
  ] },
  analysis: { area: 'Analysis', label: 'Analysis and ÄKTA', desc: 'Compute jobs, ÄKTA chromatography, calculators.', steps: [
    { t: 'tab-analysis', go: ['grp-comp', 'tab-analysis'], title: 'Analysis', text: 'Compute jobs and figures for the project.' },
    { t: 'an-chrom', go: ['grp-comp', 'tab-analysis', 'an-chrom'], title: 'Chromatography', text: 'Import an ÄKTA run to look at the curve, peaks and fractions.' },
    { t: 'tab-tools', go: ['grp-comp', 'tab-tools'], title: 'Tools', text: 'Calculators and the optional AI assistant.' },
  ] },
  phone: { area: 'Phone', label: 'Phone: scanner, protocols, notes', desc: 'Pair your phone for the barcode scanner, protocols and notes at the bench.', steps: [
    { t: 'phone', title: 'Open LaBook on your phone', text: 'Turn on phone scanning in the sidebar, then scan the QR code with your phone camera. Same WiFi only; nothing leaves your network.' },
    { t: 'tab-materials', go: ['grp-inv', 'tab-materials'], title: 'Barcode scanner', text: 'On the phone, open Materials and use the camera button to scan reagent barcodes into the inventory.' },
    { t: 'tab-protocols', go: ['grp-wet', 'tab-protocols'], title: 'Protocol at the bench', text: 'Open a protocol on the phone and follow it step by step while you work.' },
    { t: 'tab-log', go: ['grp-lab', 'tab-log'], title: 'Notebook notes', text: 'Quick bench notes and timestamps, filed by day or by entry. Photos and voice notes land in the Inbox.' },
  ] },
}

export function TourOverlay({ tour = 'start', onClose, onAllTours }) {
  const STEPS = (TOURS[tour] || TOURS.start).steps
  const [i, setI] = useState(0)
  const [r, setR] = useState(null)
  const s = STEPS[i]
  useLayoutEffect(() => {
    let dead = false
    const measure = () => {
      const b = document.querySelector(`[data-tour="${s.t}"]`)?.getBoundingClientRect()
      if (!dead) setR(b && b.width ? b : null) // missing/hidden target (no experiment open, mobile): centered card
    }
    // click through area chip and tab, one frame apart so the next button exists
    ;(s.go || []).forEach((m, k) => setTimeout(() => document.querySelector(`[data-tour="${m}"]`)?.click(), k * 60))
    measure(); const t = setTimeout(measure, (s.go?.length || 0) * 60 + 80)
    return () => { dead = true; clearTimeout(t) }
  }, [i, tour]) // eslint-disable-line react-hooks/exhaustive-deps
  const W = 280
  const pos = r
    ? { left: Math.min(Math.max(8, r.left), window.innerWidth - W - 8), top: r.bottom + 10 > window.innerHeight - 230 ? Math.max(8, r.top - 190) : r.bottom + 10 }
    : { left: Math.max(8, (window.innerWidth - W) / 2), top: window.innerHeight / 3 }
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const last = i === STEPS.length - 1
  return (
    <div role="dialog" aria-modal="true" aria-label="Quick tour" onKeyDown={e => { if (e.key !== 'Tab') return; const b = [...e.currentTarget.querySelectorAll('button')]; const a = document.activeElement; if (!b.length) return; if (e.shiftKey && a === b[0]) { e.preventDefault(); b[b.length - 1].focus() } else if (!e.shiftKey && a === b[b.length - 1]) { e.preventDefault(); b[0].focus() } }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000 }}>
      {r
        ? <div style={{ position: 'fixed', left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8,
            borderRadius: 'var(--r-md)', boxShadow: '0 0 0 9999px rgba(17,24,39,.45)', border: '2px solid var(--blue)', pointerEvents: 'none' }} />
        : <div style={{ position: 'fixed', inset: 0, background: 'rgba(17,24,39,.45)' }} />}
      <div style={{ position: 'fixed', ...pos, width: W, maxWidth: 'calc(100vw - 16px)', background: 'var(--surface)',
        border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', padding: 14, boxShadow: '0 8px 24px rgba(0,0,0,.2)' }}>
        <div style={{ fontSize: 11, color: 'var(--text4)', marginBottom: 4 }}>Step {i + 1} of {STEPS.length}</div>
        <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)', marginBottom: 4 }}>{s.title}</div>
        <div style={{ fontSize: 13, color: 'var(--text3)', lineHeight: 1.45, marginBottom: 12 }}>{s.text}</div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={onClose}>Skip</button>
          {last && <button className="btn btn-sm" onClick={() => { onClose(); onAllTours() }}>All tours…</button>}
          <button className="btn btn-primary btn-sm" autoFocus style={{ marginLeft: 'auto' }}
            onClick={() => last ? onClose() : setI(i + 1)}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}
