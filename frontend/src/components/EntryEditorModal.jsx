import { localDate } from '../utils/constants.js'
import { useState, useRef, useEffect } from 'react'
import { useDialog } from '../utils/useDialog.js'
import { X, Check, Circle } from 'lucide-react'
import { templateActivities } from '../utils/constants.js'
import { getUsers } from '../utils/api.js'
import { EXPERIMENT_TEMPLATES } from '../disciplines/index.js'

const today = () => localDate()

export function EntryEditorModal({ initial, papers = [], onSave, onClose }) {
  const dlg = useRef()
  useDialog(dlg, onClose)
  const [people, setPeople] = useState([])  // the users of this installation
  useEffect(() => { getUsers().then(u => setPeople(u.map(x => x.name))).catch(() => {}) }, [])
  const [form, setForm] = useState({
    title: initial?.title || '',
    entry_date: initial?.entry_date || today(),
    experiment_id: initial?.experiment_id || '',
    conductors: initial?.conductors || '',
    supervisor: initial?.supervisor || '',
    storage_path: initial?.storage_path || '',
    software: initial?.software || '',
    notes: initial?.notes || '',
    paper_ids: initial?.paper_ids || [],
  })
  const [template, setTemplate] = useState('Blank')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const togglePerson = (name) => {
    const list = form.conductors ? form.conductors.split(',').map(s => s.trim()).filter(Boolean) : []
    const idx = list.indexOf(name)
    if (idx >= 0) list.splice(idx, 1); else list.push(name)
    set('conductors', list.join(', '))
  }

  const togglePaper = (id) => {
    const ids = form.paper_ids.includes(id)
      ? form.paper_ids.filter(x => x !== id)
      : [...form.paper_ids, id]
    set('paper_ids', ids)
  }

  const selectedPeople = form.conductors ? form.conductors.split(',').map(s => s.trim()).filter(Boolean) : []

  const save = async () => {
    if (!form.title.trim()) return
    setSaving(true)
    await onSave(initial ? form : { ...form, activities: templateActivities(template, form.entry_date) })
    setSaving(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="entry-modal-title" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title" id="entry-modal-title">{!initial ? 'New experiment' : 'Edit experiment'}</span>
          <button className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          {!initial && (
            <div style={{ fontSize: 12, color: 'var(--text3)', background: 'var(--blue-lt)', borderRadius: 'var(--r)', padding: '8px 10px', lineHeight: 1.5 }}>
              An experiment is made of <strong>activities</strong>: the methods you run (PCR, Western blot, purification, analysis…). Pick a template to start with planned activities, or add the first one next. Each activity has its own date and shows in the calendar together with its experiment.
            </div>
          )}
          {!initial && (
            <div className="form-group">
              <label>Template</label>
              <select value={template} onChange={e => setTemplate(e.target.value)}>
                {Object.keys(EXPERIMENT_TEMPLATES)
                  .filter(n => n === 'Blank' || templateActivities(n, '').length)
                  .map(n => <option key={n} value={n}>{n === 'Blank' ? 'Blank' : `${n}: ${templateActivities(n, '').map(a => a.type).join(', ')}`}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label>Title *</label>
            <input autoFocus value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Date *</label>
              <input type="date" value={form.entry_date} onChange={e => set('entry_date', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Experiment ID</label>
              <input className="input-mono" value={form.experiment_id} onChange={e => set('experiment_id', e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>People</label>
            <div className="people-chips" style={{ marginBottom: 6 }}>
              {people.map(p => (
                <div key={p} className={`people-chip ${selectedPeople.includes(p) ? 'selected' : ''}`}
                  onClick={() => togglePerson(p)}>{p}</div>
              ))}
            </div>
            <input value={form.conductors} onChange={e => set('conductors', e.target.value)}
              placeholder="Or type names, comma-separated" />
          </div>
          <div className="form-group">
            <label>Supervisor</label>
            <input value={form.supervisor} onChange={e => set('supervisor', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Storage / Data path</label>
            <input className="input-mono" value={form.storage_path} onChange={e => set('storage_path', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Software / Instruments</label>
            <input value={form.software} onChange={e => set('software', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={3} />
          </div>

          {/* Link to papers */}
          {papers.length > 0 && (
            <div className="form-group">
              <label>Linked papers</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {papers.map(p => (
                  <div key={p.id}
                    onClick={() => togglePaper(p.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 10px', borderRadius: 6, cursor: 'pointer',
                      border: form.paper_ids.includes(p.id) ? '1.5px solid var(--blue)' : '1px solid var(--border)',
                      background: form.paper_ids.includes(p.id) ? 'var(--blue-lt)' : 'var(--bg)',
                      fontSize: 12,
                    }}>
                    <span style={{ display: 'flex' }}>{form.paper_ids.includes(p.id) ? <Check size={14} /> : <Circle size={14} />}</span>
                    <div>
                      <div style={{ fontWeight: 500 }}>{p.title}</div>
                      {p.year && <div style={{ fontSize: 11, color: 'var(--text4)' }}>{p.year}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.title.trim()}>
            {saving ? <span className="spinner" /> : null}
            {!initial ? 'Create experiment' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
