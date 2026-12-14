import { useState } from 'react'
import { getBadgeClass } from '../utils/constants.js'

function fmt(d) {
  if (!d) return ''
  return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  })
}

export function EntryPanel({ entries, activeEntry, onSelect, onNew, project }) {
  const [search, setSearch] = useState('')

  if (!project) return (
    <div className="entry-panel">
      <div className="ep-header"><span className="ep-title">Experiments</span></div>
      <div className="ep-empty">Select a project<br/>to view experiments</div>
    </div>
  )

  const filtered = entries.filter(e => {
    if (!search) return true
    const s = search.toLowerCase()
    return e.title.toLowerCase().includes(s) ||
      e.entry_date.includes(s) ||
      (e.conductors || '').toLowerCase().includes(s)
  })

  return (
    <div className="entry-panel">
      <div className="ep-header">
        <span className="ep-title" style={{ color: project.color }}>{project.name}</span>
        <button className="ep-add" data-tour="new" onClick={onNew} title="New experiment"
          style={{ width: 'auto', height: 24, padding: '0 9px', gap: 5, border: 'none', color: 'white', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font)' }}>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <line x1="6" y1="1" x2="6" y2="11" stroke="white" strokeWidth="2" strokeLinecap="round"/>
            <line x1="1" y1="6" x2="11" y2="6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          New experiment
        </button>
      </div>

      {/* Search */}
      <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--border)' }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Search experiments" placeholder="Search experiments…"
          style={{
            width: '100%', padding: '5px 8px', fontSize: 12,
            border: '1px solid var(--border)', borderRadius: 5,
            background: 'var(--bg)', fontFamily: 'var(--font)', outline: 'none',
          }}
        />
      </div>

      <div style={{ padding: '4px 8px 2px', fontSize: 10, color: 'var(--text4)' }}>
        Experiments {filtered.length !== entries.length ? `(${filtered.length}/${entries.length})` : `(${entries.length})`}
      </div>

      <div className="ep-list">
        {filtered.length === 0 && (
          <div className="ep-empty">
            {search ? 'No matches.' : 'No experiments yet.\nClick New experiment to add one.'}
          </div>
        )}
        {filtered.map(e => {
          const types = [...new Set((e.activities || []).map(a => a.type))]
          return (
            <div key={e.id}
              className={`ep-entry ${activeEntry?.id === e.id ? 'active' : ''}`}
              onClick={() => onSelect(e)}>
              <div className="ep-date">{fmt(e.entry_date)}</div>
              <div className="ep-name">{e.locked_at ? '🔒 ' : ''}{e.title}</div>
              {e.status && <div style={{ fontSize: 10, color: 'var(--text4)', textTransform: 'capitalize' }}>{e.status}</div>}
              {types.length > 0 && (
                <div className="ep-badges">
                  {types.slice(0, 2).map(t => (
                    <span key={t} className={`ep-badge ${getBadgeClass(t)}`}>
                      {t.length > 18 ? t.slice(0, 16) + '…' : t}
                    </span>
                  ))}
                  {types.length > 2 && <span className="ep-badge badge-default">+{types.length - 2}</span>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
