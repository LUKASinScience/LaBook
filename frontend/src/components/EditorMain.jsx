import { localDate } from '../utils/constants.js'
import { useState, useRef, useEffect, Fragment } from 'react'
import { FileText, Calendar, Package, FlaskConical, Check, XCircle, Minus, AlertTriangle, NotebookText, Menu, Image, Paperclip, Download, Trash2, ScrollText, Receipt, ClipboardList, FolderOpen, Folder, Pencil, Copy } from 'lucide-react'
import { GridsPanel } from './GridsPanel.jsx'
import { InboxPanel } from './InboxPanel.jsx'
import { BookingPanel } from './BookingPanel.jsx'
import { EntryMetaBar } from './EntryMetaBar.jsx'
import { BenchLogPanel } from './BenchLogPanel.jsx'
import { updateEntry, uploadAttachment, deleteAttachment, deleteEntry, pdfUrl, getEntry, duplicateEntry, exportEntryAsMarkdown, moveActivity } from '../utils/api.js'
import { getActivityColor, getActivityCategory } from '../utils/constants.js'
import { ActivityModal } from './ActivityModal.jsx'
import { EntryEditorModal } from './EntryEditorModal.jsx'
import { LiteratureTab } from './LiteratureTab.jsx'
import { ProtocolsPanel, ProtocolPicker } from './ProtocolsPanel.jsx'
import { TemplateImportModal } from './TemplateImportModal.jsx'
import { CalendarPanel } from './CalendarPanel.jsx'
import { MaterialsPanel } from './MaterialsPanel.jsx'
import { AnalysisPanel } from './AnalysisPanel.jsx'
import { SamplesPanel } from './SamplesPanel.jsx'
import { CellLinesPanel } from './CellLinesPanel.jsx'
import { PurificationWorkflow } from './PurificationWorkflow.jsx'
import { DashboardPanel } from './DashboardPanel.jsx'
import { ToolsPanel } from './ToolsPanel.jsx'
import { MemoryPanel } from './MemoryPanel.jsx'
import { ProvenancePanel } from './ProvenancePanel.jsx'
import { TabNav, CommandPalette, isPhone, PhoneHome } from './TabNav.jsx'

function fmtDate(d) {
  if (!d) return ''
  return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
function fmtShort(d) {
  if (!d) return ''
  return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
function fmtBytes(b) {
  if (!b) return ''
  if (b < 1024) return `${b} B`
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1048576).toFixed(1)} MB`
}
function actDuration(date, startTime, endTime) {
  if (!startTime || !endTime) return null
  const mins = Math.round((new Date(`${date}T${endTime}`) - new Date(`${date}T${startTime}`)) / 60000)
  if (mins < 0) return null
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`
}

function ActivityBlock({ act, idx, total, entryId, others, onEdit, onDelete, onMove, onMoveTo, onStop, onDone }) {
  const [collapsed, setCollapsed] = useState(false)
  const color = getActivityColor(act.type)
  const cat = getActivityCategory(act.type)
  const details = act.details || {}
  const files = act.files || []
  const notes = details['Notes']
  const cmd = details['Command']
  const reg = Object.entries(details).filter(([k, v]) => k !== 'Notes' && k !== 'Command' && v)
  const duration = actDuration(act.date, act.start_time, act.end_time)

  return (
    <div className="act-block">
      <div className="act-hdr" style={{ background: color.bg }}>
        <div className="act-hdr-left" onClick={() => setCollapsed(x => !x)}>
          <span className="act-chevron">{collapsed ? '▶' : '▼'}</span>
          <span className="act-category-badge" style={{ background: 'rgba(0,0,0,.22)' }}>{cat.label}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{act.type}</span>
          {act.date && (
            <span style={{ fontSize: 10, opacity: .65, fontWeight: 400, marginLeft: 4, whiteSpace: 'nowrap' }}>
              · {fmtShort(act.date)}
            </span>
          )}
          {act.start_time && (
            <span style={{ fontSize: 10, opacity: .8, fontWeight: 400, marginLeft: 4, whiteSpace: 'nowrap' }}>
              · {act.start_time}{act.end_time ? `–${act.end_time} (${duration})` : ' · running'}
            </span>
          )}
        </div>
        <div className="act-hdr-btns">
          {act.status === 'planned' && <span className="act-category-badge" style={{ background: 'var(--amber)', color: '#000' }}>Planned</span>}
          {act.status === 'planned' && <button className="act-hdr-btn" style={{ padding: '0 8px', width: 'auto', fontSize: 11 }} onClick={onDone}>Mark done</button>}
          {act.start_time && !act.end_time && <button className="act-hdr-btn" style={{ padding: '0 8px', width: 'auto', fontSize: 11 }} onClick={onStop}>Stop</button>}
          {idx > 0 && <button className="act-hdr-btn" onClick={() => onMove(-1)}>↑</button>}
          {idx < total - 1 && <button className="act-hdr-btn" onClick={() => onMove(1)}>↓</button>}
          {others?.length > 0 && (
            <select className="act-hdr-btn" aria-label="Move to another experiment" value="" onChange={e => e.target.value && onMoveTo(Number(e.target.value))}
              style={{ padding: '0 4px', width: 'auto', fontSize: 11, maxWidth: 110, color: '#fff', background: 'rgba(0,0,0,.22)' }}>
              <option value="">Move to…</option>
              {others.map(o => <option key={o.id} value={o.id} style={{ color: '#000' }}>{o.title} ({o.entry_date})</option>)}
            </select>
          )}
          <button className="act-hdr-btn" style={{ padding: '0 8px', width: 'auto', fontSize: 11 }} onClick={onEdit}>Edit</button>
          <button className="act-hdr-btn" onClick={onDelete}>×</button>
        </div>
      </div>

      {!collapsed && (
        <div className="act-body-inner" style={{ background: color.light }}>
          {reg.length > 0 && (
            <div className="act-fields">
              {reg.map(([k, v]) => (
                <Fragment key={k}><span className="act-field-key">{k}</span>
                <span className="act-field-val">{v}</span></Fragment>
              ))}
            </div>
          )}
          {cmd && <><div className="act-code-label">Command</div><div className="act-code">{cmd}</div></>}
          {notes && <div className="act-notes">{notes}</div>}
          {files.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 4 }}>Files</div>
              {files.map((f, i) => {
                const isJobFile = ['job-script', 'job-log', 'job-output'].includes(f.tag)
                const href = isJobFile
                  ? `/api/entries/${entryId}/jobs/${f.bundle_id}/${encodeURIComponent(f.name)}`
                  : `/api/entries/${entryId}/attachments/${encodeURIComponent(f.name)}`
                const Icon = f.tag === 'pytom-log' ? FileText
                  : f.tag === 'job-script' ? ScrollText : f.tag === 'job-log' ? Receipt : f.tag === 'job-output' ? Package : Image
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, marginBottom: 2 }}>
                    <span style={{ display:'flex' }}><Icon size={12} /></span>
                    <a href={href} download={f.name} style={{ color: 'var(--blue)' }}>{f.name}</a>
                    {f.tag === 'pytom-log' && <span style={{ fontSize: 9, color: '#6d28d9', background: '#ede9fe', padding: '1px 4px', borderRadius: 3 }}>PyTom2relay</span>}
                    {isJobFile && <span style={{ fontSize: 9, color: '#0369a1', background: '#e0f2fe', padding: '1px 4px', borderRadius: 3 }}>vault</span>}
                  </div>
                )
              })}
            </div>
          )}
          {!reg.length && !cmd && !notes && !files.length && (
            <div style={{ fontSize: 11, color: 'var(--text4)', fontStyle: 'italic' }}>No details entered.</div>
          )}
        </div>
      )}
    </div>
  )
}

export function EditorMain({ entry, entries, planned, papers, protocols, projectId, user, onEntryChange, onEntryDelete, onPapersChange, onProtocolsChange, onPlannedChange, onSelectEntry, onEntryListUpdate, pendingActivity, onPendingActivityHandled, onCreateEntry, onNewExperiment, onDuplicated, onOpenVault, toast }) {
  const [tab, setTab] = useState(() => (isPhone() ? 'home' : 'dashboard')) // phone: tile overview (see TabNav PHONE_TAB_IDS)
  const [palette, setPalette] = useState(false)
  useEffect(() => {
    if (!pendingActivity || entry?.id !== pendingActivity) return
    setTab('experiment'); setEditingAct(null); setActInitial(null); setShowActModal(true); onPendingActivityHandled?.()
  }, [pendingActivity, entry?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(v => !v) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  const [showActModal, setShowActModal] = useState(false)
  const [editingAct, setEditingAct] = useState(null)
  const [actInitial, setActInitial] = useState(null)   // prefilled from template
  const [showEntryEdit, setShowEntryEdit] = useState(false)
  const [showTplModal, setShowTplModal] = useState(false)
  const [showProtocolPicker, setShowProtocolPicker] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef()

  // When a template is chosen: open ActivityModal pre-filled
  const handleUseTemplate = (tpl) => {
    setActInitial({
      type: tpl.activity_type,
      date: localDate(),
      details: tpl.fields || {},
      files: [],
      paper_ids: [],
    })
    setEditingAct(null)
    setShowTplModal(false)
    setShowActModal(true)
  }

  const handleImported = async () => {
    if (!entry) return
    const fresh = await getEntry(entry.id)
    onEntryChange(fresh)
    toast('Activities imported')
  }

  if (!entry) return (
    <div className="editor-main" style={{ display: 'flex', flexDirection: 'column' }}>
      {palette && <CommandPalette entries={entries} setTab={setTab} onOpenVault={onOpenVault} onSelectEntry={onSelectEntry} onNewExperiment={onNewExperiment} onClose={() => setPalette(false)} />}
      <div style={{ minHeight: 'var(--top-h)', background: 'var(--surface)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', padding: '6px 16px', gap: 6 }}>
        <TabNav tab={tab} setTab={setTab} onOpenVault={onOpenVault} counts={{ papers: (papers||[]).length, protocols: (protocols||[]).length }} />
      </div>
      {tab === 'home'
        ? <PhoneHome setTab={setTab} />
        : tab === 'dashboard'
        ? <DashboardPanel entries={entries||[]} planned={planned||[]} protocols={protocols||[]} projectId={projectId} user={user} onNewExperiment={onNewExperiment} onSelectEntry={onSelectEntry} onSwitchTab={setTab} toast={toast} />
        : tab === 'protocols'
        ? <ProtocolsPanel user={user} protocols={protocols||[]} entries={entries||[]} onSelectEntry={onSelectEntry} onProtocolsChange={onProtocolsChange} toast={toast} />
        : tab === 'literature'
        ? <div className="ed-body"><LiteratureTab papers={papers||[]} projectId={projectId} onPapersChange={onPapersChange} toast={toast} /></div>
        : tab === 'calendar'
        ? <CalendarPanel entries={entries||[]} planned={planned||[]} protocols={protocols||[]} projectId={projectId} onChange={onPlannedChange} onOpenEntry={e => { onSelectEntry(e); setTab('experiment') }} onNewExperiment={onNewExperiment} toast={toast} />
        : tab === 'materials'
        ? <MaterialsPanel user={user} toast={toast} />
        : tab === 'analysis'
        ? <AnalysisPanel entries={entries||[]} protocols={protocols||[]} projectId={projectId} onEntryChange={onEntryChange} onCreateEntry={onCreateEntry} onSwitchTab={setTab} toast={toast} />
        : tab === 'samples'
        ? <SamplesPanel projectId={projectId} entries={entries||[]} onSelectEntry={onSelectEntry} toast={toast} />
        : tab === 'cell-lines'
        ? <CellLinesPanel projectId={projectId} protocols={protocols||[]} toast={toast} />
        : tab === 'purification'
        ? <div className="ed-body"><PurificationWorkflow toast={toast} projectId={projectId} onProtocolsChange={onProtocolsChange} /></div>
        : tab === 'grids'
        ? <GridsPanel projectId={projectId} toast={toast} />
        : tab === 'inbox'
        ? <InboxPanel projectId={projectId} entries={entries||[]} onAssigned={(id) => getEntry(id).then(onEntryChange).catch(() => {})} toast={toast} />
        : tab === 'devices'
        ? <BookingPanel projectId={projectId} toast={toast} />
        : tab === 'log'
        ? <BenchLogPanel projectId={projectId} entries={entries||[]} onEntryChange={onEntryChange} toast={toast} />
        : tab === 'tools'
        ? <div className="ed-body"><ToolsPanel toast={toast} projectId={projectId} /></div>
        : tab === 'memory'
        ? <MemoryPanel entries={entries||[]} onSelectEntry={onSelectEntry} onSwitchTab={setTab} toast={toast} />
        : tab === 'provenance'
        ? <ProvenancePanel projectId={projectId} onSaved={onDuplicated} toast={toast} />
        : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="ed-empty">
              <div style={{ display: "flex", justifyContent: "center", opacity: .5 }}><FlaskConical size={36} /></div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text2)' }}>No experiment selected</div>
              <div style={{ fontSize: 12, color: 'var(--text4)', textAlign: 'center', maxWidth: 240, lineHeight: 1.6 }}>
                Select an experiment from the list (on a phone: tap the project name at the top) or create a new one.
              </div>
              {onNewExperiment && <button className="btn btn-primary" onClick={onNewExperiment} style={{ marginTop: 8 }}>New experiment</button>}
            </div>
          </div>
        )}
    </div>
  )

  const saveAct = async (actData) => {
    const acts = [...(entry.activities || [])]
    editingAct !== null ? acts[editingAct.idx] = actData : acts.push(actData)
    try {
      const u = await updateEntry(entry.id, { ...entry, activities: acts })
      onEntryChange(u)
      toast(editingAct ? 'Activity updated' : 'Activity added')
    } catch (e) { toast(e.message, 'error') }
    setShowActModal(false); setEditingAct(null); setActInitial(null)
  }

  const removeAct = async (idx) => {
    if (!confirm('Remove this activity?')) return
    const acts = entry.activities.filter((_, i) => i !== idx)
    try { const u = await updateEntry(entry.id, { ...entry, activities: acts }); onEntryChange(u) }
    catch (e) { toast(e.message, 'error') }
  }

  const moveAct = async (idx, dir) => {
    const acts = [...entry.activities]; const s = idx + dir
    if (s < 0 || s >= acts.length) return
    ;[acts[idx], acts[s]] = [acts[s], acts[idx]]
    const u = await updateEntry(entry.id, { ...entry, activities: acts }); onEntryChange(u)
  }

  const moveActTo = async (idx, targetId) => {
    const t = (entries || []).find(e => e.id === targetId)
    if (!confirm(`Move this activity (with its files) to "${t?.title}"?`)) return
    try {
      const r = await moveActivity(entry.id, idx, targetId)
      onEntryChange(r.source); onEntryListUpdate?.(r.target)
      toast(`Moved to "${t?.title}"`)
    } catch (e) { toast(e.message, 'error') }
  }

  const doneAct = async (idx) => {
    const acts = [...entry.activities]
    acts[idx] = { ...acts[idx], status: null }
    try { const u = await updateEntry(entry.id, { ...entry, activities: acts }); onEntryChange(u); toast('Marked done') }
    catch (e) { toast(e.message, 'error') }
  }

  const stopAct = async (idx) => {
    const acts = [...entry.activities]
    acts[idx] = { ...acts[idx], end_time: new Date().toTimeString().slice(0, 5) }
    try { const u = await updateEntry(entry.id, { ...entry, activities: acts }); onEntryChange(u) }
    catch (e) { toast(e.message, 'error') }
  }

  const handleFiles = async (files) => {
    if (!files?.length) return
    setUploading(true)
    for (const f of Array.from(files)) {
      try { await uploadAttachment(entry.id, f); toast(`Uploaded: ${f.name}`) }
      catch (e) { toast(`Failed: ${f.name}`, 'error') }
    }
    setUploading(false)
    const fresh = await getEntry(entry.id); onEntryChange(fresh)
  }

  const removeAtt = async (fname) => {
    if (!confirm(`Delete ${fname}?`)) return
    try { await deleteAttachment(entry.id, fname); const fresh = await getEntry(entry.id); onEntryChange(fresh) }
    catch (e) { toast(e.message, 'error') }
  }

  const saveInfo = async (form) => {
    try {
      const u = await updateEntry(entry.id, { ...form, activities: entry.activities })
      onEntryChange(u); setShowEntryEdit(false); toast('Saved')
    } catch (e) { toast(e.message, 'error'); throw e }
  }

  const linkedPapers = (papers||[]).filter(p => (entry.paper_ids || []).includes(p.id))

  return (
    <>
      <div className="editor-main">
        {palette && <CommandPalette entries={entries} setTab={setTab} onOpenVault={onOpenVault} onSelectEntry={onSelectEntry} onNewExperiment={onNewExperiment} onClose={() => setPalette(false)} />}
        <div className="ed-topbar">
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: '1 1 420px', minWidth: 0 }}>
            <TabNav tab={tab} setTab={setTab} onOpenVault={onOpenVault} counts={{ papers: (papers||[]).length, protocols: (protocols||[]).length }} />
            {tab === 'experiment' && (
              <div className="ed-meta">
                {entry.experiment_id && <div className="ed-expid">{entry.experiment_id}</div>}
                <div className="ed-date">{fmtDate(entry.entry_date)}{entry.conductors ? `  ·  ${entry.conductors}` : ''}</div>
              </div>
            )}
          </div>
          {tab === 'experiment' && (
            <div className="ed-actions">
              <button className="btn btn-sm" disabled={!!entry.locked_at} onClick={() => setShowEntryEdit(true)}><Pencil size={12} /> Edit</button>
              <button className="btn btn-sm" title="Copy as a new planned entry (works on signed-off entries)"
                onClick={async () => { try { onDuplicated(await duplicateEntry(entry.id)); toast('Duplicated') } catch (e) { toast(e.message, 'error') } }}><Copy size={12} /> Duplicate</button>
              <a href={pdfUrl(entry.id)} target="_blank" rel="noreferrer">
                <button className="btn btn-sm"><Download size={12} /> PDF</button>
              </a>
              <button className="btn btn-sm" onClick={() => exportEntryAsMarkdown(entry)}><Download size={12} /> MD</button>
              <button className="btn btn-sm btn-danger" disabled={!!entry.locked_at} onClick={async () => {
                if (!confirm(`Delete "${entry.title}"?`)) return
                try { await deleteEntry(entry.id); onEntryDelete(entry.id); toast('Deleted') }
                catch (e) { toast(e.message, 'error') }
              }}><Trash2 size={12} /></button>
            </div>
          )}
        </div>

        {tab === 'home'
          ? <PhoneHome setTab={setTab} />
          : tab === 'dashboard'
          ? <DashboardPanel entries={entries||[]} planned={planned||[]} protocols={protocols||[]} projectId={projectId} user={user} onNewExperiment={onNewExperiment} onSelectEntry={onSelectEntry} onSwitchTab={setTab} toast={toast} />
          : tab === 'protocols'
          ? <ProtocolsPanel user={user} protocols={protocols||[]} entries={entries||[]} onSelectEntry={onSelectEntry} onProtocolsChange={onProtocolsChange} toast={toast} />
          : tab === 'literature'
          ? <div className="ed-body"><LiteratureTab papers={papers||[]} projectId={projectId} onPapersChange={onPapersChange} toast={toast} /></div>
          : tab === 'calendar'
          ? <CalendarPanel entries={entries||[]} planned={planned||[]} protocols={protocols||[]} projectId={projectId} onChange={onPlannedChange} onOpenEntry={e => { onSelectEntry(e); setTab('experiment') }} onNewExperiment={onNewExperiment} toast={toast} />
          : tab === 'materials'
          ? <MaterialsPanel user={user} toast={toast} />
          : tab === 'analysis'
          ? <AnalysisPanel entries={entries||[]} protocols={protocols||[]} projectId={projectId} onEntryChange={onEntryChange} onCreateEntry={onCreateEntry} onSwitchTab={setTab} toast={toast} />
          : tab === 'samples'
          ? <SamplesPanel projectId={projectId} entries={entries||[]} onSelectEntry={onSelectEntry} toast={toast} />
          : tab === 'cell-lines'
          ? <CellLinesPanel projectId={projectId} protocols={protocols||[]} toast={toast} />
          : tab === 'purification'
          ? <div className="ed-body"><PurificationWorkflow toast={toast} projectId={projectId} onProtocolsChange={onProtocolsChange} /></div>
          : tab === 'grids'
          ? <GridsPanel projectId={projectId} toast={toast} />
          : tab === 'inbox'
          ? <InboxPanel projectId={projectId} entries={entries||[]} onAssigned={(id) => getEntry(id).then(onEntryChange).catch(() => {})} toast={toast} />
          : tab === 'devices'
          ? <BookingPanel projectId={projectId} toast={toast} />
          : tab === 'log'
          ? <BenchLogPanel projectId={projectId} entries={entries||[]} onEntryChange={onEntryChange} toast={toast} />
          : tab === 'tools'
          ? <div className="ed-body"><ToolsPanel toast={toast} projectId={projectId} /></div>
          : tab === 'memory'
          ? <MemoryPanel entries={entries||[]} onSelectEntry={onSelectEntry} onSwitchTab={setTab} toast={toast} />
          : tab === 'provenance'
          ? <ProvenancePanel projectId={projectId} onSaved={onDuplicated} toast={toast} />
          : (
            <>
              <div className="ed-body">

                <EntryMetaBar entry={entry} entries={entries||[]} onEntryChange={onEntryChange} onSelectEntry={onSelectEntry} toast={toast} />

                {/* Experiment info */}
                <div className="card">
                  <div className="card-header">
                    <div className="card-header-left"><div className="card-dot" style={{ background: 'var(--blue)' }} />Experiment info</div>
                    <button className="btn btn-ghost btn-sm" onClick={() => setShowEntryEdit(true)}>Edit</button>
                  </div>
                  <div className="card-body">
                    <div className="info-grid">
                      <div className="info-item"><label>Experiment ID</label><div className="info-val mono">{entry.experiment_id || '—'}</div></div>
                      <div className="info-item"><label>Date</label><div className="info-val">{entry.entry_date}</div></div>
                      <div className="info-item"><label>People</label><div className="info-val">{entry.conductors || '—'}</div></div>
                      <div className="info-item"><label>Supervisor</label><div className="info-val">{entry.supervisor || '—'}</div></div>
                      {entry.storage_path && <div className="info-item" style={{ gridColumn: '1/-1' }}><label>Storage path</label><div className="info-val mono">{entry.storage_path}</div></div>}
                      {entry.software && <div className="info-item" style={{ gridColumn: '1/-1' }}><label>Software</label><div className="info-val">{entry.software}</div></div>}
                    </div>
                  </div>
                </div>

                {/* Linked references */}
                {linkedPapers.length > 0 && (
                  <div className="card">
                    <div className="card-header"><div className="card-header-left"><div className="card-dot" style={{ background: '#7c3aed' }} />References</div></div>
                    <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {linkedPapers.map(p => (
                        <div key={p.id} style={{ fontSize: 12, display: 'flex', gap: 6 }}>
                          <span style={{ color: 'var(--text4)', display: 'flex' }}><FileText size={13} /></span>
                          <div>
                            {p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a> : <span>{p.title}</span>}
                            {p.year && <span style={{ color: 'var(--text4)', marginLeft: 6 }}>{p.year}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                {entry.notes && (
                  <div className="card">
                    <div className="card-header"><div className="card-header-left"><div className="card-dot" style={{ background: 'var(--blue)' }} />Notes</div></div>
                    <div className="card-body">
                      <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--text2)', whiteSpace: 'pre-wrap', borderLeft: '2px solid var(--blue)', paddingLeft: 10 }}>{entry.notes}</div>
                    </div>
                  </div>
                )}

                {/* Protocols used */}
                <div className="card">
                  <div className="card-header">
                    <div className="card-header-left">
                      <div className="card-dot" style={{ background: '#7c3aed' }} />
                      Protocols
                      <span style={{ fontSize: 11, color: 'var(--text4)', fontWeight: 400 }}>({(entry.protocol_ids||[]).length})</span>
                    </div>
                    <button className="btn btn-sm" data-tour="follow" onClick={() => setShowProtocolPicker(true)}>
                      + Follow protocol
                    </button>
                  </div>
                  <div className="card-body">
                    {!(entry.protocol_ids||[]).length ? (
                      <button onClick={() => setShowProtocolPicker(true)}
                        style={{ width:'100%', padding:'8px', background:'none',
                          border:'1px dashed var(--border)', borderRadius:6,
                          fontSize:12, color:'var(--text4)', cursor:'pointer' }}>
                        + Follow a protocol — link a protocol to this experiment
                      </button>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                        {(entry.protocol_ids||[]).map(pid => {
                          const p = (protocols||[]).find(x => x.id === pid)
                          if (!p) return null
                          const dev = (entry.protocol_deviations||{})[pid]
                          const isMd = p.file_type === 'md'
                          const linkedVersion = (entry.protocol_details||{})[pid]?.linked_version
                          const protocolChangedSince = linkedVersion != null && linkedVersion !== p.version
                          return (
                            <div key={pid} style={{ background:'var(--surface2)',
                              border:'1px solid var(--border)', borderRadius:7, overflow:'hidden' }}>
                              <div style={{ padding:'7px 10px', background: isMd ? '#1e3a5f' : '#2e1a47',
                                display:'flex', alignItems:'center', gap:8 }}>
                                <span style={{ fontSize:9, padding:'2px 5px', borderRadius:3,
                                  background: isMd ? '#1d4ed8' : '#7c3aed',
                                  color:'#fff', fontWeight:600 }}>
                                  {isMd ? 'MD' : 'PDF'}
                                </span>
                                <span style={{ fontSize:12, fontWeight:600, color:'#f1f5f9', flex:1 }}>
                                  {p.title}
                                </span>
                                <span style={{ fontSize:10, color:'rgba(255,255,255,.4)' }}>
                                  v{linkedVersion ?? p.version}
                                </span>
                                {p.verified_by && <span style={{ fontSize:10, color:'#6ee7b7', display:'flex' }}><Check size={11} /></span>}
                                <button onClick={() => setShowProtocolPicker(true)}
                                  style={{ padding:'1px 6px', background:'none',
                                    border:'1px solid rgba(255,255,255,.2)', borderRadius:4,
                                    color:'rgba(255,255,255,.4)', fontSize:10, cursor:'pointer' }}>
                                  Edit
                                </button>
                              </div>
                              {protocolChangedSince && (
                                <div style={{ padding:'6px 10px', borderTop:'1px solid var(--border)',
                                  fontSize:11, color:'var(--amber)', display:'flex', alignItems:'center', gap:6 }}>
                                  <AlertTriangle size={11} /> Protocol updated since this was logged (was v{linkedVersion}, now v{p.version})
                                </div>
                              )}
                              {(() => {
                                const det = (entry.protocol_details||{})[pid] || {}
                                const items = []
                                if (det.date_used) items.push({ Icon: Calendar, text: det.date_used })
                                if (det.steps_from || det.steps_to) items.push({ Icon: ClipboardList, text: `Steps ${det.steps_from||'1'}–${det.steps_to||'end'}` })
                                if (det.reproducible) items.push({
                                  Icon: det.reproducible==='yes' ? Check : det.reproducible==='no' ? XCircle : Minus,
                                  text: det.reproducible==='yes' ? 'Reproducible' : det.reproducible==='no' ? 'Not reproducible' : 'Partially reproducible',
                                  color: det.reproducible==='yes' ? '#16a34a' : det.reproducible==='no' ? '#dc2626' : '#d97706'
                                })
                                if (det.deviation) items.push({ Icon: AlertTriangle, text: det.deviation, color:'var(--amber)' })
                                if (det.notes) items.push({ Icon: NotebookText, text: det.notes })
                                if (items.length === 0) return null
                                return (
                                  <div style={{ padding:'6px 10px', borderTop:'1px solid var(--border)',
                                    display:'flex', flexDirection:'column', gap:3 }}>
                                    {items.map((item, i) => (
                                      <div key={i} style={{ fontSize:11, color: item.color || 'var(--text3)',
                                        display:'flex', gap:6 }}>
                                        <span style={{ display:'flex' }}><item.Icon size={11} /></span>
                                        <span>{item.text}</span>
                                      </div>
                                    ))}
                                  </div>
                                )
                              })()}
                            </div>
                          )
                        })}
                        <button onClick={() => setShowProtocolPicker(true)}
                          style={{ padding:'6px', background:'none',
                            border:'1px dashed var(--border)', borderRadius:6,
                            fontSize:11, color:'var(--text4)', cursor:'pointer' }}>
                          + Add another protocol
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Activities */}
                <div className="card">
                  <div className="card-header">
                    <div className="card-header-left">
                      <div className="card-dot" style={{ background: 'var(--green)' }} />
                      Activities
                      <span style={{ fontSize: 11, color: 'var(--text4)', fontWeight: 400 }}>({(entry.activities||[]).length})</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn btn-sm" data-tour="templates" onClick={() => setShowTplModal(true)} title="Use template or import">
                        <Menu size={13} /> Templates
                      </button>
                      <button className="btn btn-primary btn-sm" data-tour="activity" onClick={() => { setEditingAct(null); setActInitial(null); setShowActModal(true) }}>
                        + Add activity
                      </button>
                    </div>
                  </div>
                  <div className="card-body" style={{ padding: (entry.activities||[]).length ? '8px 10px' : '12px 14px' }}>
                    {!(entry.activities||[]).length && (
                      <div style={{ color: 'var(--text4)', fontSize: 12, textAlign: 'center', padding: '8px 0' }}>
                        An experiment holds one or more activities: the methods you run (PCR, Western blot, purification, analysis…). Click <strong>+ Add activity</strong>, repeat for each step.
                      </div>
                    )}
                    {(entry.activities||[]).map((act, idx) => (
                      <ActivityBlock key={idx} act={act} idx={idx} total={(entry.activities||[]).length}
                        entryId={entry.id}
                        others={(entries || []).filter(x => x.id !== entry.id && !x.locked_at)}
                        onMoveTo={t => moveActTo(idx, t)}
                        onEdit={() => { setEditingAct({ idx, activity: act }); setActInitial(null); setShowActModal(true) }}
                        onDelete={() => removeAct(idx)}
                        onMove={d => moveAct(idx, d)}
                        onDone={() => doneAct(idx)}
                        onStop={() => stopAct(idx)} />
                    ))}
                  </div>
                </div>

                {/* Attachments */}
                <div className="card">
                  <div className="card-header">
                    <div className="card-header-left">
                      <div className="card-dot" style={{ background: 'var(--amber)' }} />
                      Attachments
                      <span style={{ fontSize: 11, color: 'var(--text4)', fontWeight: 400 }}>({(entry.attachments||[]).length})</span>
                    </div>
                    <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
                      {uploading ? <span className="spinner" /> : '+ Upload'}
                    </button>
                  </div>
                  <div className="card-body">
                    <input type="file" ref={fileRef} multiple onChange={e => handleFiles(e.target.files)} style={{ display: 'none' }} />
                    {!(entry.attachments||[]).length ? (
                      <div className="upload-zone"
                        onDrop={e => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
                        onDragOver={e => e.preventDefault()}
                        onClick={() => fileRef.current?.click()}>
                        Drop files here or click to upload
                      </div>
                    ) : (
                      <div className="att-list">
                        {entry.attachments.map((a, i) => (
                          <div key={i} className="att-item">
                            <div className="att-icon">{a.type?.startsWith('image') ? <Image size={14} /> : a.type?.includes('pdf') ? <FileText size={14} /> : <Paperclip size={14} />}</div>
                            <span className="att-name">{a.name}</span>
                            <span className="att-meta">{fmtBytes(a.size)}</span>
                            <div className="att-btns">
                              <a href={`/api/entries/${entry.id}/attachments/${encodeURIComponent(a.name)}`} download={a.name}>
                                <button className="btn btn-ghost btn-xs"><Download size={12} /></button>
                              </a>
                              <button className="btn btn-ghost btn-xs btn-danger" onClick={() => removeAtt(a.name)} aria-label="Delete"><Trash2 size={12} /></button>
                            </div>
                          </div>
                        ))}
                        <div className="upload-zone" style={{ marginTop: 6, padding: 8 }}
                          onDrop={e => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
                          onDragOver={e => e.preventDefault()}
                          onClick={() => fileRef.current?.click()}>
                          + Drop or click to add more
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Insert bar */}
              <div className="insert-bar">
                <span className="ins-label">Insert</span>
                <button className="ins-btn" onClick={() => fileRef.current?.click()}><Image size={12} /> File</button>
                <button className="ins-btn" onClick={() => { setEditingAct(null); setActInitial(null); setShowActModal(true) }}><FlaskConical size={12} /> Activity</button>
                <button className="ins-btn" onClick={() => setShowTplModal(true)}><ClipboardList size={12} /> Templates</button>
                <button className="ins-btn" onClick={() => setShowTplModal(true)}><FolderOpen size={12} /> Import .db</button>
                <button className="ins-btn" onClick={() => setShowEntryEdit(true)}><Folder size={12} /> Path</button>
                <button className="ins-btn" onClick={() => setShowEntryEdit(true)}><NotebookText size={12} /> Notes</button>
              </div>
            </>
          )}
      </div>

      {showActModal && (
        <ActivityModal
          initial={editingAct?.activity || actInitial}
          entryId={entry.id}
          papers={papers||[]}
          protocols={protocols||[]}
          entries={entries||[]}
          onSave={saveAct}
          onClose={() => { setShowActModal(false); setEditingAct(null); setActInitial(null) }}
        />
      )}
      {showEntryEdit && (
        <EntryEditorModal initial={entry} papers={papers||[]} onSave={saveInfo} onClose={() => setShowEntryEdit(false)} />
      )}
      {showProtocolPicker && (
        <ProtocolPicker
          protocols={protocols||[]}
          papers={papers||[]}
          linkedIds={entry.protocol_ids||[]}
          deviations={entry.protocol_deviations||{}}
          initialDetails={entry.protocol_details||{}}
          onChange={async (ids, devs, details) => {
            try {
              const u = await updateEntry(entry.id, {
                ...entry,
                protocol_ids: ids,
                protocol_deviations: devs,
                protocol_details: details
              })
              onEntryChange(u)
              toast('Protocols updated')
            } catch(e) { toast(e.message, 'error') }
          }}
          onClose={() => setShowProtocolPicker(false)}
        />
      )}
      {showTplModal && (
        <TemplateImportModal
          userId={user?.name}
          targetEntryId={entry?.id}
          onUseTemplate={handleUseTemplate}
          onImported={handleImported}
          onClose={() => setShowTplModal(false)}
          toast={toast}
        />
      )}
    </>
  )
}