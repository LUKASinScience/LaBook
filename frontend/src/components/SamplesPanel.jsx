import { useState, useEffect, useCallback } from 'react'
import { TestTube, Plus, Pencil, Trash2, Printer, X } from 'lucide-react'
import { getSamples, createSample, updateSample, deleteSample, getSampleMentions } from '../utils/api.js'
import { Mentions } from './Mentions.jsx'
import { SmartField } from './ActivityModal.jsx'

const TYPES = ['Protein', 'Grid', 'Plasmid', 'Cell line', 'Other']
const STATUSES = ['available', 'used up', 'discarded']
const EMPTY = { name: '', parent_sample_id: null, sample_type: '', storage_location: '', status: 'available', source_entry_id: null, expiry_date: '', notes: '' }

function statusColor(status) {
  if (status === 'available') return 'var(--green)'
  if (status === 'used up') return 'var(--text4)'
  return 'var(--red)'
}

function isExpiringSoon(expiry_date) {
  if (!expiry_date) return false
  const days = (new Date(expiry_date) - new Date()) / 86400000
  return days >= 0 && days <= 7
}

function SampleFormModal({ initial, entries, samples, onSave, onClose }) {
  const [form, setForm] = useState(initial ? { ...initial } : { ...EMPTY })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true); await onSave(form); setSaving(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial ? 'Edit sample' : 'New sample'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Name *</label>
            <input autoFocus value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. HisTrap eluate fraction 5" />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Type</label>
              <select value={form.sample_type} onChange={e => set('sample_type', e.target.value)}>
                <option value="">— select —</option>
                {TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={form.status} onChange={e => set('status', e.target.value)}>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Storage Location</label>
            <SmartField fieldKey="Storage Location" value={form.storage_location} onChange={v => set('storage_location', v)} />
          </div>
          <div className="form-group">
            <label>Derived from (parent sample)</label>
            <select value={form.parent_sample_id || ''} onChange={e => set('parent_sample_id', e.target.value ? Number(e.target.value) : null)}>
              <option value="">— none —</option>
              {(samples || []).filter(s => !initial || s.id !== initial.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Source experiment</label>
              <select value={form.source_entry_id || ''} onChange={e => set('source_entry_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">— none —</option>
                {(entries || []).map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Expiry date</label>
              <input type="date" value={form.expiry_date} onChange={e => set('expiry_date', e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.name.trim()}>
            {saving ? <span className="spinner" /> : null}{initial ? 'Save changes' : 'Add sample'}
          </button>
        </div>
      </div>
    </div>
  )
}

function PrintLabelModal({ sample, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal print-label" onClick={e => e.stopPropagation()} style={{ width: 380 }}>
        <div className="modal-header no-print">
          <span className="modal-title">Print label</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ padding: 20, textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{sample.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text4)', marginBottom: 4 }}>ID #{sample.id}{sample.sample_type ? ` · ${sample.sample_type}` : ''}</div>
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 10 }}>{sample.storage_location || '—'}</div>
          <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 6 }}>{sample.created_at?.split('T')[0]}</div>
        </div>
        <div className="modal-footer no-print">
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={14} /> Print
          </button>
        </div>
      </div>
    </div>
  )
}

export function SamplesPanel({ projectId, entries, onSelectEntry, toast }) {
  const [samples, setSamples] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [printing, setPrinting] = useState(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try { setSamples(await getSamples(projectId)) }
    catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [projectId])

  useEffect(() => { load() }, [load])

  const handleSave = async (form) => {
    try {
      if (editing) { await updateSample(editing.id, form); toast('Sample updated') }
      else { await createSample(projectId, form); toast('Sample added') }
      setShowForm(false); setEditing(null)
      load()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDelete = async (s) => {
    if (!confirm(`Delete sample "${s.name}"?`)) return
    try { await deleteSample(s.id); toast('Deleted'); load() }
    catch (e) { toast(e.message, 'error') }
  }

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            Samples in this project
          </div>
          <button className="btn btn-sm btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>
            <Plus size={13} /> New sample
          </button>
        </div>
        {loading ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : samples.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text4)' }}>
            <TestTube size={28} style={{ marginBottom: 8, opacity: .5 }} />
            <div style={{ fontSize: 13 }}>No samples yet — register aliquots, grids, or preps as they're produced.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Name', 'Type', 'Storage Location', 'Status', 'Expiry', 'Source', 'Derived from', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                    color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {samples.map(s => {
                const sourceEntry = (entries || []).find(e => e.id === s.source_entry_id)
                const parentSample = samples.find(x => x.id === s.parent_sample_id)
                const expiring = isExpiringSoon(s.expiry_date)
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border)', background: expiring ? 'var(--amber-lt)' : 'transparent' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 500 }}>{s.name}
                      <Mentions id={s.id} load={getSampleMentions} entries={entries} onSelectEntry={onSelectEntry} /></td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{s.sample_type}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{s.storage_location}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <span style={{ fontSize: 10, fontWeight: 600, color: statusColor(s.status) }}>{s.status}</span>
                    </td>
                    <td style={{ padding: '6px 10px', color: expiring ? 'var(--amber)' : 'var(--text4)', fontWeight: expiring ? 600 : 400 }}>
                      {s.expiry_date}
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{sourceEntry?.title || ''}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{parentSample?.name || ''}</td>
                    <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                      <button className="btn btn-xs" onClick={() => setPrinting(s)} title="Print label"><Printer size={12} /></button>
                      {' '}
                      <button className="btn btn-xs" onClick={() => { setEditing(s); setShowForm(true) }}><Pencil size={12} /> Edit</button>
                      {' '}
                      <button className="btn btn-xs btn-danger" onClick={() => handleDelete(s)} aria-label="Delete"><Trash2 size={12} /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {showForm && (
        <SampleFormModal initial={editing} entries={entries} samples={samples} onSave={handleSave}
          onClose={() => { setShowForm(false); setEditing(null) }} />
      )}
      {printing && <PrintLabelModal sample={printing} onClose={() => setPrinting(null)} />}
    </div>
  )
}
