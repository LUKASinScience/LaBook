import { localDate } from '../utils/constants.js'
import { useState, useRef, useEffect } from 'react'
import { ChevronRight, ChevronDown, Check, Trash2, Download, Upload, Calculator, Folder, FileText, X, XCircle, Minus } from 'lucide-react'
import { createProtocol, updateProtocol, deleteProtocol,
         uploadProtocol, exportProtocolAsMarkdown, downloadProtocolTemplate,
         syncProtocolsFolder, getProtocolsFolderPath, saveProtocolMaterials, getInventory, getProtocolMentions } from '../utils/api.js'
import { Mentions } from './Mentions.jsx'
import { CALCULATORS } from './Calculators.jsx'

const ACTIVITY_TYPES = [
  'Cell Culture','FACS','Western Blot','SDS-PAGE','FIB Milling',
  'Cryo-EM Sample Prep','Data Collection','Relion 5','WarpTools',
  'IsoNet','EMAN2 STA','AreTomo','AlphaFold','ChimeraX',
  'COOT/COOT2','Phenix/REFMAC','PyMOL','IMOD','DeePiCt','CoPick','Dynamo','Custom',
  'Protein Purification','Cell Lysis','Buffer Preparation'
]

const EMPTY = {
  title:'', activity_type:'', author:'', date:'',
  version:1, verified_by:'', verified_date:'',
  verification_note:'', tags:'', content:'', file_type:'md', materials:[],
  source_citation:'', source_url:''
}

const EMPTY_MATERIAL = { name:'', vendor:'', cat_number:'', size:'', quantity:'', storage:'', notes:'' }

function renderMarkdownTable(headerLine, bodyBlock) {
  const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
  const headers = cells(headerLine)
  const rows = bodyBlock.split('\n').map(l => l.trim()).filter(Boolean).map(cells)
  const th = headers.map(h => `<th style="text-align:left;padding:4px 8px;font-size:11px;font-weight:600;color:var(--text3);border-bottom:1px solid var(--border);white-space:nowrap">${h}</th>`).join('')
  const tr = rows.map(r => '<tr>' + r.map(c => `<td style="padding:4px 8px;font-size:12px;color:var(--text2);border-bottom:1px solid var(--border)">${c}</td>`).join('') + '</tr>').join('')
  return `<table style="border-collapse:collapse;width:100%;margin:6px 0"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`
}

// Step keywords — a line starting with one of these is rendered as a UI element
// instead of prose. Own minimal format, not the same as any other tool's.
function renderStepLine(keyword, rest) {
  rest = rest.trim()
  if (keyword === 'timer') {
    return `<span class="protocol-timer-chip" data-duration="${rest.replace(/"/g, '')}" style="display:inline-flex;align-items:center;gap:4px;margin:3px 0;padding:2px 8px;border-radius:12px;background:var(--blue-lt);color:var(--blue);font-size:11px;font-weight:600;cursor:pointer;font-family:var(--mono)">⏱ ${rest}</span>`
  }
  if (keyword === 'warning') {
    return `<div style="margin:4px 0;padding:6px 10px;border-radius:6px;background:var(--amber-lt);border-left:3px solid var(--amber);font-size:12px;color:var(--text2)">⚠ ${rest}</div>`
  }
  if (keyword === 'note') {
    return `<div style="margin:4px 0;padding:6px 10px;border-radius:6px;background:var(--surface2);border-left:3px solid var(--border);font-size:12px;color:var(--text3)">${rest}</div>`
  }
  if (keyword === 'extra') {
    return `<span style="display:inline-block;margin:3px 0;padding:1px 7px;border-radius:10px;background:var(--purple-lt,var(--surface2));color:var(--purple,var(--text3));font-size:10px;font-weight:600">+${rest.replace(/^\+/, '')} overage</span>`
  }
  if (keyword === 'per_well') {
    const [label, amount] = rest.split('=').map(s => s.trim())
    const alternatives = (amount || rest).split(';').map(s => s.trim()).filter(Boolean)
    return `<div style="margin:3px 0;padding:4px 8px;border-radius:5px;background:var(--surface2);font-size:11px;color:var(--text2)"><span style="font-weight:600">${amount ? label : 'per well'}</span><span style="font-family:var(--mono);color:var(--text3);margin-left:6px">${alternatives.join(' · ')}</span></div>`
  }
  return null
}

function renderMarkdown(text) {
  if (!text) return ''
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')  // protocol text is untrusted; escape before adding our own tags
    .replace(/^(\|.+\|)\r?\n(\|[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|)\r?\n((?:\|.*\|\r?\n?)*)/gm,
      (match, headerLine, sepLine, bodyBlock) => renderMarkdownTable(headerLine, bodyBlock))
    .replace(/^(timer|warning|note|extra|per_well):\s*(.+)$/gm, (match, keyword, rest) => renderStepLine(keyword, rest) ?? match)
    .replace(/^### (.+)$/gm, '<h3 style="font-size:13px;font-weight:600;margin:10px 0 4px;color:var(--text)">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 style="font-size:14px;font-weight:600;margin:12px 0 5px;color:var(--text);border-bottom:1px solid var(--border);padding-bottom:3px">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 style="font-size:16px;font-weight:700;margin:14px 0 6px;color:var(--text)">$1</h1>')
    .replace(/^- (.+)$/gm, '<div style="display:flex;gap:6px;margin:2px 0;font-size:12px"><span style="color:var(--text4);flex-shrink:0">•</span><span>$1</span></div>')
    .replace(/^(\d+)\. (.+)$/gm, '<div style="display:flex;gap:6px;margin:2px 0;font-size:12px"><span style="color:var(--text4);flex-shrink:0;min-width:16px">$1.</span><span>$2</span></div>')
    .replace(/`([^`]+)`/g, '<code style="background:var(--surface2);padding:1px 4px;border-radius:3px;font-family:var(--mono);font-size:11px">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/^(?!<[h|d|c|t|s])(.+)$/gm, '<p style="margin:3px 0;font-size:12px;line-height:1.6;color:var(--text2)">$1</p>')
    .replace(/^---$/gm, '<hr style="border:none;border-top:1px solid var(--border);margin:8px 0"/>')
}

// "30s" / "5m" / "2h30m" / "10-15m" (range — uses the lower bound) → seconds
function parseTimerDuration(s) {
  const range = s.match(/^(\d+)-(\d+)([smh])$/)
  if (range) s = range[1] + range[3]
  let total = 0, m
  const re = /(\d+)([hms])/g
  while ((m = re.exec(s))) {
    const n = Number(m[1])
    total += m[2] === 'h' ? n * 3600 : m[2] === 'm' ? n * 60 : n
  }
  return total || null
}

function ProtocolCard({ p, username, entries, onSelectEntry, onEdit, onDelete, onExport, toast }) {
  const [collapsed, setCollapsed] = useState(true)
  const isMd = p.file_type === 'md'
  const hdrBg = isMd ? '#1e3a5f' : '#2e1a47'
  const badgeBg = isMd ? '#1d4ed8' : '#7c3aed'

  const pdfSrc = isMd ? null : `/api/users/${username || p.user_id}/protocols/${p.id}/pdf`

  return (
    <div style={{ marginBottom:8, borderRadius:8, overflow:'hidden', border:'1px solid var(--border)' }}>
      <div style={{ background:hdrBg, padding:'8px 10px', display:'flex', alignItems:'center', gap:8 }}>
        <span onClick={() => setCollapsed(x => !x)}
          style={{ fontSize:10, cursor:'pointer', color:'rgba(255,255,255,.5)', userSelect:'none', flexShrink:0 }}>
          {collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
        </span>
        <span style={{ fontSize:9, padding:'2px 6px', borderRadius:3,
          background:badgeBg, color:'#fff', fontWeight:600, flexShrink:0 }}>
          {isMd ? 'MD' : 'PDF'}
        </span>
        <span onClick={() => setCollapsed(x => !x)}
          style={{ fontSize:12, fontWeight:600, color:'#f1f5f9', flex:1,
            overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', cursor:'pointer' }}>
          {p.title}
        </span>
        {p.version > 1 && <span style={{ fontSize:10, color:'rgba(255,255,255,.35)', flexShrink:0 }}>v{p.version}</span>}
        {p.verified_by && <span style={{ fontSize:10, color:'#6ee7b7', flexShrink:0, display:'flex' }}><Check size={10} /></span>}
        {p.used_in_count > 0 && (
          <span style={{ fontSize:9, color:'rgba(255,255,255,.3)', flexShrink:0 }}>used {p.used_in_count}×</span>
        )}
        <div style={{ display:'flex', gap:4, flexShrink:0 }}>
          {isMd && (
            <button onClick={e => { e.stopPropagation(); onExport(p) }}
              style={{ padding:'2px 7px', background:'none',
                border:'1px solid rgba(255,255,255,.2)', borderRadius:4,
                color:'rgba(255,255,255,.5)', fontSize:10, cursor:'pointer' }}>
              <Download size={11} /> .md
            </button>
          )}
          <button onClick={e => { e.stopPropagation(); onEdit(p) }}
            style={{ padding:'2px 7px', background:'none',
              border:'1px solid rgba(255,255,255,.55)', borderRadius:4,
              color:'rgba(255,255,255,.9)', fontSize:10, cursor:'pointer' }}>
            Edit
          </button>
          <button onClick={e => { e.stopPropagation(); onDelete(p) }}
            style={{ padding:'2px 7px', background:'none',
              border:'1px solid rgba(239,68,68,.4)', borderRadius:4,
              color:'rgba(239,68,68,.7)', fontSize:10, cursor:'pointer', fontWeight:600 }}>
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      {!collapsed && (
        <div style={{ background:'var(--surface2)' }}>
          {/* Meta row */}
          <div style={{ padding:'7px 12px', display:'flex', gap:14, flexWrap:'wrap',
            fontSize:11, color:'var(--text3)', borderBottom:'1px solid var(--border)' }}>
            {p.activity_type && <span>{p.activity_type}</span>}
            {p.author && <span>by {p.author}</span>}
            {p.date && <span>{p.date}</span>}
            {p.last_used_date && <span style={{ color:'var(--text4)' }}>last used {p.last_used_date}</span>}
            {p.tags && <span style={{ color:'var(--text4)' }}>{p.tags}</span>}
            {p.verified_by && (
              <span style={{ color:'#16a34a' }}>
                <Check size={11} style={{verticalAlign:'-1px'}} /> {p.verified_by}{p.verified_date && ` · ${p.verified_date}`}
                {p.verification_note && <span style={{ color:'var(--text4)' }}> — {p.verification_note}</span>}
              </span>
            )}
          </div>
          {p.source_citation && (
            <div style={{ padding:'6px 12px', fontSize:11, color:'var(--text3)', fontStyle:'italic',
              borderBottom:'1px solid var(--border)' }}>
              {p.source_url
                ? <a href={p.source_url} target="_blank" rel="noreferrer">{p.source_citation}</a>
                : p.source_citation}
            </div>
          )}
          {/* Backlinks — experiments using this protocol */}
          {p.used_in?.length > 0 && (
            <div style={{ padding:'7px 12px', borderBottom:'1px solid var(--border)' }}>
              <div style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                letterSpacing:'.3px', marginBottom:4 }}>Used in ({p.used_in.length})</div>
              <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                {p.used_in.map(u => (
                  <span key={u.entry_id} style={{ fontSize:11, padding:'2px 7px', borderRadius:4,
                    background:'var(--surface)', border:'1px solid var(--border)', color:'var(--text2)' }}>
                    {u.title}{u.date && <span style={{ color:'var(--text4)' }}> · {u.date}</span>}
                  </span>
                ))}
              </div>
            </div>
          )}
          <Mentions id={p.id} load={getProtocolMentions} entries={entries} onSelectEntry={onSelectEntry} />
          {/* Content */}
          {isMd && p.content && (
            <div style={{ padding:'12px 14px', maxHeight:400, overflowY:'auto' }}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(p.content) }}
              onClick={e => {
                const chip = e.target.closest('.protocol-timer-chip')
                if (!chip || chip.dataset.running) return
                const seconds = parseTimerDuration(chip.dataset.duration)
                if (!seconds) return
                chip.dataset.running = '1'
                const label = chip.textContent.replace('⏱ ', '')
                let remaining = seconds
                const original = chip.innerHTML
                const tick = () => {
                  const mm = String(Math.floor(remaining / 60)).padStart(2, '0')
                  const ss = String(remaining % 60).padStart(2, '0')
                  chip.textContent = `⏱ ${mm}:${ss}`
                }
                tick()
                const iv = setInterval(() => {
                  remaining -= 1
                  if (remaining <= 0) {
                    clearInterval(iv)
                    chip.innerHTML = original
                    delete chip.dataset.running
                    toast?.(`Timer done — ${label}`)
                  } else tick()
                }, 1000)
              }} />
          )}
          {!isMd && p.content && (
            <div style={{ padding:'10px 12px' }}>
              <iframe
                src={pdfSrc}
                style={{ width:'100%', height:500, border:'none', borderRadius:6 }}
                title={p.title}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Field({ label, children, span }) {
  return (
    <div data-lb-field style={{ gridColumn: span === 2 ? '1 / -1' : 'auto' }}>
      <div className="lb-label" style={{ fontSize:11, fontWeight:600, color:'var(--text3)',
        textTransform:'uppercase', letterSpacing:'.5px', marginBottom:5 }}>
        {label}
      </div>
      {children}
    </div>
  )
}

export function ProtocolsPanel({ user, protocols, entries, onSelectEntry, onProtocolsChange, toast }) {
  const [editing, setEditing] = useState(false)
  const [isNew, setIsNew] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [folderPath, setFolderPath] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [calcActive, setCalcActive] = useState('protein')
  const fileInput = useRef()
  const ActiveCalc = CALCULATORS.find(c => c.id === calcActive)?.Component
  const [inventory, setInventory] = useState([])

  useEffect(() => { getInventory().then(setInventory).catch(() => {}) }, [])

  const loadFolderPath = async () => {
    try {
      const r = await getProtocolsFolderPath(user.name)
      setFolderPath(r.path)
    } catch {}
  }

  const syncFolder = async () => {
    setSyncing(true)
    try {
      const r = await syncProtocolsFolder(user.name)
      if (r.imported.length > 0) {
        toast(`Imported ${r.imported.length} protocol(s) from folder`)
        onProtocolsChange()
      } else {
        toast('No new protocols found in folder')
      }
    } catch(e) { toast(e.message, 'error') }
    finally { setSyncing(false) }
  }

  const openNew = () => { setForm({ ...EMPTY, author: user?.name || '' }); setIsNew(true); setEditing(true) }
  const openEdit = p => { setForm({ ...p, materials: p.materials || [] }); setIsNew(false); setEditing(true) }

  const save = async () => {
    if (!form.title.trim()) return
    setSaving(true)
    try {
      const saved = isNew ? await createProtocol(user.name, form) : await updateProtocol(form.id, form)
      await saveProtocolMaterials(user.name, saved.id, form.materials || [])
      toast(isNew ? 'Protocol created' : 'Protocol updated')
      onProtocolsChange()
      setEditing(false)
    } catch (e) { toast(e.message, 'error') }
    finally { setSaving(false) }
  }

  const addMaterial = () => setForm(p => ({ ...p, materials: [...(p.materials||[]), { ...EMPTY_MATERIAL }] }))
  const updateMaterial = (idx, key, value) => setForm(p => ({
    ...p, materials: p.materials.map((m, i) => {
      if (i !== idx) return m
      const updated = { ...m, [key]: value }
      // Picking an exact inventory item name autofills vendor/cat# — only
      // when those fields are still empty, so it never clobbers a manual edit.
      if (key === 'name' && !m.vendor && !m.cat_number) {
        const match = inventory.find(inv => inv.name.toLowerCase() === value.toLowerCase())
        if (match) { updated.vendor = match.vendor; updated.cat_number = match.cat_number }
      }
      return updated
    })
  }))
  const removeMaterial = idx => setForm(p => ({ ...p, materials: p.materials.filter((_, i) => i !== idx) }))

  const remove = async p => {
    if (!confirm(`Delete "${p.title}"?`)) return
    try { await deleteProtocol(p.id); toast('Deleted'); onProtocolsChange() }
    catch (e) { toast(e.message, 'error') }
  }

  const handleUpload = async e => {
    const file = e.target.files?.[0]
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!['md','pdf'].includes(ext)) { toast('Only .md and .pdf files', 'error'); return }
    try { await uploadProtocol(user.name, file); toast(`Imported: ${file.name}`); onProtocolsChange() }
    catch (err) { toast(err.message, 'error') }
    e.target.value = ''
  }

  const f = k => e => setForm(p => ({ ...p, [k]: e.target.value }))

  if (editing) return (
    <div style={{ flex:1, overflowY:'auto', padding:20 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:18 }}>
        <div style={{ fontSize:14, fontWeight:600, color:'var(--text)' }}>
          {isNew ? 'New protocol' : 'Edit protocol'}
        </div>
        <div style={{ display:'flex', gap:8 }}>
          {!isNew && form.file_type === 'md' && (
            <button onClick={() => exportProtocolAsMarkdown(form)}
              style={{ fontSize:11, padding:'5px 10px', borderRadius:6,
                border:'1px solid var(--blue)', background:'none', cursor:'pointer', color:'var(--blue)' }}>
              <Download size={12} /> Export .md
            </button>
          )}
          <button onClick={() => setEditing(false)}
            style={{ fontSize:11, padding:'5px 10px', borderRadius:6,
              border:'1px solid var(--border)', background:'none', cursor:'pointer', color:'var(--text3)' }}>
            Cancel
          </button>
          <button onClick={save} disabled={saving || !form.title.trim()}
            style={{ fontSize:11, padding:'5px 14px', borderRadius:6,
              background:'var(--blue)', border:'none', cursor:'pointer', color:'#fff', fontWeight:500 }}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <Field label="Title" span={2}>
          <input value={form.title} onChange={f('title')} style={{ width:'100%' }}
            placeholder="e.g. HisTrap Protein Purification" />
        </Field>
        <Field label="Activity type">
          <select value={form.activity_type} onChange={f('activity_type')} style={{ width:'100%' }}>
            <option value="">— select —</option>
            {[...ACTIVITY_TYPES, ...(form.activity_type && !ACTIVITY_TYPES.includes(form.activity_type) ? [form.activity_type] : [])].map(t => <option key={t}>{t}</option>)}  {/* a saved type the list does not know stays selectable */}
          </select>
        </Field>
        <Field label="File type">
          <select value={form.file_type} onChange={f('file_type')} style={{ width:'100%' }}>
            <option value="md">Interactive (.md)</option>
            <option value="pdf">Reference (.pdf)</option>
          </select>
        </Field>
        <Field label="Author">
          <input value={form.author} onChange={f('author')} style={{ width:'100%' }}
            placeholder="e.g. Lukas" />
        </Field>
        <Field label="Date">
          <input type="date" value={form.date} onChange={f('date')} style={{ width:'100%' }} />
        </Field>
        <Field label="Version">
          <input type="number" min="1" value={form.version} style={{ width:'100%' }}
            onChange={e => setForm(p => ({ ...p, version: parseInt(e.target.value)||1 }))} />
        </Field>
        <Field label="Tags">
          <input value={form.tags} onChange={f('tags')} style={{ width:'100%' }}
            placeholder="purification, his-tag, nickel" />
        </Field>
        <Field label="Verified by">
          <input value={form.verified_by} onChange={f('verified_by')} style={{ width:'100%' }}
            placeholder="e.g. Lukas" />
        </Field>
        <Field label="Verified date">
          <input type="date" value={form.verified_date} onChange={f('verified_date')} style={{ width:'100%' }} />
        </Field>
        <Field label="Verification note" span={2}>
          <input value={form.verification_note} onChange={f('verification_note')} style={{ width:'100%' }}
            placeholder="e.g. Tested 3× with HEK293F lysate, consistent yield >2 mg/ml" />
        </Field>
        <Field label="Source citation" span={2}>
          <input value={form.source_citation} onChange={f('source_citation')} style={{ width:'100%' }}
            placeholder="e.g. Adapted from a published method (first author, year, journal) — or: Cytiva HisTrap manual, 2022" />
        </Field>
        <Field label="Source URL">
          <input value={form.source_url} onChange={f('source_url')} style={{ width:'100%' }}
            placeholder="DOI or link (optional)" />
        </Field>
        <Field label="Materials" span={2}>
          <datalist id="protocol-inventory-names">
            {inventory.map(item => <option key={item.id} value={item.name} />)}
          </datalist>
          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
            {(form.materials||[]).map((m, i) => (
              <div key={i} style={{ border:'1px solid var(--border)', borderRadius:8, padding:10,
                display:'flex', flexDirection:'column', gap:8 }}>
                <input value={m.name} onChange={e => updateMaterial(i, 'name', e.target.value)}
                  aria-label="Material name" placeholder="Material name — start typing to pick from Inventory" style={{ width:'100%' }}
                  list="protocol-inventory-names" />
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Vendor</span>
                    <input value={m.vendor} onChange={e => updateMaterial(i, 'vendor', e.target.value)} style={{ width:'100%' }} />
                  </div>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Cat #</span>
                    <input className="input-mono" value={m.cat_number} onChange={e => updateMaterial(i, 'cat_number', e.target.value)} style={{ width:'100%' }} />
                  </div>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Size</span>
                    <input value={m.size} onChange={e => updateMaterial(i, 'size', e.target.value)} style={{ width:'100%' }} />
                  </div>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Qty</span>
                    <input value={m.quantity} onChange={e => updateMaterial(i, 'quantity', e.target.value)} style={{ width:'100%' }} />
                  </div>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Storage</span>
                    <input value={m.storage} onChange={e => updateMaterial(i, 'storage', e.target.value)} style={{ width:'100%' }} />
                  </div>
                  <div data-lb-field>
                    <span className="lb-label" style={{ fontSize:10, fontWeight:600, color:'var(--text4)', textTransform:'uppercase',
                      letterSpacing:'.3px', display:'block', marginBottom:3 }}>Notes</span>
                    <input value={m.notes} onChange={e => updateMaterial(i, 'notes', e.target.value)} style={{ width:'100%' }} />
                  </div>
                </div>
                <button onClick={() => removeMaterial(i)}
                  style={{ alignSelf:'flex-end', fontSize:11, padding:'3px 9px', borderRadius:5,
                    border:'1px solid var(--border)', background:'none', cursor:'pointer', color:'var(--red)' }}>
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            ))}
            <button onClick={addMaterial}
              style={{ alignSelf:'flex-start', fontSize:11, padding:'4px 10px', borderRadius:6,
                border:'1px dashed var(--border)', background:'none', cursor:'pointer', color:'var(--text3)' }}>
              + Add material
            </button>
          </div>
        </Field>
        <Field label="Protocol content (Markdown)" span={2}>
          <div style={{ display:'flex', justifyContent:'flex-end', alignItems:'center', gap:6, marginBottom:6 }}>
            <button onClick={() => setCalcOpen(o => !o)}
              style={{ fontSize:11, padding:'3px 9px', borderRadius:5,
                border:'1px solid var(--border)', background: calcOpen ? 'var(--surface2)' : 'none',
                cursor:'pointer', color:'var(--text3)', display:'flex', alignItems:'center', gap:5 }}>
              <Calculator size={13} /> Calculators {calcOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
            {calcOpen && (
              <select value={calcActive} onChange={e => setCalcActive(e.target.value)}
                style={{ fontSize:11, padding:'3px 6px', borderRadius:5, border:'1px solid var(--border)' }}>
                {CALCULATORS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            )}
          </div>
          <div style={{ fontSize:11, color:'var(--text4)', marginBottom:4 }}>
            Step lines: <code>timer: 5m</code> · <code>warning: text</code> · <code>note: text</code> ·{' '}
            <code>extra: 10%</code> · <code>per_well: Label = 12-well 50 µL; 24-well 25 µL</code>
          </div>
          <div style={{ display:'flex', gap:12, alignItems:'flex-start' }}>
            <textarea value={form.content} onChange={f('content')} rows={16}
              placeholder={'## Steps\n1. ...\ntimer: 5m\n2. ...\n\n## Notes\n- ...'}
              style={{ flex:1, minWidth:0, fontFamily:'var(--mono)', fontSize:12, resize:'vertical' }} />
            {calcOpen && ActiveCalc && (
              <div style={{ width:340, flexShrink:0, background:'#ffffff', border:'1px solid #e2e8f0',
                borderRadius:8, padding:12, maxHeight:420, overflowY:'auto' }}>
                <ActiveCalc />
              </div>
            )}
          </div>
        </Field>
      </div>
    </div>
  )

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {/* Header */}
      <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border)',
        display:'flex', alignItems:'center', justifyContent:'space-between', background:'var(--surface)', flexShrink:0 }}>
        <span style={{ fontSize:13, fontWeight:600, color:'var(--text)' }}>
          Protocols
          <span style={{ fontWeight:400, color:'var(--text4)', fontSize:11, marginLeft:5 }}>({protocols.length})</span>
        </span>
        <div style={{ display:'flex', gap:6 }}>
          <button onClick={() => fileInput.current?.click()}
            style={{ fontSize:11, padding:'4px 10px', borderRadius:6,
              border:'1px solid var(--border)', background:'none', cursor:'pointer', color:'var(--text3)' }}>
            <Upload size={12} /> Upload
          </button>
          <button onClick={openNew}
            style={{ fontSize:11, padding:'4px 12px', borderRadius:6,
              background:'var(--blue)', border:'none', cursor:'pointer', color:'#fff', fontWeight:500 }}>
            + New
          </button>
        </div>
        <input ref={fileInput} type="file" accept=".md,.pdf" style={{ display:'none' }} onChange={handleUpload} />
      </div>

      {/* Type legend */}
      <div style={{ padding:'6px 14px', borderBottom:'1px solid var(--border)',
        background:'var(--surface2)', display:'flex', gap:12, flexShrink:0 }}>
        <span style={{ fontSize:10, color:'var(--text4)' }}>
          <span style={{ background:'#1d4ed8', color:'#fff', padding:'1px 5px',
            borderRadius:3, fontSize:9, fontWeight:600, marginRight:4 }}>MD</span>
          Interactive — steps, checklist, pre-fill fields
        </span>
        <span style={{ fontSize:10, color:'var(--text4)' }}>
          <span style={{ background:'#7c3aed', color:'#fff', padding:'1px 5px',
            borderRadius:3, fontSize:9, fontWeight:600, marginRight:4 }}>PDF</span>
          Reference — view &amp; download only
        </span>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:12 }}>
        {/* Template download banner */}
        <div style={{ padding:'10px 14px', background:'#eff6ff',
          border:'1px solid #bfdbfe', borderRadius:8, marginBottom:12,
          display:'flex', alignItems:'center', gap:12 }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:12, fontWeight:600, color:'#1e40af', marginBottom:2 }}>
              New to protocols?
            </div>
            <div style={{ fontSize:11, color:'#3b82f6', lineHeight:1.5 }}>
              Download the template — it shows the exact format for interactive .md protocols
              with all required fields (title, type, author, date, verified_by, etc.)
            </div>
          </div>
          <button onClick={() => downloadProtocolTemplate(user?.name)}
            style={{ padding:'6px 12px', background:'#1d4ed8', border:'none',
              borderRadius:6, color:'#fff', fontSize:11, fontWeight:500,
              cursor:'pointer', whiteSpace:'nowrap' }}>
            <Download size={12} /> Template
          </button>
        </div>

        {/* Protocols folder info */}
        <div style={{ padding:'8px 14px', background:'var(--surface2)',
          border:'1px solid var(--border)', borderRadius:8, marginBottom:12,
          fontSize:11, color:'var(--text3)', display:'flex', alignItems:'center', gap:8 }}>
          <span style={{display:'flex'}}><Folder size={14} /></span>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:500, color:'var(--text2)', marginBottom:2 }}>Protocols folder</div>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--text4)',
              cursor:'pointer' }} onClick={loadFolderPath}>
              {folderPath || <span style={{ color:'var(--blue)', cursor:'pointer' }}
                onClick={loadFolderPath}>Click to show path</span>}
            </div>
          </div>
          <div style={{ fontSize:10, color:'var(--text4)', lineHeight:1.4, maxWidth:160 }}>
            Drop .md or .pdf files here, then sync the folder
          </div>
        </div>

        {protocols.length === 0 ? (
          <div style={{ padding:'24px 0', textAlign:'center', color:'var(--text4)' }}>
            <div style={{ display:'flex', justifyContent:'center', marginBottom:8, opacity:.5 }}><FileText size={28} /></div>
            <div style={{ fontSize:13, marginBottom:4 }}>No protocols yet</div>
            <div style={{ fontSize:11, marginBottom:14 }}>
              Upload a .md (interactive) or .pdf (reference) file,<br/>or create one manually.
            </div>
            <div style={{ display:'flex', gap:8, justifyContent:'center' }}>
              <button onClick={() => fileInput.current?.click()}
                style={{ fontSize:12, padding:'7px 14px', borderRadius:7,
                  border:'1px solid var(--border)', background:'none',
                  cursor:'pointer', color:'var(--text3)' }}>
                <Upload size={13} /> Upload .md or .pdf
              </button>
              <button onClick={openNew}
                style={{ fontSize:12, padding:'7px 14px', borderRadius:7,
                  background:'var(--blue)', border:'none', cursor:'pointer', color:'#fff' }}>
                + New protocol
              </button>
            </div>
          </div>
        ) : protocols.map(p => (
          <ProtocolCard key={p.id} p={p} username={user?.name} entries={entries} onSelectEntry={onSelectEntry}
            onEdit={openEdit} onDelete={remove}
            onExport={exportProtocolAsMarkdown} toast={toast} />
        ))}
      </div>
    </div>
  )
}

// ── Protocol picker for use inside experiments ────────────────────────────────
export function ProtocolPicker({ protocols, papers, linkedIds, deviations, initialDetails, onChange, onClose }) {
  const [search, setSearch] = useState('')
  const [localIds, setLocalIds] = useState(linkedIds || [])
  // Per-protocol usage details: { [id]: { deviation, steps_from, steps_to, date_used, reproducible, paper_id, notes, linked_version } }
  const [details, setDetails] = useState(() => {
    const d = {}
    for (const id of (linkedIds || [])) {
      const existing = (initialDetails||{})[id]
      d[id] = existing || {
        deviation: (deviations||{})[id] || '',
        steps_from: '', steps_to: '', date_used: '',
        reproducible: null, paper_id: '', notes: '',
        linked_version: protocols.find(p => p.id === id)?.version ?? 1,
      }
    }
    return d
  })

  const filtered = protocols.filter(p =>
    !search || p.title.toLowerCase().includes(search.toLowerCase()) ||
    (p.activity_type||'').toLowerCase().includes(search.toLowerCase())
  )

  const toggle = id => {
    setLocalIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id)
      const p = protocols.find(x => x.id === id)
      setDetails(d => ({ ...d, [id]: d[id] || {
        deviation:'', steps_from:'', steps_to:'',
        date_used: localDate(),
        reproducible: null, paper_id:'', notes:'',
        linked_version: p?.version ?? 1,
      }}))
      return [...prev, id]
    })
  }

  const setDetail = (id, key, val) =>
    setDetails(d => ({ ...d, [id]: { ...d[id], [key]: val } }))

  const save = () => {
    const devs = {}
    for (const id of localIds) devs[id] = details[id]?.deviation || ''
    onChange(localIds, devs, details)
    onClose()
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:200 }}
      onClick={onClose}>
      <div style={{ background:'var(--surface)', borderRadius:12, width:520,
        maxHeight:'80vh', display:'flex', flexDirection:'column',
        border:'1px solid var(--border)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)',
          display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ fontSize:14, fontWeight:600, color:'var(--text)' }}>Follow a protocol</div>
          <button onClick={onClose} aria-label="Close" style={{ background:'none', border:'none',
            fontSize:18, cursor:'pointer', color:'var(--text3)', display:'flex' }}><X size={16} /></button>
        </div>
        <div style={{ padding:'8px 12px', borderBottom:'1px solid var(--border)' }}>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search protocols..."
            style={{ width:'100%', padding:'7px 10px', fontSize:12,
              border:'1px solid var(--border)', borderRadius:6 }} />
        </div>
        <div style={{ flex:1, overflowY:'auto' }}>
          {filtered.length === 0 ? (
            <div style={{ padding:20, textAlign:'center', fontSize:12, color:'var(--text4)' }}>
              No protocols found
            </div>
          ) : filtered.map(p => {
            const checked = localIds.includes(p.id)
            const isMd = p.file_type === 'md'
            const det = details[p.id] || {}
            return (
              <div key={p.id} style={{ borderBottom:'1px solid var(--border)' }}>
                <div onClick={() => toggle(p.id)}
                  style={{ padding:'10px 14px', cursor:'pointer', display:'flex',
                    alignItems:'center', gap:10,
                    background: checked ? (isMd ? 'rgba(29,78,216,.06)' : 'rgba(124,58,237,.06)') : 'transparent' }}>
                  <input type="checkbox" checked={checked} onChange={() => toggle(p.id)}
                    style={{ accentColor: isMd ? '#1d4ed8' : '#7c3aed', cursor:'pointer' }}
                    onClick={e => e.stopPropagation()} />
                  <span style={{ fontSize:9, padding:'2px 5px', borderRadius:3,
                    background: isMd ? '#1d4ed8' : '#7c3aed', color:'#fff', fontWeight:600 }}>
                    {isMd ? 'MD' : 'PDF'}
                  </span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, color:'var(--text)', fontWeight: checked ? 500 : 400 }}>
                      {p.title}
                    </div>
                    <div style={{ fontSize:10, color:'var(--text4)', marginTop:1 }}>
                      {p.activity_type && `${p.activity_type} · `}v{p.version}
                      {p.verified_by && (<> · <Check size={10} style={{verticalAlign:'-1px'}} /> verified</>)}
                      {p.used_in_count > 0 && ` · used ${p.used_in_count}×`}
                    </div>
                  </div>
                </div>
                {checked && (
                  <div style={{ padding:'10px 14px 12px', background:'var(--surface2)',
                    display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}
                    onClick={e => e.stopPropagation()}>

                    {/* Date used */}
                    <div>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:4, fontWeight:500 }}>
                        Date used
                      </div>
                      <input type="date" value={det.date_used || ''}
                        onChange={e => setDetail(p.id, 'date_used', e.target.value)}
                        style={{ width:'100%', fontSize:12, padding:'5px 8px' }} />
                    </div>

                    {/* Steps */}
                    <div>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:4, fontWeight:500 }}>
                        Steps followed (from – to)
                      </div>
                      <div style={{ display:'flex', gap:5, alignItems:'center' }}>
                        <input type="number" min="1" value={det.steps_from || ''}
                          onChange={e => setDetail(p.id, 'steps_from', e.target.value)}
                          placeholder="1"
                          style={{ width:'60px', fontSize:12, padding:'5px 8px' }} />
                        <span style={{ color:'var(--text4)', fontSize:12 }}>–</span>
                        <input type="number" min="1" value={det.steps_to || ''}
                          onChange={e => setDetail(p.id, 'steps_to', e.target.value)}
                          placeholder="end"
                          style={{ width:'60px', fontSize:12, padding:'5px 8px' }} />
                      </div>
                    </div>

                    {/* Reproducible */}
                    <div>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:6, fontWeight:500 }}>
                        Reproducible?
                      </div>
                      <div style={{ display:'flex', gap:6 }}>
                        {[['yes',Check,'Yes','#16a34a'], ['no',XCircle,'No','#dc2626'], ['partial',Minus,'Partial','#d97706']].map(([val, Icon, label, col]) => (
                          <button key={val} onClick={() => setDetail(p.id, 'reproducible', det.reproducible === val ? null : val)}
                            style={{ padding:'4px 10px', fontSize:11, borderRadius:5, cursor:'pointer',
                              display:'inline-flex', alignItems:'center', gap:4,
                              background: det.reproducible === val ? col : 'none',
                              border: `1px solid ${det.reproducible === val ? col : 'var(--border)'}`,
                              color: det.reproducible === val ? '#fff' : 'var(--text3)', fontWeight: det.reproducible === val ? 600 : 400 }}>
                            <Icon size={12} /> {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Link to paper */}
                    <div>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:4, fontWeight:500 }}>
                        Link to reference paper
                      </div>
                      <select value={det.paper_id || ''} onChange={e => setDetail(p.id, 'paper_id', e.target.value)}
                        style={{ width:'100%', fontSize:12, padding:'5px 8px' }}>
                        <option value="">— none —</option>
                        {(papers||[]).map(paper => (
                          <option key={paper.id} value={paper.id}>{paper.title?.slice(0,40)}</option>
                        ))}
                      </select>
                    </div>

                    {/* Deviation */}
                    <div style={{ gridColumn:'1 / -1' }}>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:4, fontWeight:500 }}>
                        Deviations from protocol
                      </div>
                      <input value={det.deviation || ''}
                        onChange={e => setDetail(p.id, 'deviation', e.target.value)}
                        placeholder="e.g. Elution at 300 mM instead of 250 mM imidazole"
                        style={{ width:'100%', fontSize:12, padding:'6px 8px',
                          border:'1px solid var(--border)', borderRadius:5 }} />
                    </div>

                    {/* Notes */}
                    <div style={{ gridColumn:'1 / -1' }}>
                      <div style={{ fontSize:10, color:'var(--text4)', marginBottom:4, fontWeight:500 }}>
                        Notes
                      </div>
                      <textarea value={det.notes || ''}
                        onChange={e => setDetail(p.id, 'notes', e.target.value)}
                        placeholder="Any additional observations..."
                        rows={2}
                        style={{ width:'100%', fontSize:12, padding:'6px 8px',
                          border:'1px solid var(--border)', borderRadius:5, resize:'vertical' }} />
                    </div>

                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div style={{ padding:'10px 14px', borderTop:'1px solid var(--border)',
          display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:11, color:'var(--text4)' }}>
            {localIds.length} protocol{localIds.length !== 1 ? 's' : ''} selected
          </span>
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={onClose}
              style={{ padding:'7px 14px', fontSize:12, borderRadius:7,
                border:'1px solid var(--border)', background:'none',
                cursor:'pointer', color:'var(--text3)' }}>
              Cancel
            </button>
            <button onClick={save}
              style={{ padding:'7px 16px', fontSize:12, borderRadius:7,
                background:'var(--blue)', border:'none', cursor:'pointer',
                color:'#fff', fontWeight:500 }}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}