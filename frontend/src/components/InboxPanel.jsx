import { useState, useEffect, useRef, useCallback } from 'react'
import { Camera, Mic, Square, Send, Trash2, FileInput } from 'lucide-react'
import { getInbox, addInboxText, addInboxFile, inboxFileUrl, deleteInboxItem, assignInboxItem, errMsg } from '../utils/api.js'

const big = { padding: '16px 14px', fontSize: 16, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flex: 1, minWidth: 140 }

export function InboxPanel({ projectId, entries, onAssigned, toast }) {
  const [items, setItems] = useState([])
  const [text, setText] = useState('')
  const [rec, setRec] = useState(null)       // active MediaRecorder
  const [busy, setBusy] = useState(false)
  const photo = useRef(), file = useRef()
  const canRecord = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia  // needs HTTPS/localhost on phones

  const load = useCallback(() => !projectId ? undefined : getInbox(projectId).then(setItems).catch(e => toast(errMsg(e), 'error')), [projectId])
  useEffect(() => { load() }, [load])

  const run = async (fn, ok) => { setBusy(true); try { await fn(); ok && toast(ok); await load() } catch (e) { toast(errMsg(e), 'error') } setBusy(false) }
  const sendFile = (f) => f && run(() => addInboxFile(projectId, f, text).then(() => setText('')), 'Saved to inbox')

  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream), chunks = []
      mr.ondataavailable = e => chunks.push(e.data)
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop()); setRec(null)
        const type = mr.mimeType || 'audio/webm'
        sendFile(new File(chunks.length ? [new Blob(chunks, { type })] : [], `voice-${Date.now()}.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type }))
      }
      mr.start(); setRec(mr)
    } catch (e) { toast('Microphone not available: ' + e.message, 'error') }
  }

  const assign = (it, eid) => eid && run(async () => { await assignInboxItem(it.id, Number(eid)); onAssigned && onAssigned(Number(eid)) }, 'Added to entry')

  return (
    <div className="ed-body" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className="btn btn-primary" style={big} disabled={busy} onClick={() => photo.current.click()}><Camera size={22} /> Photo</button>
        {canRecord
          ? rec ? <button className="btn" style={{ ...big, color: '#dc2626' }} onClick={() => rec.stop()}><Square size={22} /> Stop</button>
                : <button className="btn" style={big} disabled={busy} onClick={startRec}><Mic size={22} /> Record</button>
          : null}
        <button className="btn" style={big} disabled={busy} onClick={() => file.current.click()}><FileInput size={22} /> File</button>
        <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={e => { sendFile(e.target.files[0]); e.target.value = '' }} />
        <input ref={file} type="file" accept="image/*,audio/*" hidden onChange={e => { sendFile(e.target.files[0]); e.target.value = '' }} />
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Quick note (also used as caption for the next photo/recording)" style={{ width: '100%', fontSize: 16, marginBottom: 8, flexShrink: 0 }} />
      <button className="btn btn-primary" style={{ ...big, width: '100%', marginBottom: 20, flex: '0 0 auto', height: 'auto' }} disabled={busy || !text.trim()}
        onClick={() => run(() => addInboxText(projectId, text).then(() => setText('')), 'Saved to inbox')}><Send size={20} /> Save note</button>

      {!items.length && <div style={{ color: 'var(--text4)', fontStyle: 'italic' }}>Inbox is empty.</div>}
      {items.map(it => (
        <div key={it.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, marginBottom: 10 }}>
          {it.kind === 'image' && <img src={inboxFileUrl(it.id)} alt="" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 6, display: 'block', marginBottom: 6 }} />}
          {it.kind === 'audio' && <audio controls src={inboxFileUrl(it.id)} style={{ width: '100%', marginBottom: 6 }} />}
          {it.text && <div style={{ whiteSpace: 'pre-wrap', fontSize: 15, marginBottom: 6 }}>{it.text}</div>}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text4)' }}>{it.created_at.slice(0, 16).replace('T', ' ')}</span>
            <select defaultValue="" onChange={e => assign(it, e.target.value)} style={{ flex: 1, fontSize: 14, padding: 8 }}>
              <option value="">Assign to entry…</option>
              {(entries || []).map(en => <option key={en.id} value={en.id} disabled={!!en.locked_at}>{en.entry_date} {en.title}{en.locked_at ? ' (locked)' : ''}</option>)}
            </select>
            <button className="btn btn-ghost" aria-label="Delete" onClick={() => run(() => deleteInboxItem(it.id))}><Trash2 size={18} /></button>
          </div>
        </div>
      ))}
    </div>
  )
}
