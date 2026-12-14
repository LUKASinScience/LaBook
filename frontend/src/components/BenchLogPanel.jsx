import { localDate } from '../utils/constants.js'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { NotebookText, Trash2 } from 'lucide-react'
import { getBenchLog, createBenchLog, updateBenchLog, deleteBenchLog, updateEntry } from '../utils/api.js'
import { ACTIVITY_TYPES, getActivityCategory } from '../utils/constants.js'

const dayKey = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const hhmm = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const todayDayKey = () => dayKey(new Date().toISOString())
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const OTHER_CATEGORY = { id: 'other', label: 'Other', color: '#6b7280' }

function minsBetween(startIso, endIso) {
  if (!startIso || !endIso) return 0
  return Math.round((new Date(endIso) - new Date(startIso)) / 60000)
}
function fmtMins(mins) {
  if (mins < 60) return `${mins}m`
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}
function duration(startIso, endIso) {
  const mins = minsBetween(startIso, endIso)
  return mins ? fmtMins(mins) : null
}

// Markdown grouped by day, oldest first within each day — for pasting into a notebook.
function exportWorkLog(items, entryTitle) {
  const days = new Map()
  for (const e of [...items].reverse()) {
    const k = dayKey(e.logged_at)
    days.set(k, [...(days.get(k) || []), e])
  }
  const out = []
  if (entryTitle) out.push(`# ${entryTitle}`, '')
  for (const [day, es] of days) {
    out.push(entryTitle ? `## ${day}` : `# Work log · ${day}`, '')
    for (const e of es) out.push(`${entryTitle ? '###' : '##'} ${hhmm(e.logged_at)} · ${e.title || 'Note'}`, e.text, '')
  }
  return out.join('\n').trim() + '\n'
}

function categoryFor(activityType) {
  return ACTIVITY_TYPES.includes(activityType) ? getActivityCategory(activityType) : OTHER_CATEGORY
}

export function BenchLogPanel({ projectId, entries, onEntryChange, toast }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('today') // 'today' | 'all' | entry id
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [activityType, setActivityType] = useState('')
  const [editingId, setEditingId] = useState(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try { setItems(await getBenchLog(projectId)) }
    catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [projectId])

  useEffect(() => { load() }, [load])

  const shown = useMemo(() => {
    if (view === 'all') return items
    if (view === 'today') return items.filter(e => dayKey(e.logged_at) === todayDayKey())
    return items.filter(e => e.entry_id === view)
  }, [items, view])

  const entryTitle = typeof view === 'number' ? entries.find(e => e.id === view)?.title : undefined

  const addNote = async () => {
    if (!text.trim() && !title.trim()) return
    const type = activityType.trim()
    const linkedEntryId = typeof view === 'number' ? view : null

    // Linked to an experiment + has an activity type: this is a real,
    // timestamped Activity on that entry, not a standalone log line — so it
    // shows up under Experiment > Activities, not just in this list.
    if (linkedEntryId && type) {
      const targetEntry = entries.find(e => e.id === linkedEntryId)
      if (!targetEntry) { toast('Experiment not found', 'error'); return }
      const now = new Date()
      const act = {
        type, date: localDate(now),
        details: { Notes: text.trim() || title.trim() }, files: [], paper_ids: [],
        start_time: now.toTimeString().slice(0, 5), end_time: null,
      }
      try {
        const acts = [...(targetEntry.activities || []), act]
        const updated = await updateEntry(linkedEntryId, { ...targetEntry, activities: acts })
        onEntryChange?.(updated)
        toast('Activity started — see Experiment > Activities')
        setTitle(''); setText(''); setActivityType('')
      } catch (e) { toast(e.message, 'error') }
      return
    }

    try {
      await createBenchLog(projectId, {
        title: title.trim() || 'Note', text: text.trim() || title.trim(),
        activity_type: type,
        entry_id: linkedEntryId,
      })
      setTitle(''); setText(''); setActivityType(''); load()
    } catch (e) { toast(e.message, 'error') }
  }

  const remove = async (id) => {
    try { await deleteBenchLog(id); load() } catch (e) { toast(e.message, 'error') }
  }

  const stop = async (item) => {
    try { await updateBenchLog(item.id, { ...item, ended_at: new Date().toISOString() }); load() }
    catch (e) { toast(e.message, 'error') }
  }

  const saveEdit = async (item, patch) => {
    try { await updateBenchLog(item.id, { ...item, ...patch }); setEditingId(null); load() }
    catch (e) { toast(e.message, 'error') }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportWorkLog(shown, entryTitle))
      toast('Copied')
    } catch { toast('Could not copy', 'error') }
  }

  const days = useMemo(() => {
    const m = new Map()
    for (const e of shown) { const k = dayKey(e.logged_at); m.set(k, [...(m.get(k) || []), e]) }
    return [...m.entries()]
  }, [shown])

  // Analytics — over the full history, not the current day/entry filter, so
  // "time per weekday" etc. actually has something to compare. Combines
  // unfiled/general Work Log notes with timestamped Activities on entries
  // (the latter are the source of truth once a note is linked to an
  // experiment — see addNote), so the dashboard covers both.
  const activityTimeEntries = useMemo(() => {
    const out = []
    for (const e of entries || []) {
      for (const act of e.activities || []) {
        if (act.type && act.start_time && act.end_time) {
          out.push({ activity_type: act.type, logged_at: `${act.date}T${act.start_time}`, ended_at: `${act.date}T${act.end_time}` })
        }
      }
    }
    return out
  }, [entries])

  const timed = useMemo(() =>
    [...items.filter(e => e.activity_type && e.ended_at), ...activityTimeEntries]
  , [items, activityTimeEntries])

  // Suggestions for the activity-type field: the known activity catalogue
  // plus anything typed before in this log — pick an old one or type a new one.
  const activityTypeOptions = useMemo(() => {
    const used = new Set(items.map(e => e.activity_type).filter(Boolean))
    return [...new Set([...ACTIVITY_TYPES, ...used])]
  }, [items])

  // Quick-pick chips for recently used types — datalist alone is easy to miss
  // (no visible affordance until you start typing, especially in Safari).
  // `items` is already ordered newest-first by the API.
  const recentActivityTypes = useMemo(() => {
    const seen = new Set()
    const out = []
    for (const e of items) {
      if (!e.activity_type || seen.has(e.activity_type)) continue
      seen.add(e.activity_type); out.push(e.activity_type)
      if (out.length === 6) break
    }
    return out
  }, [items])

  const byCategory = useMemo(() => {
    const m = new Map()
    for (const e of timed) {
      const cat = categoryFor(e.activity_type)
      const cur = m.get(cat.id) || { ...cat, mins: 0 }
      cur.mins += minsBetween(e.logged_at, e.ended_at)
      m.set(cat.id, cur)
    }
    return [...m.values()].sort((a, b) => b.mins - a.mins)
  }, [timed])

  const byWeekday = useMemo(() => {
    const mins = [0, 0, 0, 0, 0, 0, 0] // Mon..Sun
    for (const e of timed) {
      const d = (new Date(e.logged_at).getDay() + 6) % 7 // JS: Sun=0 -> Mon=0
      mins[d] += minsBetween(e.logged_at, e.ended_at)
    }
    return WEEKDAYS.map((label, i) => ({ label, mins: mins[i] }))
  }, [timed])

  const totalTrackedMins = timed.reduce((s, e) => s + minsBetween(e.logged_at, e.ended_at), 0)
  const maxCategoryMins = Math.max(1, ...byCategory.map(c => c.mins))
  const maxWeekdayMins = Math.max(1, ...byWeekday.map(d => d.mins))

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            Work log
          </div>
        </div>
        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button className={`btn btn-xs ${view === 'today' ? 'btn-primary' : ''}`} onClick={() => setView('today')}>Today</button>
            <button className={`btn btn-xs ${view === 'all' ? 'btn-primary' : ''}`} onClick={() => setView('all')}>All</button>
            {(entries || []).slice(0, 12).map(e => (
              <button key={e.id} className={`btn btn-xs ${view === e.id ? 'btn-primary' : ''}`} onClick={() => setView(e.id)}>{e.title}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="form-group" style={{ marginBottom: 0, flex: 2 }}>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="title (optional)" />
            </div>
            <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
              <input value={activityType} onChange={e => setActivityType(e.target.value)} placeholder="activity type" list="worklog-activity-types" />
              <datalist id="worklog-activity-types">
                {activityTypeOptions.map(t => <option key={t} value={t} />)}
              </datalist>
            </div>
          </div>
          {recentActivityTypes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {recentActivityTypes.map(t => (
                <button key={t} type="button"
                  className={`btn btn-xs ${activityType === t ? 'btn-primary' : ''}`}
                  onClick={() => setActivityType(t)}>{t}</button>
              ))}
            </div>
          )}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={2}
              placeholder="note, e.g. cells ~80% confluent, passaged 1:6"
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addNote() }} />
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="btn btn-sm btn-primary" onClick={addNote}>Start / add note</button>
            <span style={{ fontSize: 11, color: 'var(--text4)' }}>
              {entryTitle
                ? (activityType.trim() ? `→ Activity on ${entryTitle}` : `→ ${entryTitle}`)
                : view === 'today' ? '→ today, unfiled' : '→ unfiled'}
            </span>
          </div>
        </div>
      </div>

      {timed.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div className="card-header-left">
              <div className="card-dot" style={{ background: 'var(--green)' }} />
              Time tracked — {fmtMins(totalTrackedMins)} total
            </div>
          </div>
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 8 }}>By category</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {byCategory.map(cat => (
                  <div key={cat.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, color: 'var(--text2)', width: 150, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.label}</span>
                    <div style={{ flex: 1, height: 8, background: 'var(--surface2)', borderRadius: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${(cat.mins / maxCategoryMins) * 100}%`, height: '100%', background: cat.color, borderRadius: 4 }} />
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text3)', width: 52, textAlign: 'right', flexShrink: 0, fontFamily: 'var(--mono)' }}>{fmtMins(cat.mins)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 8 }}>By day of week</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 90 }}>
                {byWeekday.map(d => (
                  <div key={d.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: 9, color: 'var(--text4)', fontFamily: 'var(--mono)' }}>{d.mins > 0 ? fmtMins(d.mins) : ''}</span>
                    <div style={{ width: '100%', maxWidth: 28, height: `${Math.max(4, (d.mins / maxWeekdayMins) * 64)}px`, background: 'var(--blue)', borderRadius: '4px 4px 2px 2px', opacity: d.mins > 0 ? 1 : 0.15 }} />
                    <span style={{ fontSize: 10, color: 'var(--text3)' }}>{d.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><NotebookText size={13} /> Entries {shown.length > 0 ? `(${shown.length})` : ''}</div>
          {shown.length > 0 && (
            <button className="btn btn-xs" onClick={copy}>Copy text</button>
          )}
        </div>
        {loading ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : shown.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text4)', fontSize: 12 }}>
            {view === 'today' ? 'Nothing logged today.' : view === 'all' ? 'Nothing logged yet.' : 'Nothing logged for this experiment yet.'}
          </div>
        ) : (
          <div>
            {days.map(([day, es]) => (
              <div key={day}>
                <div style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', borderBottom: '1px solid var(--border)' }}>{day}</div>
                {es.map(e => (
                  <div key={e.id} style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8 }}>
                    <span style={{ fontSize: 11, color: 'var(--text4)', fontFamily: 'var(--mono)', flexShrink: 0, paddingTop: 1 }}>{hhmm(e.logged_at)}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {editingId === e.id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <input defaultValue={e.title} id={`et-${e.id}`} style={{ fontWeight: 600 }} />
                          <textarea defaultValue={e.text} id={`ex-${e.id}`} rows={2} />
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-xs btn-primary" onClick={() => saveEdit(e, {
                              title: document.getElementById(`et-${e.id}`).value,
                              text: document.getElementById(`ex-${e.id}`).value,
                            })}>Save</button>
                            <button className="btn btn-xs" onClick={() => setEditingId(null)}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <div onClick={() => setEditingId(e.id)} style={{ cursor: 'text' }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', display: 'flex', gap: 6, alignItems: 'center' }}>
                            {e.title}
                            {e.activity_type && <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text4)' }}>· {e.activity_type}</span>}
                            {e.activity_type && (e.ended_at
                              ? <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text4)' }}>· {duration(e.logged_at, e.ended_at)}</span>
                              : <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--blue)' }}>· running</span>)}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text2)', whiteSpace: 'pre-wrap' }}>{e.text}</div>
                        </div>
                      )}
                    </div>
                    {e.activity_type && !e.ended_at && <button className="btn btn-xs" onClick={() => stop(e)}>Stop</button>}
                    <button className="btn btn-ghost btn-xs" onClick={() => remove(e.id)} aria-label="Delete"><Trash2 size={12} /></button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
