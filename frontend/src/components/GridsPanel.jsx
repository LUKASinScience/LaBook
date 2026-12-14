import { useState, useEffect, useCallback } from 'react'
import { LayoutGrid, Plus, Pencil, Trash2, X, ChevronLeft, Check, ShieldCheck } from 'lucide-react'
import { getGridBoxes, createGridBox, updateGridBox, deleteGridBox, updateGrid } from '../utils/api.js'
import { SmartField } from './ActivityModal.jsx'

const EMPTY_BOX = { puck_name: '', box_name: '', owner: '', notes: '' }

function BoxFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial ? { ...initial } : { ...EMPTY_BOX })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = async () => { if (!form.box_name.trim()) return; setSaving(true); await onSave(form); setSaving(false) }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial ? 'Edit grid box' : 'New grid box'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            <div className="form-group">
              <label>Puck</label>
              <input value={form.puck_name} onChange={e => set('puck_name', e.target.value)} placeholder="e.g. Puck 3" />
            </div>
            <div className="form-group">
              <label>Box name *</label>
              <input autoFocus value={form.box_name} onChange={e => set('box_name', e.target.value)} placeholder="e.g. Box 7" />
            </div>
          </div>
          <div className="form-group">
            <label>Owner</label>
            <input value={form.owner} onChange={e => set('owner', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
          {!initial && (
            <div style={{ fontSize: 11, color: 'var(--text4)' }}>A box always gets 4 grid slots — the standard cryo-EM grid box capacity.</div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.box_name.trim()}>
            {saving ? <span className="spinner" /> : null}{initial ? 'Save changes' : 'Add box'}
          </button>
        </div>
      </div>
    </div>
  )
}

function GridSlotModal({ grid, onSave, onClose }) {
  const [form, setForm] = useState({ ...grid })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = async () => { setSaving(true); await onSave(form); setSaving(false) }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Grid slot {grid.slot}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Sample name</label>
            <input value={form.sample_name} onChange={e => set('sample_name', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Grid type</label>
            <SmartField fieldKey="Grid Type" value={form.grid_type} onChange={v => set('grid_type', v)} />
          </div>
          <div className="form-group">
            <label>Glow discharge</label>
            <input value={form.glow_discharge} onChange={e => set('glow_discharge', e.target.value)} placeholder="e.g. GloQube Plus 25mA, 60s" />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Freezing instrument</label>
              <SmartField fieldKey="Instrument (vitrification)" value={form.freezing_instrument} onChange={v => set('freezing_instrument', v)} />
            </div>
            <div className="form-group">
              <label>Freezing settings</label>
              <input value={form.freezing_settings} onChange={e => set('freezing_settings', e.target.value)} placeholder="e.g. 90% humidity, 4°C, blot 3s" />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label><input type="checkbox" checked={form.screened} onChange={e => set('screened', e.target.checked)} /> Screened</label>
            </div>
            <div className="form-group">
              <label><input type="checkbox" checked={form.data_acquired} onChange={e => set('data_acquired', e.target.checked)} /> Data acquired</label>
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Acquisition date</label>
              <input type="date" value={form.acquisition_date} onChange={e => set('acquisition_date', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Data location</label>
              <input value={form.data_location} onChange={e => set('data_location', e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>Data name</label>
            <input value={form.data_name} onChange={e => set('data_name', e.target.value)} />
          </div>
          <div className="form-group">
            <label><input type="checkbox" checked={form.discarded} onChange={e => set('discarded', e.target.checked)} /> Discarded</label>
          </div>
          <div className="form-group">
            <label>Comments</label>
            <textarea value={form.comments} onChange={e => set('comments', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? <span className="spinner" /> : null}Save
          </button>
        </div>
      </div>
    </div>
  )
}

function BoxDetail({ box, onBack, onChanged, toast }) {
  const [editingSlot, setEditingSlot] = useState(null)

  const saveSlot = async (form) => {
    try {
      await updateGrid(form.id, form)
      toast('Grid updated'); setEditingSlot(null); onChanged()
    } catch (e) { toast(e.message, 'error') }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <button className="btn btn-sm" onClick={onBack} style={{ alignSelf: 'flex-start' }}><ChevronLeft size={13} /> Back</button>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            {box.puck_name ? `${box.puck_name} / ` : ''}{box.box_name}
          </div>
        </div>
        <div style={{ padding: 12, fontSize: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div><strong>Owner:</strong> {box.owner || '—'}</div>
          <div><strong>Notes:</strong> {box.notes || '—'}</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
        {box.grids.map(g => (
          <div key={g.id} className="card" style={{ cursor: 'pointer', opacity: g.discarded ? .5 : 1 }} onClick={() => setEditingSlot(g)}>
            <div style={{ padding: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Slot {g.slot}</span>
                {g.data_acquired && <ShieldCheck size={13} color="var(--green)" />}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 500 }}>{g.sample_name || <span style={{ color: 'var(--text4)' }}>empty</span>}</div>
              <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 2 }}>{g.grid_type}</div>
              {g.discarded && <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 4 }}>Discarded</div>}
              {g.screened && !g.discarded && <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 3 }}><Check size={10} /> Screened</div>}
            </div>
          </div>
        ))}
      </div>
      {editingSlot && <GridSlotModal grid={editingSlot} onSave={saveSlot} onClose={() => setEditingSlot(null)} />}
    </div>
  )
}

export function GridsPanel({ projectId, toast }) {
  const [boxes, setBoxes] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try { setBoxes(await getGridBoxes(projectId)) }
    catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [projectId])

  useEffect(() => { load() }, [load])

  const handleSave = async (form) => {
    try {
      if (editing) { await updateGridBox(editing.id, form); toast('Box updated') }
      else { await createGridBox(projectId, form); toast('Box added') }
      setShowForm(false); setEditing(null); load()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDelete = async (b) => {
    if (!confirm(`Delete grid box "${b.box_name}"? This removes all 4 grid slots in it.`)) return
    try { await deleteGridBox(b.id); toast('Deleted'); load() } catch (e) { toast(e.message, 'error') }
  }

  if (selected) {
    const current = boxes.find(b => b.id === selected.id) || selected
    return (
      <div className="ed-body">
        <BoxDetail box={current} onBack={() => setSelected(null)} onChanged={load} toast={toast} />
      </div>
    )
  }

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            Grid boxes in this project
          </div>
          <button className="btn btn-sm btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>
            <Plus size={13} /> New box
          </button>
        </div>
        {loading ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : boxes.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text4)' }}>
            <LayoutGrid size={28} style={{ marginBottom: 8, opacity: .5 }} />
            <div style={{ fontSize: 13 }}>No grid boxes yet — register a box to start tracking grid storage.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Puck', 'Box', 'Owner', 'Grids used', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {boxes.map(b => (
                  <tr key={b.id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => setSelected(b)}>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{b.puck_name}</td>
                    <td style={{ padding: '6px 10px', fontWeight: 500 }}>{b.box_name}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{b.owner}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{b.grids.filter(g => g.sample_name && !g.discarded).length}/4</td>
                    <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-xs" onClick={() => { setEditing(b); setShowForm(true) }}><Pencil size={12} /> Edit</button>
                      {' '}
                      <button className="btn btn-xs btn-danger" onClick={() => handleDelete(b)} aria-label="Delete"><Trash2 size={12} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <BoxFormModal initial={editing} onSave={handleSave} onClose={() => { setShowForm(false); setEditing(null) }} />
      )}
    </div>
  )
}
