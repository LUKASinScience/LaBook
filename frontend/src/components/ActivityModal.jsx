import { localDate } from '../utils/constants.js'
import { useState, useRef } from 'react'
import { Monitor, Download, ScrollText, Receipt, Package, X, Image, FileText, ChevronDown, Check, Circle } from 'lucide-react'
import { ACTIVITY_CATEGORIES, ACTIVITY_DEFAULTS, FIELD_OPTIONS, CHIMERAX_PLUGINS, getActivityColor, isComputationalType } from '../utils/constants.js'
import { uploadAttachment } from '../utils/api.js'
import { useDialog } from '../utils/useDialog.js'
import { uploadJobFiles } from '../utils/jobUpload.js'

const CODE_KEYS = ['Command']
const NOTE_KEY = 'Notes'
const MANUF_KEY = 'Manufacturer Instructions (PDF)'
const today = () => localDate()

// ── Smart input: text field + dropdown suggestions ────────────────────────────
export function SmartField({ fieldKey, value, onChange }) {
  const options = FIELD_OPTIONS[fieldKey] || []
  const [open, setOpen] = useState(false)
  const [hist, setHist] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lb_hist_' + fieldKey) || '[]') }
    catch { return [] }
  })
  const inputRef = useRef()

  const saveToHistory = (v) => {
    if (!v || !v.trim()) return
    const next = [v, ...hist.filter(x => x !== v)].slice(0, 5)
    setHist(next)
    try { localStorage.setItem('lb_hist_' + fieldKey, JSON.stringify(next)) } catch {}
  }

  const allOptions = [...new Set([...hist, ...options])]
  const filtered = allOptions.filter(o => !value || o.toLowerCase().includes(value.toLowerCase()))
  const showDrop = open && filtered.length > 0

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <input
          ref={inputRef}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => { if (e.key === 'Enter') { saveToHistory(value); setOpen(false) } }}
          style={{ flex: 1, padding: '7px 10px', border: '1px solid var(--border2)', borderRadius: 6, fontSize: 13, fontFamily: 'var(--font)', color: 'var(--text)', background: 'var(--surface)', outline: 'none' }}
        />
        {options.length > 0 && (
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); setOpen(o => !o) }}
            style={{ padding: '0 8px', border: '1px solid var(--border2)', borderRadius: 6, background: open ? 'var(--blue-lt)' : 'var(--surface2)', cursor: 'pointer', fontSize: 11, color: open ? 'var(--blue)' : 'var(--text3)', flexShrink: 0 }}
            title="Show suggestions"
          ><ChevronDown size={13} /></button>
        )}
      </div>
      {showDrop && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 7, boxShadow: '0 4px 16px rgba(0,0,0,.12)',
          maxHeight: 220, overflowY: 'auto', marginTop: 2,
        }}>
          {filtered.map((opt, i) => {
            const isHistory = hist.includes(opt) && !options.includes(opt)
            return (
              <div key={i}
                onMouseDown={e => { e.preventDefault(); onChange(opt); saveToHistory(opt); setOpen(false) }}
                style={{
                  padding: '7px 12px', fontSize: 12, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6,
                  borderBottom: i < filtered.length - 1 ? '1px solid var(--border)' : 'none',
                  background: 'transparent',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                {isHistory && <span style={{ fontSize: 9, color: 'var(--text4)', background: 'var(--surface2)', padding: '1px 4px', borderRadius: 3 }}>recent</span>}
                <span style={{ color: 'var(--text)' }}>{opt}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Multi-select for plugins ──────────────────────────────────────────────────
function MultiSelect({ options, selected, onChange }) {
  const sel = Array.isArray(selected) ? selected : (selected ? selected.split(', ').filter(Boolean) : [])
  const toggle = (opt) => {
    const next = sel.includes(opt) ? sel.filter(x => x !== opt) : [...sel, opt]
    onChange(next.join(', '))
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
      {options.map(opt => (
        <div key={opt}
          onClick={() => toggle(opt)}
          style={{
            padding: '4px 10px', borderRadius: 5, fontSize: 11, cursor: 'pointer',
            border: sel.includes(opt) ? '1.5px solid var(--blue)' : '1px solid var(--border)',
            background: sel.includes(opt) ? 'var(--blue-lt)' : 'var(--surface2)',
            color: sel.includes(opt) ? 'var(--blue)' : 'var(--text2)',
            fontWeight: sel.includes(opt) ? 600 : 400,
            transition: 'all .1s',
          }}>
          {opt}
        </div>
      ))}
    </div>
  )
}

// ── Main modal ────────────────────────────────────────────────────────────────
export function ActivityModal({ initial, entryId, papers = [], protocols = [], entries = [], onSave, onClose }) {
  const [type, setType] = useState(initial?.type || '')
  const [date, setDate] = useState(initial?.date || today())
  const [details, setDetails] = useState(initial?.details || {})
  const [actFiles, setActFiles] = useState(initial?.files || [])
  const [linkedPapers, setLinkedPapers] = useState(initial?.paper_ids || [])
  const [startTime, setStartTime] = useState(initial?.start_time || '')
  const [endTime, setEndTime] = useState(initial?.end_time || '')
  const [planned, setPlanned] = useState(initial?.status === 'planned')
  const [protocolId, setProtocolId] = useState(initial?.protocol_id || '')
  const [inputBundleId, setInputBundleId] = useState(initial?.input_bundle_id || '')
  const [uploading, setUploading] = useState(false)
  // Editing an existing activity: its type is already known, so skip
  // straight to the fields instead of re-showing the whole type grid —
  // "Change type" below still reveals it if that's genuinely needed.
  const [showTypePicker, setShowTypePicker] = useState(!initial?.type)
  const [pickCat, setPickCat] = useState((ACTIVITY_CATEGORIES.find(c => c.activities.includes(initial?.type)) || ACTIVITY_CATEGORIES[0]).id)
  const [bundleId] = useState(() => initial?.files?.find(f => f.bundle_id)?.bundle_id || crypto.randomUUID())

  // Other computational activities in this project, for the "used input from" picker
  const priorJobs = entries.flatMap(e => (e.activities || [])
    .filter(a => isComputationalType(a.type) && a.files?.some(f => f.bundle_id && f.bundle_id !== bundleId))
    .map(a => ({ bundle_id: a.files.find(f => f.bundle_id).bundle_id, name: a.details?.['Job Name'] || e.title })))
  const dlg = useRef()
  useDialog(dlg, onClose)
  const fileRef = useRef()
  const pdfRef = useRef()
  const logRef = useRef()
  const jobScriptRef = useRef()
  const jobLogRef = useRef()
  const jobOutputRef = useRef()

  const selectType = (t) => {
    setShowTypePicker(false)
    if (t === type) return
    setType(t)
    const d = ACTIVITY_DEFAULTS[t] || {}
    const m = {}
    for (const k of Object.keys(d)) m[k] = details[k] ?? d[k]
    setDetails(m)
  }
  const setD = (k, v) => setDetails(d => ({ ...d, [k]: v }))

  const handleFiles = async (files, tag = 'file') => {
    if (!files?.length || !entryId) return
    setUploading(true)
    const uploaded = []
    for (const f of Array.from(files)) {
      try { const att = await uploadAttachment(entryId, f); uploaded.push({ ...att, tag }) }
      catch (e) { console.error(e) }
    }
    setActFiles(prev => [...prev, ...uploaded])
    setUploading(false)
  }

  const handleJobFiles = async (files, tag) => {
    if (!files?.length || !entryId) return
    setUploading(true)
    try {
      const uploaded = await uploadJobFiles(entryId, bundleId, files, tag)
      setActFiles(prev => [...prev, ...uploaded])
      for (const att of uploaded) {
        if (!att.parsed) continue
        setDetails(d => {
          const next = { ...d }
          for (const [k, v] of Object.entries(att.parsed)) {
            if (!next[k]) next[k] = v
          }
          return next
        })
      }
    } catch (e) { console.error(e) }
    setUploading(false)
  }

  const togglePaper = (id) => setLinkedPapers(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])

  const color = type ? getActivityColor(type) : null
  const isPyTom = type === 'PyTom2relay'
  const isChimeraX = type === 'ChimeraX'
  // For custom template types not in ACTIVITY_DEFAULTS, fall back to current details keys
  const defaultFields = type ? (ACTIVITY_DEFAULTS[type] || null) : null
  const allFields = type
    ? defaultFields !== null
      ? Object.entries(defaultFields)
      : Object.keys(details).map(k => [k, ''])
    : []
  const regularFields = allFields.filter(([k]) => !CODE_KEYS.includes(k) && k !== NOTE_KEY && k !== MANUF_KEY && k !== 'Plugins used')
  const hasCommand = allFields.some(([k]) => CODE_KEYS.includes(k))
  const hasManuf = !isPyTom && allFields.some(([k]) => k === MANUF_KEY)
  // Any activity with a Command field is "computational" — scripts/logs get the vault bundle import
  const isComputational = isComputationalType(type)

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-wide" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="activity-modal-title" onClick={e => e.stopPropagation()} style={{ maxHeight: '92vh' }}>
        <div className="modal-header" style={color ? { background: color.bg } : {}}>
          <span className="modal-title" id="activity-modal-title" style={color ? { color: '#fff' } : {}}>
            {initial ? 'Edit activity' : 'Add activity'}
          </span>
          <button className="btn btn-ghost btn-sm" aria-label="Close" style={color ? { color: '#fff' } : {}} onClick={onClose}><X size={14} /></button>
        </div>

        <div className="modal-body">
          {/* ── Type selector ── */}
          {!showTypePicker && type ? (
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ marginBottom: 0 }}>Activity type</label>
              <span style={{ padding: '4px 10px', borderRadius: 5, fontSize: 12, fontWeight: 600,
                background: color?.bg || '#374151', color: '#fff' }}>{type}</span>
              <button className="btn btn-ghost btn-xs" onClick={() => setShowTypePicker(true)}>Change type</button>
            </div>
          ) : (
          <div className="form-group">
            <label>Activity type *</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <select value={pickCat} onChange={e => setPickCat(e.target.value)} aria-label="Category" style={{ flex: '1 1 180px', borderLeft: `4px solid ${(ACTIVITY_CATEGORIES.find(c => c.id === pickCat) || {}).color}` }}>
                {ACTIVITY_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select value={type || ''} onChange={e => e.target.value && selectType(e.target.value)} aria-label="Activity" style={{ flex: '2 1 240px' }}>
                <option value="">Select what you do…</option>
                {(ACTIVITY_CATEGORIES.find(c => c.id === pickCat)?.activities || []).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          )}

          {/* ── Date ── */}
          <div className="form-group">
            <label>Date *</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ maxWidth: 200 }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
              <input type="checkbox" checked={planned} onChange={e => setPlanned(e.target.checked)} />
              Planned: not done yet (shows in the calendar until you mark it done)
            </label>
          </div>

          {/* ── Time range (optional) ── */}
          <div className="form-group" style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
            <div>
              <label htmlFor="act-start">Start time <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
              <input id="act-start" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} style={{ maxWidth: 130 }} />
            </div>
            <div>
              <label htmlFor="act-end">End time</label>
              <input id="act-end" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} style={{ maxWidth: 130 }} />
            </div>
          </div>

          {type && (
            <>
              <div className="divider" />

              {/* ── PyTom2relay ── */}
              {isPyTom ? (
                <div style={{ background: '#ede9fe', border: '1.5px solid #6d28d9', borderRadius: 8, padding: '14px 16px' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#4c1d95', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Download size={15} /> Import PyTom2relay logs
                  </div>
                  <div style={{ fontSize: 12, color: '#5b21b6', marginBottom: 12, lineHeight: 1.6 }}>
                    PyTom2relay is a separate web app for PyTom template matching workflows. Select the PDF or Markdown log files it generated.
                  </div>
                  <input type="file" ref={logRef} multiple accept=".pdf,.md,.txt" onChange={e => handleFiles(e.target.files, 'pytom-log')} />
                  {actFiles.filter(f => f.tag === 'pytom-log').map((f, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#4c1d95', marginBottom: 3 }}>
                      <span style={{ display: 'flex' }}><FileText size={13} /></span>
                      <span style={{ flex: 1 }}>{f.name}</span>
                      <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--red)', display: 'flex' }}
                        aria-label={`Remove ${f.name}`} onClick={() => setActFiles(p => p.filter(x => x !== f))}><X size={13} /></button>
                    </div>
                  ))}
                  <button onClick={() => logRef.current?.click()} disabled={uploading}
                    style={{ padding: '7px 14px', background: '#6d28d9', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {uploading ? <span className="spinner" /> : <FileText size={13} />} Select log files (PDF / MD)
                  </button>
                  <div className="form-group" style={{ marginTop: 12 }}>
                    <label>Notes</label>
                    <textarea value={details[NOTE_KEY] || ''} onChange={e => setD(NOTE_KEY, e.target.value)} rows={2} />
                  </div>
                </div>
              ) : (
                <>
                  {/* ── Regular fields with smart dropdowns ── */}
                  {regularFields.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {regularFields.map(([k]) => (
                        <div className="form-group" key={k} style={{ marginBottom: 0 }}>
                          <label>{k}</label>
                          <SmartField fieldKey={k} value={details[k] || ''} onChange={v => setD(k, v)} />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* ── Computational Record (any type with a Command field) ── */}
                  {isComputational && (
                    <div style={{ background: '#e0f2fe', border: '1.5px solid #0369a1', borderRadius: 8, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#0c4a6e', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Monitor size={15} /> Computational Record
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ color: '#0c4a6e' }}>What did you do?</label>
                        <textarea value={details[NOTE_KEY] || ''} onChange={e => setD(NOTE_KEY, e.target.value)} rows={2}
                          placeholder="e.g. Ran WarpTools reconstruction on tilt series 003-012, exported to Relion for Class3D" />
                      </div>

                      <div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#075985', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Download size={13} /> Script / Log / Output
                        </div>
                        <input type="file" ref={jobScriptRef} onChange={e => handleJobFiles(e.target.files, 'job-script')} style={{ display: 'none' }} />
                        <input type="file" ref={jobLogRef} onChange={e => handleJobFiles(e.target.files, 'job-log')} style={{ display: 'none' }} />
                        <input type="file" ref={jobOutputRef} multiple onChange={e => handleJobFiles(e.target.files, 'job-output')} style={{ display: 'none' }} />
                        {actFiles.filter(f => ['job-script', 'job-log', 'job-output'].includes(f.tag)).map((f, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#0c4a6e', marginBottom: 3 }}>
                            <span style={{ display: 'flex' }}>
                              {f.tag === 'job-script' ? <ScrollText size={13} /> : f.tag === 'job-log' ? <Receipt size={13} /> : <Package size={13} />}
                            </span>
                            <span>{f.name}</span>
                            <span style={{ fontSize: 9, color: '#0369a1', background: '#bae6fd', padding: '1px 4px', borderRadius: 3 }}>
                              {f.tag === 'job-script' ? 'script' : f.tag === 'job-log' ? 'log' : 'output'}
                            </span>
                            {f.bundle_id && (
                              <span style={{ fontSize: 9, color: '#075985', fontFamily: 'var(--mono)' }}>
                                → vault/entries/{entryId}/jobs/{f.bundle_id}/{f.name}
                              </span>
                            )}
                            <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--red)', display: 'flex', marginLeft: 'auto' }}
                              aria-label={`Remove ${f.name}`} onClick={() => setActFiles(p => p.filter(x => x !== f))}><X size={13} /></button>
                          </div>
                        ))}
                        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                          <button onClick={() => jobScriptRef.current?.click()} disabled={uploading}
                            style={{ padding: '6px 12px', background: '#0369a1', color: '#fff', border: 'none', borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <ScrollText size={13} /> Script
                          </button>
                          <button onClick={() => jobLogRef.current?.click()} disabled={uploading}
                            style={{ padding: '6px 12px', background: '#0369a1', color: '#fff', border: 'none', borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Receipt size={13} /> Log
                          </button>
                          <button onClick={() => jobOutputRef.current?.click()} disabled={uploading}
                            style={{ padding: '6px 12px', background: 'none', color: '#0369a1', border: '1px solid #0369a1', borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Package size={13} /> Output files
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Data Location</label>
                          <SmartField fieldKey="Data Location" value={details['Data Location'] || ''} onChange={v => setD('Data Location', v)} />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Scripts Location</label>
                          <SmartField fieldKey="Scripts Location" value={details['Scripts Location'] || ''} onChange={v => setD('Scripts Location', v)} />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Results Location</label>
                          <SmartField fieldKey="Results Location" value={details['Results Location'] || ''} onChange={v => setD('Results Location', v)} />
                        </div>
                      </div>

                      {hasCommand && (
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Command</label>
                          <textarea style={{ fontFamily: 'var(--mono)', fontSize: 12 }}
                            value={details['Command'] || ''} onChange={e => setD('Command', e.target.value)} rows={3} />
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Followed protocol <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
                          <select value={protocolId} onChange={e => setProtocolId(e.target.value)}>
                            <option value="">—</option>
                            {protocols.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                          </select>
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label style={{ color: '#0c4a6e' }}>Used input from <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
                          <select value={inputBundleId} onChange={e => setInputBundleId(e.target.value)}>
                            <option value="">—</option>
                            {priorJobs.map(j => <option key={j.bundle_id} value={j.bundle_id}>{j.name}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── ChimeraX plugin multi-select ── */}
                  {isChimeraX && (
                    <div className="form-group">
                      <label>Plugins used <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0 }}>(select all that apply)</span></label>
                      <MultiSelect
                        options={CHIMERAX_PLUGINS}
                        selected={details['Plugins used'] || ''}
                        onChange={v => setD('Plugins used', v)}
                      />
                    </div>
                  )}

                  {/* ── Notes (computational types show this inside the Computational Record card instead) ── */}
                  {!isComputational && (
                    <div className="form-group">
                      <label>Notes</label>
                      <textarea value={details[NOTE_KEY] || ''} onChange={e => setD(NOTE_KEY, e.target.value)} rows={3} />
                    </div>
                  )}

                  {/* ── Files ── */}
                  <div className="form-group">
                    <label>Images & files</label>
                    <input type="file" ref={fileRef} multiple accept="image/*,.pdf,.xlsx,.csv,.txt,.tif,.tiff"
                      onChange={e => handleFiles(e.target.files, 'file')} />
                    <input type="file" ref={pdfRef} accept=".pdf" onChange={e => handleFiles(e.target.files, 'manuf')} />
                    {actFiles.filter(f => !['pytom-log', 'job-script', 'job-log', 'job-output'].includes(f.tag)).map((f, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 5, fontSize: 11, marginBottom: 3 }}>
                        <span style={{ display: 'flex' }}>{f.tag === 'manuf' ? <FileText size={13} /> : <Image size={13} />}</span>
                        <span style={{ flex: 1 }}>{f.name}</span>
                        {f.tag === 'manuf' && <span style={{ fontSize: 9, color: 'var(--text4)', background: 'var(--surface2)', padding: '1px 4px', borderRadius: 3 }}>manuf.</span>}
                        <button className="btn btn-ghost btn-xs btn-danger" aria-label={`Remove ${f.name}`} onClick={() => setActFiles(p => p.filter(x => x !== f))}><X size={12} /></button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <button className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                        {uploading ? <span className="spinner" /> : <Image size={13} />} Image / File
                      </button>
                      {hasManuf && (
                        <button className="btn btn-sm" onClick={() => pdfRef.current?.click()} disabled={uploading}>
                          <FileText size={13} /> Manufacturer PDF
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* ── Linked papers ── */}
              {papers.length > 0 && (
                <div className="form-group">
                  <label>Linked papers <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {papers.map(p => (
                      <div key={p.id} onClick={() => togglePaper(p.id)} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
                        borderRadius: 6, cursor: 'pointer',
                        border: linkedPapers.includes(p.id) ? '1.5px solid var(--blue)' : '1px solid var(--border)',
                        background: linkedPapers.includes(p.id) ? 'var(--blue-lt)' : 'var(--bg)',
                        fontSize: 12,
                      }}>
                        <span style={{ display: 'flex', color: linkedPapers.includes(p.id) ? 'var(--blue)' : 'var(--text4)' }}>
                          {linkedPapers.includes(p.id) ? <Check size={14} /> : <Circle size={14} />}
                        </span>
                        <div>
                          <div style={{ fontWeight: 500 }}>{p.title}</div>
                          {(p.authors || p.year) && <div style={{ fontSize: 10, color: 'var(--text4)' }}>{p.authors}{p.authors && p.year ? ' · ' : ''}{p.year}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary"
            onClick={() => onSave({ type, date, details, files: actFiles, paper_ids: linkedPapers, protocol_id: protocolId || null, input_bundle_id: inputBundleId || null, start_time: startTime || null, end_time: endTime || null, status: planned ? 'planned' : null })}
            disabled={!type || !date}
            style={color ? { background: color.bg, borderColor: color.bg } : {}}>
            {initial ? 'Update activity' : 'Add activity'}
          </button>
        </div>
      </div>
    </div>
  )
}
