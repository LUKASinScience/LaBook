import { useEffect, useState } from 'react'
import { Lock, ShieldCheck, Link2 } from 'lucide-react'
import { getEntry, setEntryStatus, lockEntry, verifyEntry, getEntryLinks } from '../utils/api.js'

const STATUSES = [['', '— no status —'], ['planned', 'Planned'], ['running', 'Running'], ['analysed', 'Analysed'], ['discarded', 'Discarded']]

// Status, sign-off (lock + SHA-256) and [[Title]] links for one entry.
export function EntryMetaBar({ entry, onEntryChange, onSelectEntry, entries, toast }) {
  const [links, setLinks] = useState({ outgoing: [], backlinks: [] })
  const locked = !!entry.locked_at

  useEffect(() => {
    getEntryLinks(entry.id).then(setLinks).catch(() => setLinks({ outgoing: [], backlinks: [] }))
  }, [entry.id, entry.notes, entry.updated_at])

  const refresh = async () => onEntryChange(await getEntry(entry.id))
  const run = async (fn, ok) => { try { await fn(); await refresh(); ok && toast(ok) } catch (e) { toast(e.message, 'error') } }
  const open = (id) => { const e = entries.find(x => x.id === id); if (e) onSelectEntry(e) }

  const lock = () => {
    if (!confirm('Sign off this entry?\n\nIt is frozen and a SHA-256 fingerprint is stored. This cannot be undone.')) return
    run(() => lockEntry(entry.id), 'Entry signed off')
  }
  const verify = async () => {
    try {
      const v = await verifyEntry(entry.id)
      toast(v.ok ? 'Intact — content matches the signed fingerprint' : 'WARNING: content differs from the signed fingerprint', v.ok ? undefined : 'error')
    } catch (e) { toast(e.message, 'error') }
  }

  const chip = { fontSize: 11, padding: '2px 8px', borderRadius: 10, border: '1px solid var(--border)', cursor: 'pointer', background: 'transparent', color: 'var(--text2)' }
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontSize: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Status
          <select value={entry.status || ''} disabled={locked}
            onChange={e => run(() => setEntryStatus(entry.id, e.target.value))}>
            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {locked ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title={`SHA-256 ${entry.locked_hash}`}>
            <Lock size={12} /> Signed off {entry.locked_at.slice(0, 16).replace('T', ' ')} UTC · {entry.locked_hash.slice(0, 10)}…
            <button className="btn btn-sm" onClick={verify}><ShieldCheck size={12} /> Verify</button>
          </span>
        ) : (
          <button className="btn btn-sm" onClick={lock}><Lock size={12} /> Sign off</button>
        )}
        {(links.outgoing.length > 0 || links.backlinks.length > 0) && (
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <Link2 size={12} />
            {links.outgoing.map(l => l.id
              ? <button key={'o' + l.title} style={chip} onClick={() => l.kind === 'entry' && open(l.id)}
                  title={l.kind === 'entry' ? 'Links to' : `Links to ${l.kind} (see ${l.kind}s tab)`}>→ {l.kind !== 'entry' && `${l.kind}: `}{l.title}</button>
              : <span key={'o' + l.title} style={{ ...chip, cursor: 'default', opacity: .6 }} title="No entry, sample or protocol with this name">→ {l.title}?</span>)}
            {links.backlinks.map(l => <button key={'b' + l.id} style={chip} onClick={() => open(l.id)} title="Mentions this entry">← {l.title}</button>)}
          </span>
        )}
      </div>
      <div style={{ padding: '0 14px 8px', fontSize: 10, color: 'var(--text4)' }}>
        Tip: write [[Entry title]] in notes or activities to link entries.
      </div>
    </div>
  )
}
