import { useState, useEffect, useRef } from 'react'
import { LayoutDashboard, TestTube, BookOpen, FileText, Calendar, Package, BarChart3, Filter, FlaskConical, FolderOpen, Wrench, Dna, LayoutGrid, Inbox, CalendarClock, Search, GitBranch, NotebookText } from 'lucide-react'

// One list drives the two-row nav and the Ctrl/Cmd+K palette. `group` is the top-row chip.
export const TAB_GROUPS = [
  { id: 'lab', label: 'Lab', tabs: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, title: 'Overview of this project: recent entries, upcoming plans, stats' },
    { id: 'experiment', label: 'Experiment', icon: FlaskConical, title: "The current entry's activities, notes and attachments" },
    { id: 'calendar', label: 'Calendar', icon: Calendar, title: 'Plan upcoming experiments and view the schedule' },
    { id: 'log', label: 'Timestamps & Logs', icon: NotebookText, title: 'Quick bench notes and time tracking, filed by day or by entry' },
    { id: 'inbox', label: 'Inbox', icon: Inbox, title: 'Quick capture from the phone: photos, voice, notes' },
    { id: 'literature', label: 'Literature', icon: BookOpen, title: 'Papers linked to this project', count: 'papers' },
    { id: 'memory', label: 'Lab Memory', icon: Search, title: 'Search across entries, protocols and processing jobs' },
    { id: 'vault', label: 'Files', icon: FolderOpen, title: 'Browse and manage uploaded files', action: 'vault' },
  ] },
  { id: 'wet', label: 'Wet lab', tabs: [
    { id: 'protocols', label: 'Protocols', icon: FileText, title: 'Written protocols/SOPs to attach to entries', count: 'protocols' },
    { id: 'cell-lines', label: 'Cell Lines', icon: Dna, title: 'Cell line inventory: passages, mycoplasma tests, lineage' },
    { id: 'purification', label: 'Purification', icon: Filter, title: 'Purification workflow: lysis, tests after each step, reference comparison, save as protocol' },
  ] },
  { id: 'cryo', label: 'Cryo-EM', tabs: [
    { id: 'grids', label: 'Grids', icon: LayoutGrid, title: 'Cryo-EM grid storage: boxes, slots, screening status' },
    { id: 'provenance', label: 'Provenance RELION', icon: GitBranch, title: 'Provenance record and Methods draft for a RELION project' },
  ] },
  { id: 'inv', label: 'Inventory', tabs: [
    { id: 'materials', label: 'Materials', icon: Package, title: 'Inventory: reagents, stocks, orders' },
    { id: 'samples', label: 'Samples', icon: TestTube, title: 'Track physical samples and their lineage' },
    { id: 'devices', label: 'Devices', icon: CalendarClock, title: 'Book shared equipment, conflicts are detected' },
  ] },
  { id: 'comp', label: 'Computational & analysis', tabs: [
    { id: 'analysis', label: 'Analysis', icon: BarChart3, title: 'Analysis tools: compute jobs, figures, chromatography' },
    { id: 'tools', label: 'Tools', icon: Wrench, title: 'AI assistant and lab utilities' },
  ] },
]
// On a phone only what is needed at the bench: notes/logs, inbox, protocols, purification workflow, and
// Materials (barcode scanner). Everything else stays on the desktop.
export const PHONE_TAB_IDS = ['log', 'inbox', 'protocols', 'purification', 'materials']
export const PhoneHome = ({ setTab }) => (
  <div className="ed-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'start', alignContent: 'start' }}>
    {ALL_TABS.filter(t => PHONE_TAB_IDS.includes(t.id)).map(t => { const Icon = t.icon; return (
      <button key={t.id} className="card" onClick={() => setTab(t.id)}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '22px 8px', cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'var(--font)', color: 'var(--text)' }}>
        <Icon size={26} color="var(--blue)" /> {t.label}
      </button>) })}
  </div>
)
export const isPhone = () => window.matchMedia('(max-width: 700px)').matches
export const ALL_TABS = TAB_GROUPS.flatMap(g => g.tabs.map(t => ({ ...t, group: g.id, groupLabel: g.label })))

const chip = (active) => ({
  display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: 12,
  fontWeight: active ? 600 : 400, borderRadius: 5, cursor: 'pointer', fontFamily: 'var(--font)',
  border: active ? '1px solid var(--blue)' : '1px solid var(--border)',
  background: active ? 'var(--blue)' : 'transparent', color: active ? '#fff' : 'var(--text3)',
})

export function TabNav({ tab, setTab, onOpenVault, counts }) {
  const cur = ALL_TABS.find(t => t.id === tab)
  const [phone, setPhone] = useState(isPhone)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 700px)'), h = () => setPhone(m.matches)
    m.addEventListener('change', h); return () => m.removeEventListener('change', h)
  }, [])
  const [grp, setGrp] = useState(cur?.group || 'lab')
  useEffect(() => { if (cur) setGrp(cur.group) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  const group = phone ? { id: 'phone', tabs: ALL_TABS.filter(t => PHONE_TAB_IDS.includes(t.id)) }
    : TAB_GROUPS.find(g => g.id === grp) || TAB_GROUPS[0]
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 860px)').matches)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 860px)'), h = () => setNarrow(m.matches)
    m.addEventListener('change', h); return () => m.removeEventListener('change', h)
  }, [])
  const go = (t) => { if (narrow) setOpen(false); t.action === 'vault' ? onOpenVault() : setTab(t.id) }
  if (phone) return (
    <div className="tabnav" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {tab !== 'home' && <button className="btn btn-sm" onClick={() => setTab('home')}>‹ Home</button>}
      <strong style={{ fontSize: 14 }}>{tab === 'home' ? 'LaBook' : cur?.label}</strong>
    </div>
  )
  return (
    <div className="tabnav" data-tour="tabs" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: '1 1 420px' }}>
      {narrow && (
        <button className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ alignSelf: 'flex-start' }}>
          {cur?.label || 'Menu'} {open ? '▴' : '▾'}
        </button>
      )}
      {(!narrow || open) && <>
      {!phone && <div role="tablist" aria-label="Areas" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {TAB_GROUPS.map(g => (
          <button key={g.id} role="tab" data-tour={`grp-${g.id}`} aria-selected={g.id === grp}
            onClick={() => { setGrp(g.id); if (!g.tabs.some(t => t.id === tab)) go(g.tabs[0]) }}
            style={{ ...chip(g.id === grp), fontWeight: 600 }}>{g.label}</button>
        ))}
      </div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
        {group.tabs.map(t => {
          const Icon = t.icon, active = t.id === tab
          const n = t.count ? counts?.[t.count] : null
          return (
            <button key={t.id} data-tour={`tab-${t.id}`} title={t.title} aria-current={active ? 'page' : undefined} onClick={() => go(t)}
              style={{ ...chip(false), border: 'none', fontWeight: active ? 600 : 400,
                background: active ? 'var(--blue-lt, #dbeafe)' : 'transparent', color: active ? 'var(--blue)' : 'var(--text3)',
                boxShadow: active ? 'inset 0 -2px 0 var(--blue)' : 'none', borderRadius: 4 }}>
              <Icon size={13} /> {t.label}{n != null ? ` (${n})` : ''}
            </button>
          )
        })}
        {!phone && <span data-tour="palette" className="kbd-hint" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text3)' }}>Ctrl/⌘ K to jump anywhere</span>}
      </div>
      </>}
    </div>
  )
}

// Ctrl/Cmd+K: type to jump to a tab or an experiment.
export function CommandPalette({ entries, setTab, onOpenVault, onSelectEntry, onNewExperiment, onClose }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const ref = useRef()
  useEffect(() => { const opener = document.activeElement; ref.current?.focus(); return () => opener?.focus?.() }, [])
  const needle = q.trim().toLowerCase()
  const items = [
    ...(onNewExperiment ? [{ key: 'new', label: 'New experiment', hint: 'Action', run: onNewExperiment }] : []),
    ...ALL_TABS.map(t => ({ key: 't' + t.id, label: t.label, hint: t.groupLabel, run: () => (t.action === 'vault' ? onOpenVault() : setTab(t.id)) })),
    ...(entries || []).map(e => ({ key: 'e' + e.id, label: e.title, hint: 'Experiment · ' + (e.entry_date || ''), run: () => { onSelectEntry(e); setTab('experiment') } })),
  ].filter(x => !needle || x.label.toLowerCase().includes(needle)).slice(0, 12)
  const pick = (x) => { x?.run(); onClose() }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '12vh' }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Jump to" style={{ width: 'min(520px, 92vw)', background: 'var(--surface)', borderRadius: 'var(--r-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
        <input ref={ref} role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[i] ? 'pal-' + items[i].key : undefined} aria-label="Jump to a tab or experiment" value={q} placeholder="Jump to a tab or experiment…" onChange={e => { setQ(e.target.value); setI(0) }}
          onKeyDown={e => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') { e.preventDefault(); setI(v => Math.min(v + 1, items.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setI(v => Math.max(v - 1, 0)) }
            else if (e.key === 'Enter') pick(items[i])
          }}
          style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 14, border: 'none', borderBottom: '1px solid var(--border)', outline: 'none', background: 'transparent', fontFamily: 'var(--font)' }} />
        <div id="palette-list" role="listbox" style={{ maxHeight: 320, overflowY: 'auto' }}>
          {items.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--text3)' }}>No match.</div>}
          {items.map((x, n) => (
            <div key={x.key} id={'pal-' + x.key} role="option" aria-selected={n === i} onClick={() => pick(x)} onMouseEnter={() => setI(n)}
              style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 14px', fontSize: 13, cursor: 'pointer', background: n === i ? 'var(--surface2)' : 'transparent' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.label}</span>
              <span style={{ fontSize: 11, color: 'var(--text3)', whiteSpace: 'nowrap' }}>{x.hint}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
