import { useState, useEffect, useCallback } from 'react'
import { FlaskConical, Plus, Pencil, Trash2, X, Users, User } from 'lucide-react'
import { getStocks, createStock, updateStock, deleteStock } from '../utils/api.js'
import { SmartField } from './ActivityModal.jsx'

const EMPTY = { name: '', concentration: '', solvent: '', volume: '', storage_location: '', owner: '', shared: true, prepared_date: '', expiry_date: '', notes: '' }

function isExpiringSoon(expiry_date) {
  if (!expiry_date) return false
  const days = (new Date(expiry_date) - new Date()) / 86400000
  return days >= 0 && days <= 7
}

function StockFormModal({ initial, currentUser, onSave, onClose }) {
  const [form, setForm] = useState(initial ? { ...initial } : { ...EMPTY, owner: currentUser })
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
          <span className="modal-title">{initial ? 'Edit stock solution' : 'Add stock solution'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Name *</label>
            <input autoFocus value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. 1M Tris pH 8.0" />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Concentration</label>
              <input value={form.concentration} onChange={e => set('concentration', e.target.value)} placeholder="e.g. 1 M, 10x" />
            </div>
            <div className="form-group">
              <label>Solvent / buffer base</label>
              <input value={form.solvent} onChange={e => set('solvent', e.target.value)} placeholder="e.g. dH2O, PBS" />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Volume</label>
              <input value={form.volume} onChange={e => set('volume', e.target.value)} placeholder="e.g. 500 ml" />
            </div>
            <div className="form-group">
              <label>Storage Location</label>
              <SmartField fieldKey="Storage Location" value={form.storage_location} onChange={v => set('storage_location', v)} />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Prepared date</label>
              <input type="date" value={form.prepared_date} onChange={e => set('prepared_date', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Expiry date</label>
              <input type="date" value={form.expiry_date} onChange={e => set('expiry_date', e.target.value)} />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Owner</label>
              <input value={form.owner} onChange={e => set('owner', e.target.value)} placeholder="who made it" />
            </div>
            <div className="form-group">
              <label>Visibility</label>
              <select value={form.shared ? '1' : '0'} onChange={e => set('shared', e.target.value === '1')}>
                <option value="1">Shared — anyone in the lab can use it</option>
                <option value="0">Personal — mine only</option>
              </select>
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
            {saving ? <span className="spinner" /> : null}{initial ? 'Save changes' : 'Add stock'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function StocksPanel({ user, toast }) {
  const [stocks, setStocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try { setStocks(await getStocks()) }
    catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const handleSave = async (form) => {
    try {
      if (editing) { await updateStock(editing.id, form); toast('Stock updated') }
      else { await createStock(form); toast('Stock added') }
      setShowForm(false); setEditing(null)
      load()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDelete = async (s) => {
    if (!confirm(`Delete stock "${s.name}"?`)) return
    try { await deleteStock(s.id); toast('Deleted'); load() }
    catch (e) { toast(e.message, 'error') }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-header-left">
          <div className="card-dot" style={{ background: 'var(--blue)' }} />
          Stock solutions (shared)
        </div>
        <button className="btn btn-sm btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>
          <Plus size={13} /> Add stock
        </button>
      </div>
      {loading ? (
        <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
      ) : stocks.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text4)' }}>
          <FlaskConical size={28} style={{ marginBottom: 8, opacity: .5 }} />
          <div style={{ fontSize: 13 }}>No stock solutions yet — register buffers and working stocks as you prepare them.</div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Name', 'Conc.', 'Volume', 'Storage Location', 'Owner', '', 'Expiry', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                    color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stocks.map(s => {
                const expiring = isExpiringSoon(s.expiry_date)
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border)', background: expiring ? 'var(--amber-lt)' : 'transparent' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 500, minWidth: 140 }}>{s.name}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{s.concentration}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{s.volume}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{s.storage_location}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{s.owner}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <span title={s.shared ? 'Shared' : 'Personal'} style={{ display: 'inline-flex', color: s.shared ? 'var(--green)' : 'var(--text4)' }}>
                        {s.shared ? <Users size={13} /> : <User size={13} />}
                      </span>
                    </td>
                    <td style={{ padding: '6px 10px', color: expiring ? 'var(--amber)' : 'var(--text4)', fontWeight: expiring ? 600 : 400 }}>
                      {s.expiry_date}
                    </td>
                    <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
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

      {showForm && (
        <StockFormModal initial={editing} currentUser={user?.name || ''} onSave={handleSave}
          onClose={() => { setShowForm(false); setEditing(null) }} />
      )}
    </div>
  )
}
