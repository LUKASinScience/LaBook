import { useState, useMemo, useEffect } from 'react'
import { X, Check, Circle, Trash2, CalendarDays, Repeat } from 'lucide-react'
import { getActivityColor } from '../utils/constants.js'
import { createEntry, updatePlanned, deletePlanned, convertPlanned, getCellLines, plannedIcsUrl } from '../utils/api.js'

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']

const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const fmtLong = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function buildMonthGrid(year, month) {
  const first = new Date(year, month, 1)
  const firstWeekday = (first.getDay() + 6) % 7 // Monday = 0
  const start = new Date(year, month, 1 - firstWeekday)
  const days = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    days.push(d)
  }
  return days
}

function buildWeekGrid(anchor) {
  const weekday = (anchor.getDay() + 6) % 7 // Monday = 0
  const start = new Date(anchor)
  start.setDate(anchor.getDate() - weekday)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
}

// New plans are entries with planned activities (one source for calendar, dashboard and .ics).
function plannedEntry(form, cellLines) {
  const cl = cellLines.find(c => c.id === form.cell_line_id)
  const details = { Notes: form.notes, ...(cl ? { 'Cell Line': cl.name } : {}) }
  const n = form.repeat_every_days && form.repeat_count ? Math.min(form.repeat_count, 52) : 0
  const base = new Date(form.planned_date + 'T12:00:00')
  const activities = Array.from({ length: n + 1 }, (_, k) => {
    const d = new Date(base); d.setDate(base.getDate() + k * (form.repeat_every_days || 0))
    return { type: cl ? 'Cell Culture' : 'Experiment', date: keyOf(d), status: 'planned', details, files: [], paper_ids: [],
             protocol_id: form.protocol_ids[0] || null, cell_line_id: form.cell_line_id || null }
  })
  return { title: form.title.trim(), entry_date: form.planned_date, notes: form.notes, protocol_ids: form.protocol_ids, activities }
}

function PlannedFormModal({ initial, defaultDate, protocols, cellLines, onSave, onClose }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    planned_date: initial?.planned_date || defaultDate,
    notes: initial?.notes || '',
    protocol_ids: initial?.protocol_ids || [],
    cell_line_id: initial?.cell_line_id || null,
    repeat_every_days: null,
    repeat_count: null,
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const toggleProtocol = (id) => {
    const ids = form.protocol_ids.includes(id)
      ? form.protocol_ids.filter(x => x !== id)
      : [...form.protocol_ids, id]
    set('protocol_ids', ids)
  }

  const save = async () => {
    if (!form.title.trim()) return
    setSaving(true); await onSave(form); setSaving(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial ? 'Edit planned experiment' : 'Plan experiment'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          {!initial && (
            <div style={{ fontSize: 12, color: 'var(--text4)', marginBottom: 10 }}>
              Creates an experiment entry with a planned activity. Mark it done in the entry once you have run it.
            </div>
          )}
          <div className="form-group">
            <label>Title *</label>
            <input autoFocus value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Date *</label>
            <input type="date" value={form.planned_date} onChange={e => set('planned_date', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={3} />
          </div>
          {!initial && (
            <div className="form-group">
              <label><Repeat size={11} style={{ verticalAlign: '-1px' }} /> Repeat (e.g. periodic media prep, splitting): adds more planned activities to the same entry</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text4)' }}>every</span>
                <input type="number" min={1} style={{ width: 60 }} value={form.repeat_every_days || ''}
                  onChange={e => set('repeat_every_days', e.target.value ? Number(e.target.value) : null)} placeholder="3" />
                <span style={{ fontSize: 12, color: 'var(--text4)' }}>days, for</span>
                <input type="number" min={1} max={52} style={{ width: 60 }} value={form.repeat_count || ''}
                  onChange={e => set('repeat_count', e.target.value ? Number(e.target.value) : null)} placeholder="4" />
                <span style={{ fontSize: 12, color: 'var(--text4)' }}>more times</span>
              </div>
            </div>
          )}
          {cellLines?.length > 0 && (
            <div className="form-group">
              <label>Cell line (if this plans a seeding/splitting)</label>
              <select value={form.cell_line_id || ''} onChange={e => set('cell_line_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">— none —</option>
                {cellLines.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {protocols.length > 0 && (
            <div className="form-group">
              <label>Linked protocols</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {protocols.map(p => (
                  <div key={p.id}
                    onClick={() => toggleProtocol(p.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 10px', borderRadius: 6, cursor: 'pointer',
                      border: form.protocol_ids.includes(p.id) ? '1.5px solid #7c3aed' : '1px solid var(--border)',
                      background: form.protocol_ids.includes(p.id) ? '#f5f3ff' : 'var(--bg)',
                      fontSize: 12,
                    }}>
                    <span style={{ display: 'flex' }}>{form.protocol_ids.includes(p.id) ? <Check size={14} /> : <Circle size={14} />}</span>
                    <span style={{ fontWeight: 500 }}>{p.title}</span>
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
            {initial ? 'Save changes' : 'Create planned entry'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function CalendarPanel({ entries, planned, protocols, projectId, onChange, onOpenEntry, onNewExperiment, toast }) {
  const [viewDate, setViewDate] = useState(() => new Date())
  const [viewMode, setViewMode] = useState('month') // 'month' | 'week'
  const [selected, setSelected] = useState(todayKey())
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [cellLines, setCellLines] = useState([])

  useEffect(() => {
    if (!projectId) return
    getCellLines(projectId).then(setCellLines).catch(() => {})
  }, [projectId])

  const entriesByDay = useMemo(() => {
    const m = {}
    for (const e of entries || []) (m[e.entry_date] ??= []).push(e)
    return m
  }, [entries])

  // Activities sit on their own date and keep their experiment, so a week shows "PCR (Experiment A)".
  const actsByDay = useMemo(() => {
    const m = {}
    for (const e of entries || [])
      (e.activities || []).forEach((a, i) => {
        const d = a.date || e.entry_date
        ;(m[d] ??= []).push({ key: `${e.id}-${i}`, type: a.type, entry: e, color: a.status === 'planned' ? 'var(--amber)' : getActivityColor(a.type).bg, planned: a.status === 'planned', date: d, time: a.start_time })
      })
    return m
  }, [entries])

  const plannedByDay = useMemo(() => {
    const m = {}
    for (const p of planned || []) (m[p.planned_date] ??= []).push(p)
    return m
  }, [planned])

  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const days = useMemo(() => viewMode === 'week' ? buildWeekGrid(viewDate) : buildMonthGrid(year, month), [viewMode, viewDate, year, month])
  const tKey = todayKey()

  const goMonth = (delta) => setViewDate(d => new Date(d.getFullYear(), d.getMonth() + delta, 1))
  const goWeek = (delta) => setViewDate(d => { const n = new Date(d); n.setDate(d.getDate() + delta * 7); return n })
  const goToday = () => { setViewDate(new Date()); setSelected(tKey) }

  const selEntries = entriesByDay[selected] || []
  const selActs = actsByDay[selected] || []
  const selPlanned = plannedByDay[selected] || []

  const handleSave = async (form) => {
    try {
      if (editing) {
        await updatePlanned(editing.id, form)
        toast('Planned experiment updated')
      } else {
        await createEntry(projectId, plannedEntry(form, cellLines))
        toast('Planned entry created')
      }
      setShowForm(false); setEditing(null)
      onChange()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDelete = async (p) => {
    if (!confirm(`Remove planned experiment "${p.title}"?`)) return
    try { await deletePlanned(p.id); onChange(); toast('Removed') }
    catch (e) { toast(e.message, 'error') }
  }

  const handleConvert = async (p) => {
    if (!confirm(`Convert "${p.title}" into a real experiment entry?`)) return
    try { await convertPlanned(p.id); onChange(); toast('Converted to experiment entry') }
    catch (e) { toast(e.message, 'error') }
  }

  const handleReschedule = async (planId, newDateKey) => {
    const p = (planned || []).find(x => x.id === planId)
    if (!p || p.planned_date === newDateKey) return
    try {
      await updatePlanned(planId, { ...p, planned_date: newDateKey })
      onChange(); toast(`Rescheduled to ${newDateKey}`)
    } catch (e) { toast(e.message, 'error') }
  }

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            {viewMode === 'week'
              ? `${days[0].getDate()} ${MONTH_NAMES[days[0].getMonth()].slice(0,3)} – ${days[6].getDate()} ${MONTH_NAMES[days[6].getMonth()].slice(0,3)} ${days[6].getFullYear()}`
              : `${MONTH_NAMES[month]} ${year}`}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setViewMode('month')}
                style={{ borderRadius: 0, background: viewMode === 'month' ? 'var(--blue-lt)' : 'transparent', fontWeight: viewMode === 'month' ? 600 : 400 }}>Month</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setViewMode('week')}
                style={{ borderRadius: 0, background: viewMode === 'week' ? 'var(--blue-lt)' : 'transparent', fontWeight: viewMode === 'week' ? 600 : 400 }}>Week</button>
            </div>
            <button className="btn btn-ghost btn-sm" title="Copy calendar subscription link (Google/Outlook/Apple Calendar)"
              onClick={async () => {
                const url = `${window.location.origin}${plannedIcsUrl(projectId)}`
                try { await navigator.clipboard.writeText(url); toast('Subscription link copied — paste into Google/Outlook/Apple Calendar "subscribe by URL"') }
                catch { toast(url) }
              }}>
              <CalendarDays size={13} /> Subscribe
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => viewMode === 'week' ? goWeek(-1) : goMonth(-1)}>‹</button>
            <button className="btn btn-ghost btn-sm" onClick={goToday}>Today</button>
            <button className="btn btn-ghost btn-sm" onClick={() => viewMode === 'week' ? goWeek(1) : goMonth(1)}>›</button>
          </div>
        </div>
        <div style={{ padding: 10, overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 4 }}>
            {DOW.map(d => (
              <div key={d} style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.3px' }}>{d}</div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
            {days.map(d => {
              const key = keyOf(d)
              const inMonth = d.getMonth() === month
              const dayEntries = entriesByDay[key] || []
              const dayPlanned = plannedByDay[key] || []
              const dayActs = actsByDay[key] || []
              const isToday = key === tKey
              const isSelected = key === selected
              const dayTotal = dayEntries.length + dayPlanned.length + dayActs.length
              const dots = [...dayEntries.slice(0, 4).map(e => ({ key: 'e'+e.id, title: e.title, color: 'var(--blue)' })),
                            ...dayPlanned.slice(0, Math.max(0, 4 - dayEntries.length)).map(p => ({
                              key: 'p'+p.id, title: p.title, color: p.status === 'done' ? 'var(--green)' : 'var(--amber)' })),
                            ...dayActs.slice(0, 4).map(a => ({ key: 'a'+a.key, title: `${a.type} · ${a.entry.title}`, color: a.color }))].slice(0, 4)
              const overdue = dayPlanned.some(p => p.status !== 'done' && key < tKey)
              return (
                <button key={key} type="button" onClick={() => setSelected(key)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/plain')); if (id) handleReschedule(id, key) }}
                  style={{
                    minHeight: viewMode === 'week' ? 120 : 56, borderRadius: 6, padding: '5px 6px', cursor: 'pointer',
                    border: isSelected ? '1.5px solid var(--blue)' : overdue ? '1px solid var(--red)' : '1px solid var(--border)',
                    background: isSelected ? 'var(--blue-lt)' : (inMonth ? 'var(--surface)' : 'var(--bg)'),
                    opacity: inMonth ? 1 : .5,
                    display: 'flex', flexDirection: 'column', gap: 3,
                    font: 'inherit', textAlign: 'left', alignItems: 'stretch',
                  }}>
                  <span style={{
                    fontSize: 11, fontWeight: isToday ? 700 : 500,
                    color: isToday ? 'var(--blue)' : overdue ? 'var(--red)' : 'var(--text2)',
                  }}>{d.getDate()}</span>
                  {viewMode === 'week' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, overflow: 'hidden' }}>
                      {[...dayEntries.map(e => ({ key: 'e'+e.id, title: e.title, color: 'var(--blue)', bg: 'var(--blue-lt)' })),
                        ...dayPlanned.map(p => ({ key: 'p'+p.id, title: p.title, color: p.status === 'done' ? 'var(--green)' : 'var(--amber)', bg: p.status === 'done' ? 'var(--green-lt)' : 'var(--amber-lt)' })),
                        ...dayActs.map(a => ({ key: 'a'+a.key, title: `${a.type} · ${a.entry.title}`, label: `${a.type} (${a.entry.title})`, color: a.color, bg: 'var(--surface2)' }))]
                        .slice(0, 6).map(item => (
                        <span key={item.key} title={item.title} style={{
                          fontSize: 10, padding: '1px 4px', borderRadius: 3, background: item.bg, color: item.color,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 500,
                        }}>{item.label || item.title}</span>
                      ))}
                      {dayTotal > 6 && <span style={{ fontSize: 9, color: 'var(--text4)', fontWeight: 600 }}>+{dayTotal - 6} more</span>}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
                      {dots.map(dot => (
                        <span key={dot.key} title={dot.title} style={{ width: 6, height: 6, borderRadius: '50%', background: dot.color }} />
                      ))}
                      {dayTotal > 4 && (
                        <span style={{ fontSize: 9, color: 'var(--text4)', fontWeight: 600 }}>+{dayTotal - 4}</span>
                      )}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--amber)' }} />
            {fmtLong(selected)}
          </div>
          <button className="btn btn-sm btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>
            + Plan experiment
          </button>
        </div>
        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, color: 'var(--text4)', lineHeight: 1.5 }}>
            "Plan experiment" creates an experiment with a planned activity per date. Convert each to a real one when you do it.
            {onNewExperiment && <> <button className="btn btn-ghost btn-sm" style={{ padding: '0 4px', fontSize: 11 }} onClick={onNewExperiment}>New experiment…</button></>}
          </div>
          {selEntries.length === 0 && selPlanned.length === 0 && selActs.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>Nothing on this day.</div>
          )}
          {selEntries.map(e => (
            <div key={'e'+e.id} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px',
              borderRadius: 6, border: '1px solid var(--border)', background: 'var(--blue-lt)',
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--blue)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{e.title}</div>
                <div style={{ fontSize: 10, color: 'var(--text4)' }}>Logged experiment{e.conductors ? ` · ${e.conductors}` : ''}</div>
              </div>
            </div>
          ))}
          {selActs.map(a => (
            <div key={'a'+a.key} onClick={() => onOpenEntry?.(a.entry)} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', cursor: onOpenEntry ? 'pointer' : 'default',
              borderRadius: 6, border: '1px solid var(--border)', borderLeft: `4px solid ${a.color}`, background: 'var(--surface)',
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{a.type}{a.time ? ` · ${a.time}` : ''}{a.planned && <span style={{ fontSize: 10, fontWeight: 600, marginLeft: 6, color: a.date < tKey ? 'var(--red)' : 'var(--amber)' }}>{a.date < tKey ? 'planned · overdue' : 'planned'}</span>}</div>
                <div style={{ fontSize: 10, color: 'var(--text4)' }}>Activity in experiment “{a.entry.title}”</div>
              </div>
            </div>
          ))}
          {selPlanned.map(p => {
            const overdue = p.status !== 'done' && p.planned_date < tKey
            return (
            <div key={'p'+p.id}
              draggable={p.status !== 'done'}
              onDragStart={e => e.dataTransfer.setData('text/plain', String(p.id))}
              title={p.status !== 'done' ? 'Drag onto a day in the calendar to reschedule' : undefined}
              style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px',
              borderRadius: 6, border: overdue ? '1px solid var(--red)' : '1px solid var(--border)',
              background: p.status === 'done' ? 'var(--green-lt)' : overdue ? 'var(--red-lt)' : 'var(--amber-lt)',
              cursor: p.status !== 'done' ? 'grab' : 'default',
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: p.status === 'done' ? 'var(--green)' : overdue ? 'var(--red)' : 'var(--amber)' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', textDecoration: p.status === 'done' ? 'line-through' : 'none' }}>
                  {p.title}{overdue && <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--red)', marginLeft: 6 }}>overdue</span>}
                </div>
                {p.notes && <div style={{ fontSize: 10, color: 'var(--text4)' }}>{p.notes}</div>}
              </div>
              {p.status !== 'done' && (
                <>
                  <button className="btn btn-xs" onClick={() => { setEditing(p); setShowForm(true) }}>Edit</button>
                  <button className="btn btn-xs btn-primary" onClick={() => handleConvert(p)}>→ Entry</button>
                  <button className="btn btn-xs btn-danger" onClick={() => handleDelete(p)} aria-label="Delete"><Trash2 size={12} /></button>
                </>
              )}
              {p.status === 'done' && (
                <span style={{ fontSize: 10, color: 'var(--green)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}><Check size={11} /> Converted</span>
              )}
            </div>
            )
          })}
        </div>
      </div>

      {showForm && (
        <PlannedFormModal
          initial={editing}
          defaultDate={selected}
          protocols={protocols || []}
          cellLines={cellLines}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditing(null) }}
        />
      )}
    </div>
  )
}
