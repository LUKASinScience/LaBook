import { useState } from 'react'
import { GitBranch, Copy, Download, FolderOpen } from 'lucide-react'
import { recordProvenance, provenanceMethods, errMsg } from '../utils/api.js'
import { FolderPicker } from './AuthGate.jsx'

const KEY = 'labook.provenance.dir'
const lastDir = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }

const inputStyle = { padding: '7px 10px', border: '1px solid var(--border2)', borderRadius: 'var(--r)', fontSize: 13, fontFamily: 'var(--font)', background: 'var(--surface)', color: 'var(--text)' }

export function ProvenancePanel({ toast }) {
  const [dir, setDir] = useState(lastDir)
  const [picking, setPicking] = useState(false)
  const [hash, setHash] = useState(false)
  const [record, setRecord] = useState(null)
  const [target, setTarget] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const methods = async (rec, tgt) => {
    try { setText((await provenanceMethods(rec, tgt || undefined)).text) }
    catch (err) { setError(errMsg(err)) }
  }

  const build = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setText(''); setTarget('')
    try {
      try { localStorage.setItem(KEY, dir.trim()) } catch {}
      const rec = await recordProvenance(dir.trim(), hash)
      setRecord(rec)
      await methods(rec, '')
    } catch (err) { setError(errMsg(err)); setRecord(null) }
    setBusy(false)
  }

  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed', 'error'))
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }))
    a.download = 'provenance.json'; a.click(); URL.revokeObjectURL(a.href)
  }
  const label = (a) => String(a.id || a.type).replace(/^job:/, '')

  return (
    <div className="ed-body">
      <form onSubmit={build} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <input value={dir} onChange={e => setDir(e.target.value)} placeholder="/path/to/relion_project" style={{ ...inputStyle, flex: 1, minWidth: 240 }} />
        <button type="button" className="btn" onClick={() => setPicking(true)}><FolderOpen size={13} /> Browse</button>
        <label style={{ fontSize: 12, color: 'var(--text3)', display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={hash} onChange={e => setHash(e.target.checked)} /> Hash files (slower)
        </label>
        <button className="btn btn-primary" disabled={busy || !dir.trim()}><GitBranch size={13} /> Build record</button>
      </form>
      {picking && <FolderPicker start={dir} onClose={() => setPicking(false)} onPick={p => { setDir(p); setPicking(false) }} />}

      {busy && <div style={{ color: 'var(--text4)', fontSize: 12 }}><span className="spinner" /> Working...</div>}
      {error && <div style={{ color: 'var(--red)', fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {!busy && !record && !error && <div className="ep-empty">Enter a RELION project folder to build its provenance record and a Methods draft.</div>}

      {record && (
        <>
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="card-header">
              <div className="card-header-left">Activities ({record.activities?.length || 0})</div>
              <button className="btn btn-sm" onClick={download}><Download size={12} /> JSON</button>
            </div>
            <div className="card-body" style={{ maxHeight: 260, overflow: 'auto', fontSize: 12 }}>
              {(record.activities || []).map((a, i) => (
                <div key={a.id || i} style={{ display: 'flex', gap: 8, padding: '3px 0', color: 'var(--text2)' }}>
                  <span style={{ color: 'var(--text4)', width: 24 }}>{i + 1}</span>
                  <span>{label(a)}</span>
                  {a.ended && <span style={{ marginLeft: 'auto', color: 'var(--text4)' }}>{String(a.ended).slice(0, 10)}</span>}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-header-left">Methods</div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select value={target} onChange={e => { setTarget(e.target.value); methods(record, e.target.value) }}
                  title="Limit to this job's upstream chain" style={{ ...inputStyle, padding: '3px 6px', fontSize: 12 }}>
                  <option value="">All jobs</option>
                  {(record.activities || []).map((a, i) => <option key={a.id || i} value={a.id}>{label(a)}</option>)}
                </select>
                <button className="btn btn-sm" onClick={copy} disabled={!text}><Copy size={12} /> Copy</button>
              </div>
            </div>
            <div className="card-body" style={{ fontSize: 13, color: 'var(--text2)', whiteSpace: 'pre-wrap', userSelect: 'text' }}>{text}</div>
          </div>
        </>
      )}
    </div>
  )
}
