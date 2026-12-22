import { useState } from 'react'
import { GitBranch, Copy, Download, FolderOpen, FileUp } from 'lucide-react'
import { recordProvenance, provenanceMethods, validateRecord, saveRecordEntry, errMsg } from '../utils/api.js'
import { FolderPicker } from './AuthGate.jsx'

const KEY = 'labook.provenance.dir'
const lastDir = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }

const inputStyle = { padding: '7px 10px', border: '1px solid var(--border2)', borderRadius: 'var(--r)', fontSize: 13, fontFamily: 'var(--font)', background: 'var(--surface)', color: 'var(--text)' }

export function ProvenancePanel({ projectId, onSaved, toast }) {
  const [dir, setDir] = useState(lastDir)
  const [picking, setPicking] = useState(false)
  const [hash, setHash] = useState(false)
  const [record, setRecord] = useState(null)
  const [target, setTarget] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [file, setFile] = useState(null)        // the opened record file; only those can be saved
  const [preview, setPreview] = useState(null)  // { pid, entry, duplicate }

  const methods = async (rec, tgt) => {
    try { setText((await provenanceMethods(rec, tgt || undefined)).text) }
    catch (err) { setError(errMsg(err)) }
  }

  const build = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setText(''); setTarget(''); setFile(null); setPreview(null)
    try {
      try { localStorage.setItem(KEY, dir.trim()) } catch {}
      const rec = await recordProvenance(dir.trim(), hash)
      setRecord(rec)
      await methods(rec, '')
    } catch (err) { setError(errMsg(err)); setRecord(null) }
    setBusy(false)
  }

  const openFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true); setError(''); setText(''); setTarget(''); setFile(null); setPreview(null)
    try {
      let rec
      try { rec = JSON.parse(await file.text()) } catch { throw new Error('Not a JSON file') }
      await validateRecord(rec)
      setRecord(rec); setFile(file)
      await methods(rec, '')
    } catch (err) { setError(errMsg(err)); setRecord(null) }
    setBusy(false)
  }

  const save = async (confirm) => {
    setBusy(true); setError('')
    try {
      const res = await saveRecordEntry(projectId, file, confirm)
      if (confirm) { setPreview(null); toast('Saved as entry (not signed)'); onSaved(res) }
      else setPreview({ pid: projectId, ...res })
    } catch (err) { setError(errMsg(err)); setPreview(null) }
    setBusy(false)
  }

  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed', 'error'))
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }))
    a.download = 'provenance.json'; a.click(); URL.revokeObjectURL(a.href)
  }
  const label = (a) => String(a.id || a.type).replace(/^(job|run):/, '')

  return (
    <div className="ed-body">
      <form onSubmit={build} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <input value={dir} onChange={e => setDir(e.target.value)} placeholder="/path/to/relion_project" style={{ ...inputStyle, flex: 1, minWidth: 240 }} />
        <button type="button" className="btn" onClick={() => setPicking(true)}><FolderOpen size={13} /> Browse</button>
        <label style={{ fontSize: 12, color: 'var(--text3)', display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={hash} onChange={e => setHash(e.target.checked)} /> Hash files (slower)
        </label>
        <button className="btn btn-primary" disabled={busy || !dir.trim()}><GitBranch size={13} /> Build record</button>
        <label className="btn" title="Open a record file written by ScriptOS (--record) or exported here. It is only shown; nothing is stored until you save it as an entry.">
          <FileUp size={13} /> Open record file
          <input type="file" accept=".json,application/json" onChange={openFile} style={{ display: 'none' }} />
        </label>
      </form>
      {picking && <FolderPicker start={dir} onClose={() => setPicking(false)} onPick={p => { setDir(p); setPicking(false) }} />}

      {busy && <div style={{ color: 'var(--text4)', fontSize: 12 }}><span className="spinner" /> Working...</div>}
      {error && <div style={{ color: 'var(--red)', fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {!busy && !record && !error && <div className="ep-empty">Enter a RELION project folder to build its provenance record and a Methods draft.</div>}

      {record && (
        <>
          {file && (preview?.pid === projectId && preview ? (
            <div className="card" style={{ marginBottom: 14 }}>
              <div className="card-header"><div className="card-header-left">New entry: {preview.entry.title} ({preview.entry.entry_date})</div></div>
              <div className="card-body" style={{ fontSize: 12, color: 'var(--text2)' }}>
                <div style={{ maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap', fontFamily: 'var(--mono)', marginBottom: 8 }}>
                  {[preview.entry.software, preview.entry.activities[0].details.Command, preview.entry.activities[0].details.Notes].filter(Boolean).join('\n\n')}
                </div>
                {preview.duplicate && <div style={{ color: 'var(--red)', marginBottom: 8 }}>This record file is already saved as "{preview.duplicate.title}" (project {preview.duplicate.project}).</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary btn-sm" disabled={busy || !!preview.duplicate} onClick={() => save(true)}>Confirm and save</button>
                  <button className="btn btn-sm" onClick={() => setPreview(null)}>Cancel</button>
                </div>
              </div>
            </div>
          ) : (
            <button className="btn" style={{ marginBottom: 14 }} disabled={busy || !projectId} onClick={() => save(false)}>Save as entry</button>
          ))}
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

          {record.source && record.source !== 'relion' ? (
            <div className="ep-empty">Methods drafts exist for RELION records only. This record ({String(record.source)}) lists the command, inputs and outputs above.</div>
          ) : <div className="card">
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
          </div>}
        </>
      )}
    </div>
  )
}
