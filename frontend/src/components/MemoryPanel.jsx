import { useState, useEffect } from 'react'
import { Search, X, FolderPlus } from 'lucide-react'
import { searchMemory, reindexMemory, errMsg } from '../utils/api.js'
import { FolderPicker } from './AuthGate.jsx'

const KEY = 'labook.memory.dirs'
const savedDirs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }

// Snippets may carry <b>/<mark> tags around matches; render them without innerHTML.
function Snippet({ text }) {
  return <>{String(text || '').split(/(<(?:b|mark)>.*?<\/(?:b|mark)>)/g).map((p, i) =>
    i % 2 ? <mark key={i}>{p.replace(/<[^>]+>/g, '')}</mark> : p.replace(/<[^>]+>/g, ''))}</>
}

export function MemoryPanel({ entries, onSelectEntry, onSwitchTab, toast }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dirs, setDirs] = useState(savedDirs)
  const [picking, setPicking] = useState(false)

  const search = async (e) => {
    e.preventDefault()
    if (!q.trim()) return
    setBusy(true); setError('')
    try { setHits(await searchMemory(q.trim())) }
    catch (err) { setError(errMsg(err)); setHits(null) }
    setBusy(false)
  }

  const reindex = async (list) => {
    setBusy(true)
    try { await reindexMemory(list.length ? list : undefined) }
    catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }
  const saveDirs = (list) => {
    setDirs(list); try { localStorage.setItem(KEY, JSON.stringify(list)) } catch {}
    reindex(list)
  }
  useEffect(() => { reindex(dirs) }, [])  // keep the index fresh whenever the tab opens

  // Assumes LaBook entry hits use the entry id (optionally "prefix:id") as hit id.
  const entryFor = (h) => h.source === 'labook' && entries.find(e => String(e.id) === String(h.meta?.id))
  const open = (e) => { onSelectEntry(e); onSwitchTab('experiment') }

  return (
    <div className="ed-body">
      <form onSubmit={search} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Ask your lab: e.g. mycoplasma OR &quot;gel filtration&quot;"
          style={{ flex: 1, padding: '7px 10px', border: '1px solid var(--border2)', borderRadius: 'var(--r)', fontSize: 13, fontFamily: 'var(--font)', background: 'var(--surface)', color: 'var(--text)' }} />
        <button className="btn btn-primary" disabled={busy || !q.trim()}><Search size={13} /> Search</button>
      </form>

      {busy && <div style={{ color: 'var(--text4)', fontSize: 12 }}><span className="spinner" /> Working...</div>}
      {error && <div style={{ color: 'var(--red)', fontSize: 12 }}>{error}</div>}
      {!busy && !error && hits === null && <div className="ep-empty">Search your entries, samples, grids and RELION jobs.</div>}
      {!busy && hits?.length === 0 && <div className="ep-empty">No matches.</div>}

      {hits?.map(h => {
        const entry = entryFor(h)
        return (
          <div key={`${h.source}:${h.kind}:${h.path}:${h.title}`} className="card" style={{ marginBottom: 8, cursor: entry ? 'pointer' : 'default' }}
            onClick={entry ? () => open(entry) : undefined}>
            <div className="card-body">
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                <span className="badge badge-default">{h.source.split(':')[0]}</span>
                <span className="badge badge-default">{h.kind}</span>
                <strong style={{ fontSize: 13, color: 'var(--text)' }}>{h.title}</strong>
                {h.ts && <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text4)' }}>{String(h.ts).slice(0, 10)}</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text3)' }}><Snippet text={h.snippet} /></div>
              {h.path && !h.source.startsWith('reliontree') && <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 4, wordBreak: 'break-all' }}>{h.path}</div>}
            </div>
          </div>
        )
      })}

      <div style={{ marginTop: 18, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 12, color: 'var(--text3)' }}>Also search RELION projects:</span>
        {dirs.map(d => (
          <span key={d} className="badge badge-default" title={d} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            {d.split('/').filter(Boolean).pop()}
            <X size={11} style={{ cursor: 'pointer' }} onClick={() => saveDirs(dirs.filter(x => x !== d))} />
          </span>
        ))}
        <button className="btn" onClick={() => setPicking(true)}><FolderPlus size={13} /> Add folder</button>
      </div>
      {picking && <FolderPicker start="" onClose={() => setPicking(false)}
        onPick={p => { setPicking(false); if (!dirs.includes(p)) saveDirs([...dirs, p]) }} />}
    </div>
  )
}
