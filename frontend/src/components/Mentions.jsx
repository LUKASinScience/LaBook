import { useEffect, useState } from 'react'

// Entries that mention an item as [[Name]]; `load` is getSampleMentions / getProtocolMentions.
export function Mentions({ id, load, entries, onSelectEntry }) {
  const [list, setList] = useState([])
  useEffect(() => { load(id).then(setList).catch(() => setList([])) }, [id, entries])
  if (!list.length) return null
  return (
    <div style={{ padding: '6px 12px', fontSize: 11, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      <span style={{ color: 'var(--text4)' }}>Mentioned in</span>
      {list.map(m => (
        <button key={m.id} className="btn btn-sm" style={{ fontSize: 11, padding: '1px 7px' }}
          onClick={() => { const e = (entries || []).find(x => x.id === m.id); if (e && onSelectEntry) onSelectEntry(e) }}>
          {m.title}
        </button>
      ))}
    </div>
  )
}
