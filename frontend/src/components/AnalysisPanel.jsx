import { localDate } from '../utils/constants.js'
import { useState, useRef, useEffect, Fragment } from 'react'
import { Activity, Monitor, BarChart3, ScrollText, Receipt, Package, BookOpen, ArrowRight, Plus, Upload, Table2, ChevronDown, ChevronRight, Pencil, Image as ImageIcon, Paperclip, Link2, X, Trash2, Server } from 'lucide-react'
import {
  updateEntry, uploadAttachment,
  getClusterNodes, createClusterNode, deleteClusterNode,
  getClusterRuns, createClusterRun, deleteClusterRun, importRelionJob,
} from '../utils/api.js'
import { uploadJobFiles } from '../utils/jobUpload.js'
import { ActivityModal } from './ActivityModal.jsx'
import { isComputationalType } from '../utils/constants.js'
import { ChromatographyTool } from './ChromatographyPanel.jsx'

function parseCsv(text) {
  return text.trim().split('\n').map(line => line.split(','))
}

const NEW_ENTRY = '__new__'

function EntryPicker({ value, onChange, entries, onCreateEntry, toast, style }) {
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const handleChange = e => {
    if (e.target.value === NEW_ENTRY) { setCreating(true); return }
    onChange(e.target.value)
  }

  const save = async () => {
    if (!title.trim()) return
    setSaving(true)
    try {
      const e = await onCreateEntry({ title: title.trim(), entry_date: localDate() })
      onChange(String(e.id))
      setCreating(false); setTitle('')
    } catch (err) { toast?.(err.message, 'error') }
    finally { setSaving(false) }
  }

  if (creating) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <input autoFocus value={title} onChange={e => setTitle(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setCreating(false) }}
          placeholder="New experiment title…"
          style={{ fontSize: 12, padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border)', width: 180 }} />
        <button className="btn btn-xs btn-primary" disabled={saving || !title.trim()} onClick={save}>
          {saving ? '…' : 'Create'}
        </button>
        <button className="btn btn-xs" onClick={() => { setCreating(false); setTitle('') }}>Cancel</button>
      </span>
    )
  }

  return (
    <select value={value} onChange={handleChange} style={{ fontSize: 12, padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border)', ...style }}>
      {(entries || []).length === 0 && <option value="">No experiments yet</option>}
      {(entries || []).map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
      <option value={NEW_ENTRY}>+ New experiment…</option>
    </select>
  )
}

function computeStats(jobs) {
  const total = jobs.length
  const byTool = {}
  for (const j of jobs) {
    const tool = j['Tool / Cluster'] || 'Unspecified'
    byTool[tool] = (byTool[tool] || 0) + 1
  }
  return { total, byTool }
}

const RUN_STATUSES = ['running', 'success', 'failed', 'timeout']

function ClusterLogView({ projectId, entries, toast }) {
  const [nodes, setNodes] = useState([])
  const [runs, setRuns] = useState([])
  const [loading, setLoading] = useState(true)
  const [showNodeForm, setShowNodeForm] = useState(false)
  const [nodeForm, setNodeForm] = useState({ name: '', label: '', notes: '' })
  const [showRunForm, setShowRunForm] = useState(false)
  const [relionPath, setRelionPath] = useState('')
  const [runForm, setRunForm] = useState({ tool: '', node_id: '', entry_id: '', started_at: '', finished_at: '', status: 'success', exit_info: '', notes: '' })
  const [filter, setFilter] = useState({ node_id: '', status: '' })

  const load = async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const [n, r] = await Promise.all([getClusterNodes(projectId), getClusterRuns(projectId)])
      setNodes(n); setRuns(r)
    } catch (e) { toast?.(e.message, 'error') }
    setLoading(false)
  }
  useEffect(() => { load() }, [projectId])

  const saveNode = async () => {
    if (!nodeForm.name.trim()) return
    try {
      await createClusterNode(projectId, nodeForm)
      setNodeForm({ name: '', label: '', notes: '' }); setShowNodeForm(false); load()
    } catch (e) { toast?.(e.message, 'error') }
  }
  const removeNode = async (id) => {
    if (!confirm('Delete this node? Runs logged against it keep their history but lose the node link.')) return
    try { await deleteClusterNode(id); load() } catch (e) { toast?.(e.message, 'error') }
  }

  const saveRun = async () => {
    if (!runForm.tool.trim()) return
    try {
      await createClusterRun(projectId, {
        ...runForm,
        node_id: runForm.node_id ? Number(runForm.node_id) : null,
        entry_id: runForm.entry_id ? Number(runForm.entry_id) : null,
      })
      setRunForm({ tool: '', node_id: '', entry_id: '', started_at: '', finished_at: '', status: 'success', exit_info: '', notes: '' })
      setShowRunForm(false); load()
    } catch (e) { toast?.(e.message, 'error') }
  }
  const importRelion = async () => {
    if (!relionPath.trim()) return
    try {
      const r = await importRelionJob(projectId, { path: relionPath.trim() })
      toast?.(`Imported ${r.tool} (${r.status})`); setRelionPath(''); load()
    } catch (e) { toast?.(e.message, 'error') }
  }
  const removeRun = async (id) => {
    if (!confirm('Delete this run?')) return
    try { await deleteClusterRun(id); load() } catch (e) { toast?.(e.message, 'error') }
  }

  const filteredRuns = runs.filter(r =>
    (!filter.node_id || String(r.node_id) === filter.node_id) &&
    (!filter.status || r.status === filter.status)
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><Server size={13} /> Nodes</div>
          <button className="btn btn-xs btn-primary" onClick={() => setShowNodeForm(true)}><Plus size={11} /> New node</button>
        </div>
        {nodes.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: 'var(--text4)', fontSize: 12 }}>
            No nodes registered yet — add the cluster/GPU nodes you run jobs on to track failures per node.
          </div>
        ) : (
          <div style={{ padding: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {nodes.map(n => (
              <span key={n.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12,
                border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px' }}>
                <strong>{n.name}</strong>{n.label ? <span style={{ color: 'var(--text4)' }}>· {n.label}</span> : null}
                <button className="btn btn-ghost btn-xs" onClick={() => removeNode(n.id)} style={{ padding: 2 }} aria-label="Delete"><Trash2 size={11} /></button>
              </span>
            ))}
          </div>
        )}
        {showNodeForm && (
          <div style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div>
              <label style={{ fontSize: 11, display: 'block' }}>Name *</label>
              <input autoFocus value={nodeForm.name} onChange={e => setNodeForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. gpu-a" />
            </div>
            <div>
              <label style={{ fontSize: 11, display: 'block' }}>Label</label>
              <input value={nodeForm.label} onChange={e => setNodeForm(f => ({ ...f, label: e.target.value }))} placeholder="partition / specs" />
            </div>
            <button className="btn btn-xs btn-primary" disabled={!nodeForm.name.trim()} onClick={saveNode}>Save</button>
            <button className="btn btn-xs" onClick={() => setShowNodeForm(false)}>Cancel</button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><ScrollText size={13} /> Runs {filteredRuns.length > 0 ? `(${filteredRuns.length})` : ''}</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select value={filter.node_id} onChange={e => setFilter(f => ({ ...f, node_id: e.target.value }))} style={{ fontSize: 11 }}>
              <option value="">All nodes</option>
              {nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
            <select value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))} style={{ fontSize: 11 }}>
              <option value="">All statuses</option>
              {RUN_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button className="btn btn-xs btn-primary" onClick={() => setShowRunForm(true)}><Plus size={11} /> Log run</button>
          </div>
        </div>
        <div style={{ padding: '6px 10px', display: 'flex', gap: 6, alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
          <input style={{ flex: 1, fontSize: 12 }} value={relionPath} onChange={e => setRelionPath(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && importRelion()}
            placeholder="RELION job folder, e.g. …/Refine3D/job012" />
          <button className="btn btn-xs" disabled={!relionPath.trim()} onClick={importRelion}>Import RELION job</button>
        </div>
        {loading ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : filteredRuns.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: 'var(--text4)', fontSize: 12 }}>No runs logged yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Tool', 'Node', 'Started', 'Finished', 'Status', 'Exit info', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRuns.map(r => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 500 }}>{r.tool}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{nodes.find(n => n.id === r.node_id)?.name || '—'}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.started_at}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.finished_at}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <span style={{
                        color: r.status === 'success' ? 'var(--green)' : r.status === 'failed' ? 'var(--red)' : r.status === 'timeout' ? 'var(--amber)' : 'var(--text3)',
                        fontWeight: 600 }}>{r.status}</span>
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{r.exit_info}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <button className="btn btn-xs btn-danger" onClick={() => removeRun(r.id)} aria-label="Delete"><Trash2 size={12} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showRunForm && (
        <div className="modal-overlay" onClick={() => setShowRunForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-header">
              <span className="modal-title">Log cluster run</span>
              <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={() => setShowRunForm(false)}><X size={14} /></button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tool / script *</label>
                <input autoFocus value={runForm.tool} onChange={e => setRunForm(f => ({ ...f, tool: e.target.value }))} placeholder="e.g. relion_refine" />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Node</label>
                  <select value={runForm.node_id} onChange={e => setRunForm(f => ({ ...f, node_id: e.target.value }))}>
                    <option value="">— none —</option>
                    {nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select value={runForm.status} onChange={e => setRunForm(f => ({ ...f, status: e.target.value }))}>
                    {RUN_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Started at</label>
                  <input type="datetime-local" value={runForm.started_at} onChange={e => setRunForm(f => ({ ...f, started_at: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Finished at</label>
                  <input type="datetime-local" value={runForm.finished_at} onChange={e => setRunForm(f => ({ ...f, finished_at: e.target.value }))} />
                </div>
              </div>
              <div className="form-group">
                <label>Experiment (optional)</label>
                <select value={runForm.entry_id} onChange={e => setRunForm(f => ({ ...f, entry_id: e.target.value }))}>
                  <option value="">— none —</option>
                  {(entries || []).map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Exit info (error message / exit code)</label>
                <input value={runForm.exit_info} onChange={e => setRunForm(f => ({ ...f, exit_info: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea value={runForm.notes} onChange={e => setRunForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowRunForm(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={!runForm.tool.trim()} onClick={saveRun}>Log run</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function AnalysisPanel({ entries, protocols = [], projectId, onEntryChange, onCreateEntry, onSwitchTab, toast }) {
  const [subTab, setSubTab] = useState('compute')
  const [uploading, setUploading] = useState(null) // `${entry_id}::${bundle_id}` while a row is uploading
  const fileRefs = useRef({})
  const jobFigRefs = useRef({})
  const [targetEntryId, setTargetEntryId] = useState('')
  const [showAddJob, setShowAddJob] = useState(false)
  const [editingJob, setEditingJob] = useState(null) // the job row being edited
  const [figTargetEntryId, setFigTargetEntryId] = useState('')
  const [uploadingFig, setUploadingFig] = useState(false)
  const figFileRef = useRef(null)
  const [openPreview, setOpenPreview] = useState(null) // file key whose CSV preview is expanded
  const [previewRows, setPreviewRows] = useState({}) // file key -> parsed rows
  const [openJobFigures, setOpenJobFigures] = useState(null) // job key whose figures section is expanded
  const [uploadingJobFig, setUploadingJobFig] = useState(null)
  const [attachPickerFor, setAttachPickerFor] = useState(null) // job key showing the "attach existing" dropdown

  useEffect(() => {
    if (!targetEntryId && entries?.length) setTargetEntryId(String(entries[0].id))
    if (!figTargetEntryId && entries?.length) setFigTargetEntryId(String(entries[0].id))
  }, [entries, targetEntryId, figTargetEntryId])

  const patchEntry = async (entryId, mutate) => {
    const entry = entries.find(e => e.id === entryId)
    if (!entry) return
    const updated = await updateEntry(entryId, { ...entry, ...mutate(entry) })
    onEntryChange?.(updated)
    return updated
  }

  const jobs = (entries || []).flatMap(e =>
    (e.activities || [])
      .map((a, idx) => ({ a, idx }))
      .filter(({ a }) => isComputationalType(a.type))
      .map(({ a, idx }) => ({
        ...(a.details || {}), raw: a, activity_type: a.type, entry_id: e.id, entry_title: e.title, act_idx: idx,
        bundleFiles: a.files || [], bundle_id: a.files?.find(f => f.bundle_id)?.bundle_id || null,
        protocol_id: a.protocol_id || null, input_bundle_id: a.input_bundle_id || null,
      }))
  )
  const protocolTitle = id => protocols.find(p => String(p.id) === String(id))?.title
  const jobByBundle = Object.fromEntries(jobs.filter(j => j.bundle_id).map(j => [j.bundle_id, j]))

  // Mutate one activity in place (by entry + its index in entry.activities)
  // and persist — the shared primitive under uploads, edits, and figure
  // attach/detach, so they can't drift out of sync with each other.
  const patchActivity = (entryId, actIdx, mutateAct) =>
    patchEntry(entryId, entry => {
      const activities = [...(entry.activities || [])]
      activities[actIdx] = mutateAct({ ...activities[actIdx] })
      return { activities }
    })

  const uploadToJob = async (job, tag, fileList) => {
    if (!fileList?.length) return
    const bundleId = job.bundle_id || `job-${Date.now()}`
    const key = `${job.entry_id}::${bundleId}`
    setUploading(key)
    try {
      const uploaded = await uploadJobFiles(job.entry_id, bundleId, fileList, tag)
      await patchActivity(job.entry_id, job.act_idx, act => ({ ...act, files: [...(act.files || []), ...uploaded] }))
      toast?.('Uploaded')
    } catch (e) { toast?.(e.message, 'error') }
    finally { setUploading(null) }
  }

  const addComputeJob = async activity => {
    try {
      await patchEntry(Number(targetEntryId), entry => ({ activities: [...(entry.activities || []), activity] }))
      toast?.('Analysis added')
      setShowAddJob(false)
    } catch (e) { toast?.(e.message, 'error') }
  }

  const saveEditedJob = async activity => {
    if (!editingJob) return
    try {
      await patchActivity(editingJob.entry_id, editingJob.act_idx, () => activity)
      toast?.('Analysis updated')
      setEditingJob(null)
    } catch (e) { toast?.(e.message, 'error') }
  }

  const uploadJobFigure = async (job, fileList) => {
    if (!fileList?.length) return
    const key = `${job.entry_id}::${job.act_idx}`
    setUploadingJobFig(key)
    try {
      const uploaded = []
      for (const f of Array.from(fileList)) uploaded.push(await uploadAttachment(job.entry_id, f))
      await patchActivity(job.entry_id, job.act_idx, act => ({ ...act, files: [...(act.files || []), ...uploaded.map(a => ({ ...a, tag: 'file' }))] }))
      toast?.('Uploaded')
    } catch (e) { toast?.(e.message, 'error') }
    finally { setUploadingJobFig(null) }
  }

  const attachExistingToJob = async (job, attachment) => {
    try {
      await patchActivity(job.entry_id, job.act_idx, act => ({ ...act, files: [...(act.files || []), { ...attachment, tag: attachment.tag || 'file' }] }))
      toast?.('Attached')
      setAttachPickerFor(null)
    } catch (e) { toast?.(e.message, 'error') }
  }

  const uploadFigureFile = async fileList => {
    if (!fileList?.length || !figTargetEntryId) return
    setUploadingFig(true)
    try {
      const uploaded = []
      for (const f of Array.from(fileList)) uploaded.push(await uploadAttachment(Number(figTargetEntryId), f))
      await patchEntry(Number(figTargetEntryId), entry => ({ attachments: [...(entry.attachments || []), ...uploaded] }))
      toast?.('Uploaded')
    } catch (e) { toast?.(e.message, 'error') }
    finally { setUploadingFig(false) }
  }

  const toggleCsvPreview = async f => {
    const key = `${f.entry_id}::${f.bundle_id}::${f.name}`
    if (openPreview === key) { setOpenPreview(null); return }
    setOpenPreview(key)
    if (previewRows[key]) return
    try {
      const text = await fetch(`/api/entries/${f.entry_id}/jobs/${f.bundle_id}/${encodeURIComponent(f.name)}`).then(r => r.text())
      setPreviewRows(p => ({ ...p, [key]: parseCsv(text) }))
    } catch (e) { toast?.('Could not load CSV preview', 'error') }
  }

  // Attachments not yet referenced by any activity's own `files` — the pool
  // "Attach existing" picks from, so a figure uploaded standalone (no job
  // required) can be linked to a specific analysis afterward.
  const unattachedForEntry = entryId => {
    const entry = entries.find(e => e.id === entryId)
    if (!entry) return []
    const referenced = new Set((entry.activities || []).flatMap(a => (a.files || []).map(f => f.name)))
    return (entry.attachments || []).filter(a => !referenced.has(a.name))
  }

  const files = (entries || []).flatMap(e =>
    (e.attachments || []).map(a => ({ ...a, entry_id: e.id, entry_title: e.title }))
  )
  const images = files.filter(f => (f.type || '').startsWith('image/'))
  const other = files.filter(f => !(f.type || '').startsWith('image/'))

  // Scripts/logs/outputs bundled on any computational activity (Compute Job,
  // Data Analysis, AlphaFold, ChimeraX, Relion 5, ... — any activity with a
  // Command field gets the same bundle-import UI in ActivityModal).
  const scripts = (entries || []).flatMap(e =>
    (e.activities || []).flatMap(a =>
      (a.files || [])
        .filter(f => ['job-script', 'job-log', 'job-output'].includes(f.tag))
        .map(f => ({ ...f, entry_id: e.id, entry_title: e.title, activity_type: a.type }))
    )
  )

  const stats = computeStats(jobs)

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <button onClick={() => setSubTab('compute')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'compute' ? 600 : 400,
            border: subTab === 'compute' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'compute' ? 'var(--blue)' : 'transparent',
            color: subTab === 'compute' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Monitor size={13} /> Compute Jobs {jobs.length > 0 ? `(${jobs.length})` : ''}
        </button>
        <button onClick={() => setSubTab('figures')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'figures' ? 600 : 400,
            border: subTab === 'figures' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'figures' ? 'var(--blue)' : 'transparent',
            color: subTab === 'figures' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <BarChart3 size={13} /> Figures & Data {(files.length + scripts.length) > 0 ? `(${files.length + scripts.length})` : ''}
        </button>
        <button onClick={() => setSubTab('cluster')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'cluster' ? 600 : 400,
            border: subTab === 'cluster' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'cluster' ? 'var(--blue)' : 'transparent',
            color: subTab === 'cluster' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <ScrollText size={13} /> Cluster Log
        </button>
        <button data-tour="an-chrom" onClick={() => setSubTab('chrom')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'chrom' ? 600 : 400,
            border: subTab === 'chrom' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'chrom' ? 'var(--blue)' : 'transparent',
            color: subTab === 'chrom' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Activity size={13} /> Chromatography
        </button>
      </div>

      {subTab === 'compute' && (
        <div className="card">
          <div className="card-header">
            <div className="card-header-left">
              <div className="card-dot" style={{ background: 'var(--blue)' }} />
              Analyses across this project
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {stats.total > 0 && (
                <span style={{ fontSize: 11, color: 'var(--text4)' }}>
                  {stats.total} job{stats.total !== 1 ? 's' : ''} · {Object.entries(stats.byTool).map(([t, n]) => `${t}: ${n}`).join(' · ')}
                </span>
              )}
              <EntryPicker value={targetEntryId} onChange={setTargetEntryId} entries={entries}
                onCreateEntry={onCreateEntry} toast={toast} style={{ fontSize: 11, padding: '3px 6px' }} />
              <button className="btn btn-xs btn-primary" disabled={!targetEntryId} data-tour="an-new"
                onClick={() => setShowAddJob(true)}>
                <Plus size={11} /> New Analysis
              </button>
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            {jobs.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No computational activities yet — add one to an experiment (any activity type with a Command field, e.g. "Compute Job", "AlphaFold", "ChimeraX").
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['', 'Job Name', 'Type', 'Tool / Cluster', 'Submitted At', 'Finished At', 'Runtime', 'Status', 'Experiment', 'Protocol', 'Input', 'Bundle'].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                        color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j, i) => {
                    const key = `${j.entry_id}::${j.bundle_id || `job-${i}`}`
                    const inputJob = j.input_bundle_id ? jobByBundle[j.input_bundle_id] : null
                    const jobKey = `${j.entry_id}::${j.act_idx}`
                    const jobFigures = (j.bundleFiles || []).filter(f => ['file', 'manuf'].includes(f.tag))
                    const figuresOpen = openJobFigures === jobKey
                    return (
                    <Fragment key={i}>
                    <tr style={{ borderBottom: figuresOpen ? 'none' : '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 4px', whiteSpace: 'nowrap' }}>
                        <button className="btn btn-ghost btn-xs" title="This analysis's figures & files"
                          onClick={() => setOpenJobFigures(figuresOpen ? null : jobKey)}>
                          {figuresOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} <ImageIcon size={12} />
                          {jobFigures.length > 0 && ` ${jobFigures.length}`}
                        </button>
                        <button className="btn btn-ghost btn-xs" title="Edit this analysis" onClick={() => setEditingJob(j)}>
                          <Pencil size={12} /> Edit
                        </button>
                      </td>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{j['Job Name']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{j.activity_type}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{j['Tool / Cluster']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{j['Submitted At']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{j['Finished At']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{j['Runtime']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{j['Status']}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{j.entry_title}</td>
                      <td style={{ padding: '6px 10px' }}>
                        {j.protocol_id ? (
                          <a onClick={() => onSwitchTab?.('protocols')} title={protocolTitle(j.protocol_id) || 'Open protocol'}
                            style={{ fontSize: 11, color: 'var(--blue)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <BookOpen size={12} /> {protocolTitle(j.protocol_id) || 'Protocol'}
                          </a>
                        ) : <span style={{ color: 'var(--text4)' }}>—</span>}
                      </td>
                      <td style={{ padding: '6px 10px' }}>
                        {inputJob ? (
                          <span style={{ fontSize: 11, color: 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <ArrowRight size={12} /> {inputJob['Job Name']}
                          </span>
                        ) : <span style={{ color: 'var(--text4)' }}>—</span>}
                      </td>
                      <td style={{ padding: '6px 10px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {j.bundleFiles.filter(f => ['job-script', 'job-log'].includes(f.tag)).map((f, k) => (
                            <a key={k} href={`/api/entries/${j.entry_id}/jobs/${f.bundle_id}/${encodeURIComponent(f.name)}`}
                              download={f.name} title={f.name}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--blue)' }}>
                              {f.tag === 'job-script' ? <ScrollText size={12} /> : <Receipt size={12} />} {f.name}
                            </a>
                          ))}
                          <div style={{ fontSize: 10, color: 'var(--text4)' }}>
                            Add files to "{j['Job Name'] || 'this job'}"
                          </div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <input ref={el => fileRefs.current[key + ':script'] = el} type="file" style={{ display: 'none' }}
                              onChange={e => { uploadToJob(j, 'job-script', e.target.files); e.target.value = '' }} />
                            <input ref={el => fileRefs.current[key + ':log'] = el} type="file" style={{ display: 'none' }}
                              onChange={e => { uploadToJob(j, 'job-log', e.target.files); e.target.value = '' }} />
                            <input ref={el => fileRefs.current[key + ':output'] = el} type="file" multiple style={{ display: 'none' }}
                              onChange={e => { uploadToJob(j, 'job-output', e.target.files); e.target.value = '' }} />
                            <button className="btn btn-sm" disabled={uploading === key}
                              onClick={() => fileRefs.current[key + ':script']?.click()}
                              title={`Upload a script for "${j['Job Name'] || 'this job'}"`}>
                              <ScrollText size={13} /> Script
                            </button>
                            <button className="btn btn-sm" disabled={uploading === key}
                              onClick={() => fileRefs.current[key + ':log']?.click()}
                              title={`Upload a log for "${j['Job Name'] || 'this job'}"`}>
                              <Receipt size={13} /> Log
                            </button>
                            <button className="btn btn-sm" disabled={uploading === key}
                              onClick={() => fileRefs.current[key + ':output']?.click()}
                              title={`Upload output files for "${j['Job Name'] || 'this job'}"`}>
                              <Package size={13} /> Output
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                    {figuresOpen && (
                      <tr style={{ borderBottom: '1px solid var(--border)' }}>
                        <td colSpan={12} style={{ padding: '4px 10px 12px', background: 'var(--surface2)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>
                              Figures & files for "{j['Job Name'] || 'this analysis'}"
                            </span>
                            <input ref={el => jobFigRefs.current[jobKey] = el} type="file" multiple style={{ display: 'none' }}
                              onChange={e => { uploadJobFigure(j, e.target.files); e.target.value = '' }} />
                            <button className="btn btn-xs" disabled={uploadingJobFig === jobKey}
                              onClick={() => jobFigRefs.current[jobKey]?.click()}>
                              <Upload size={11} /> {uploadingJobFig === jobKey ? 'Uploading…' : 'Upload new'}
                            </button>
                            {unattachedForEntry(j.entry_id).length > 0 && (
                              <div style={{ position: 'relative' }}>
                                <button className="btn btn-xs" onClick={() => setAttachPickerFor(attachPickerFor === jobKey ? null : jobKey)}>
                                  <Link2 size={11} /> Attach existing
                                </button>
                                {attachPickerFor === jobKey && (
                                  <div style={{ position: 'absolute', top: '110%', left: 0, zIndex: 5, background: 'var(--surface)',
                                    border: '1px solid var(--border)', borderRadius: 6, padding: 6, minWidth: 200, boxShadow: '0 2px 10px rgba(0,0,0,.12)' }}>
                                    {unattachedForEntry(j.entry_id).map((a, ai) => (
                                      <div key={ai} onClick={() => attachExistingToJob(j, a)}
                                        style={{ fontSize: 11, padding: '4px 6px', borderRadius: 4, cursor: 'pointer' }}
                                        onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                        {a.name}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {jobFigures.length === 0 ? (
                            <div style={{ fontSize: 11, color: 'var(--text4)', fontStyle: 'italic' }}>Nothing here yet.</div>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                              {jobFigures.map((f, fi) => {
                                const isImg = (f.type || '').startsWith('image/')
                                const href = `/api/entries/${j.entry_id}/attachments/${encodeURIComponent(f.name)}`
                                return isImg ? (
                                  <a key={fi} href={href} target="_blank" rel="noreferrer" title={f.name}>
                                    <img src={href} alt={f.name} style={{ width: 70, height: 70, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />
                                  </a>
                                ) : (
                                  <a key={fi} href={href} download={f.name}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--blue)' }}>
                                    <Paperclip size={12} /> {f.name}
                                  </a>
                                )
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                    </Fragment>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {subTab === 'figures' && (
        <>
          <div className="card" style={{ padding: '10px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)' }}>Upload to</span>
              <EntryPicker value={figTargetEntryId} onChange={setFigTargetEntryId} entries={entries}
                onCreateEntry={onCreateEntry} toast={toast} />
              <input ref={figFileRef} type="file" multiple style={{ display: 'none' }}
                onChange={e => { uploadFigureFile(e.target.files); e.target.value = '' }} />
              <button className="btn btn-sm btn-primary" disabled={uploadingFig || !figTargetEntryId}
                onClick={() => figFileRef.current?.click()}>
                <Upload size={13} /> {uploadingFig ? 'Uploading…' : 'Upload image or data file'}
              </button>
              <span style={{ fontSize: 11, color: 'var(--text4)' }}>Images land in Figures, everything else in Data files.</span>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-header-left">
                <div className="card-dot" style={{ background: 'var(--green)' }} />
                Figures
              </div>
            </div>
            {images.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No image attachments yet.
              </div>
            ) : (
              <div style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
                {images.map((f, i) => (
                  <a key={i} href={`/api/entries/${f.entry_id}/attachments/${encodeURIComponent(f.name)}`}
                    target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                      <img src={`/api/entries/${f.entry_id}/attachments/${encodeURIComponent(f.name)}`}
                        alt={f.name} style={{ width: '100%', height: 100, objectFit: 'cover', display: 'block' }} />
                      <div style={{ padding: '4px 6px', fontSize: 10, color: 'var(--text4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {f.entry_title}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-header-left">
                <div className="card-dot" style={{ background: 'var(--amber)' }} />
                Data files
              </div>
            </div>
            {other.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No other data files yet.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Name', 'Type', 'Experiment', ''].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                        color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {other.map((f, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{f.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{f.type}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{f.entry_title}</td>
                      <td style={{ padding: '6px 10px' }}>
                        <a href={`/api/entries/${f.entry_id}/attachments/${encodeURIComponent(f.name)}`}
                          download={f.name} style={{ fontSize: 11, color: 'var(--blue)' }}>⤓ Download</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-header-left">
                <div className="card-dot" style={{ background: '#0369a1' }} />
                Scripts & Logs
              </div>
            </div>
            {scripts.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No scripts imported yet — any computational activity (Compute Job, Data Analysis, AlphaFold, ...) can import them via "Import scripts & logs".
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Name', 'Kind', 'Activity', 'Experiment', ''].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                        color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scripts.map((f, i) => {
                    const key = `${f.entry_id}::${f.bundle_id}::${f.name}`
                    const isCsv = f.tag === 'job-output' && f.name.toLowerCase().endsWith('.csv')
                    const isOpen = openPreview === key
                    const rows = previewRows[key]
                    return (
                    <Fragment key={i}>
                    <tr style={{ borderBottom: isOpen ? 'none' : '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{f.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>
                        {f.tag === 'job-script' ? <><ScrollText size={12} /> script</> : f.tag === 'job-log' ? <><Receipt size={12} /> log</> : <><Package size={12} /> output</>}
                      </td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{f.activity_type}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{f.entry_title}</td>
                      <td style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <a href={`/api/entries/${f.entry_id}/jobs/${f.bundle_id}/${encodeURIComponent(f.name)}`}
                          download={f.name} style={{ fontSize: 11, color: 'var(--blue)' }}>⤓ Download</a>
                        {isCsv && (
                          <button className="btn btn-xs" onClick={() => toggleCsvPreview(f)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            {isOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />} <Table2 size={11} /> Preview
                          </button>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr style={{ borderBottom: '1px solid var(--border)' }}>
                        <td colSpan={5} style={{ padding: '4px 10px 10px' }}>
                          {!rows ? (
                            <div style={{ fontSize: 11, color: 'var(--text4)', fontStyle: 'italic' }}>Loading…</div>
                          ) : (
                            <div style={{ overflowX: 'auto', maxHeight: 260, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                                    {rows[0].map((h, hi) => (
                                      <th key={hi} style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 600, color: 'var(--text3)' }}>{h}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {rows.slice(1).map((r, ri) => (
                                    <tr key={ri} style={{ borderBottom: '1px solid var(--border)' }}>
                                      {r.map((c, ci) => <td key={ci} style={{ padding: '3px 8px', color: 'var(--text3)' }}>{c}</td>)}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                    </Fragment>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {subTab === 'cluster' && <ClusterLogView projectId={projectId} entries={entries} toast={toast} />}
      {subTab === 'chrom' && <ChromatographyTool toast={toast} projectId={projectId} />}

      {showAddJob && (
        <ActivityModal
          entryId={Number(targetEntryId)}
          protocols={protocols}
          entries={entries || []}
          onSave={addComputeJob}
          onClose={() => setShowAddJob(false)}
        />
      )}

      {editingJob && (
        <ActivityModal
          initial={editingJob.raw}
          entryId={editingJob.entry_id}
          protocols={protocols}
          entries={entries || []}
          onSave={saveEditedJob}
          onClose={() => setEditingJob(null)}
        />
      )}
    </div>
  )
}
