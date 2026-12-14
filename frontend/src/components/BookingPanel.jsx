import { useState, useEffect, useCallback } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { getResources, createResource, deleteResource, getBookings, createBooking, deleteBooking, errMsg } from '../utils/api.js'

const day = (s) => s.slice(0, 10)

export function BookingPanel({ projectId, toast }) {
  const [res, setRes] = useState([]), [bks, setBks] = useState([])
  const [name, setName] = useState('')
  const [f, setF] = useState({ resource_id: '', start: '', end: '', title: '' })
  const [conflict, setConflict] = useState('')
  const load = useCallback(() => !projectId ? undefined : Promise.all([getResources(projectId), getBookings(projectId)])
    .then(([r, b]) => { setRes(r); setBks(b) }).catch(e => toast(errMsg(e), 'error')), [projectId])
  useEffect(() => { load() }, [load])
  const act = async (fn) => { try { await fn(); setConflict(''); await load() } catch (e) { setConflict(errMsg(e)) } }
  const rname = (id) => res.find(r => r.id === id)?.name || '?'
  const days = [...new Set(bks.map(b => day(b.start)))]

  return (
    <div className="ed-body">
      <h3 style={{ fontSize: 13, fontWeight: 600, margin: '0 0 6px' }}>Devices</h3>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        <input aria-label="New device name" value={name} onChange={e => setName(e.target.value)} placeholder="New device, e.g. Krios, Vitrobot" />
        <button className="btn" disabled={!name.trim()} onClick={() => act(() => createResource(projectId, { name }).then(() => setName('')))}><Plus size={14} /> Add device</button>
      </div>
      {!res.length && <div style={{ color: 'var(--text4)', fontStyle: 'italic', marginBottom: 14 }}>No devices yet. Add one above to start booking.</div>}
      <h3 style={{ fontSize: 13, fontWeight: 600, margin: '0 0 6px' }}>Book a device</h3>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        <select aria-label="Device" value={f.resource_id} onChange={e => setF({ ...f, resource_id: e.target.value })}>
          <option value="">Device…</option>{res.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <input type="datetime-local" aria-label="Start" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} />
        <input type="datetime-local" aria-label="End" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} />
        <input aria-label="Title or who" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Title / who" />
        <button className="btn btn-primary" disabled={!f.resource_id || !f.start || !f.end}
          onClick={() => act(() => createBooking({ ...f, resource_id: Number(f.resource_id) }))}>Book</button>
      </div>
      {conflict && <div role="alert" style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{conflict}</div>}

      {!bks.length && <div style={{ color: 'var(--text4)', fontStyle: 'italic', marginTop: 10 }}>No bookings yet.</div>}
      {days.map(d => (
        <div key={d} style={{ marginTop: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--text3)' }}>{new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          {bks.filter(b => day(b.start) === d).map(b => (
            <div key={b.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, padding: '3px 0' }}>
              <span style={{ width: 110, color: 'var(--text3)' }}>{b.start.slice(11, 16)}–{b.end.slice(11, 16)}</span>
              <strong>{rname(b.resource_id)}</strong><span style={{ flex: 1 }}>{b.title}</span>
              <button className="btn btn-ghost btn-sm" aria-label="Delete booking" onClick={() => act(() => deleteBooking(b.id))}><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      ))}
      {res.length > 0 && <div style={{ marginTop: 18, fontSize: 11, color: 'var(--text4)' }}>
        Devices: {res.map(r => <span key={r.id} style={{ marginRight: 10 }}>{r.name} <a href="#" onClick={e => { e.preventDefault(); confirm(`Delete ${r.name} and its bookings?`) && act(() => deleteResource(r.id)) }}>×</a></span>)}
      </div>}
    </div>
  )
}
