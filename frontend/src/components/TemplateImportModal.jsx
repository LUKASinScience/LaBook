import { localDate } from '../utils/constants.js'
import { useState, useRef, useEffect } from 'react'
import { ClipboardList, Trash2, FolderOpen, Check, Circle, X } from 'lucide-react'
import { ACTIVITY_CATEGORIES, ACTIVITY_DEFAULTS, FIELD_OPTIONS } from '../utils/constants.js'

const API = '/api'
const today = () => localDate()

// ── Custom field row ──────────────────────────────────────────────────────────
function CustomFieldRow({ field, onChange, onDelete }) {
  const [showOptions, setShowOptions] = useState(false)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 28px', gap: 6, alignItems: 'start', marginBottom: 6 }}>
      <div>
        <input
          value={field.key}
          onChange={e => onChange({ ...field, key: e.target.value })}
          placeholder="Field name"
          style={{ width: '100%', padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 5, fontSize: 12, fontFamily: 'var(--font)', color: 'var(--text)', background: 'var(--surface)', outline: 'none' }}
        />
      </div>
      <div>
        <input
          value={field.default}
          onChange={e => onChange({ ...field, default: e.target.value })}
          placeholder="Default value (optional)"
          style={{ width: '100%', padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 5, fontSize: 12, fontFamily: 'var(--font)', color: 'var(--text)', background: 'var(--surface)', outline: 'none' }}
        />
        {/* Dropdown options for this field */}
        <div style={{ marginTop: 3 }}>
          <button type="button" onClick={() => setShowOptions(s => !s)}
            style={{ fontSize: 10, color: 'var(--text4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            {showOptions ? '▾ hide options' : '▸ add dropdown options'}
          </button>
          {showOptions && (
            <textarea
              value={(field.options || []).join('\n')}
              onChange={e => onChange({ ...field, options: e.target.value.split('\n').map(s => s.trim()).filter(Boolean) })}
              placeholder="One option per line"
              rows={3}
              style={{ width: '100%', marginTop: 3, padding: '4px 6px', border: '1px solid var(--border)', borderRadius: 5, fontSize: 11, fontFamily: 'var(--font)', color: 'var(--text)', background: 'var(--surface)', outline: 'none', resize: 'vertical' }}
            />
          )}
        </div>
      </div>
      <button onClick={onDelete}
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text4)', fontSize: 15, padding: '4px', lineHeight: 1 }}>×</button>
    </div>
  )
}

// ── Templates Tab ─────────────────────────────────────────────────────────────
function TemplatesTab({ userId, onUseTemplate }) {
  const [templates, setTemplates] = useState([])
  const [mode, setMode] = useState('list') // 'list' | 'create-based' | 'create-custom'
  // Form for "based on existing type"
  const [based, setBased] = useState({ name: '', activity_type: '', fields: {} })
  // Form for fully custom activity
  const [custom, setCustom] = useState({
    name: '',
    activity_type: '',  // user types their own type name
    fields: [],         // [{key, default, options:[]}]
  })
  const [saving, setSaving] = useState(false)

  const reload = () => {
    fetch(`${API}/users/${userId}/templates`)
      .then(r => r.json()).then(setTemplates).catch(() => {})
  }
  useEffect(() => { reload() }, [userId])

  // ── Save "based on existing type" template ────────────────────────────────
  const saveBasedTemplate = async () => {
    if (!based.name.trim() || !based.activity_type) return
    setSaving(true)
    await fetch(`${API}/users/${userId}/templates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: based.name, activity_type: based.activity_type, fields: based.fields }),
    })
    reload(); setMode('list'); setBased({ name: '', activity_type: '', fields: {} })
    setSaving(false)
  }

  // ── Save fully custom template ────────────────────────────────────────────
  const saveCustomTemplate = async () => {
    if (!custom.name.trim() || !custom.activity_type.trim()) return
    setSaving(true)
    // Convert fields array → {key: default} for storage, keep options in a side field
    const fieldsObj = {}
    const optionsMap = {}
    for (const f of custom.fields) {
      if (f.key.trim()) {
        fieldsObj[f.key] = f.default || ''
        if (f.options?.length) optionsMap[f.key] = f.options
      }
    }
    await fetch(`${API}/users/${userId}/templates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: custom.name,
        activity_type: custom.activity_type,
        fields: fieldsObj,
        field_options: optionsMap,
        is_custom: true,
      }),
    })
    reload(); setMode('list'); setCustom({ name: '', activity_type: '', fields: [] })
    setSaving(false)
  }

  const deleteTemplate = async (id) => {
    if (!confirm('Delete this template?')) return
    await fetch(`${API}/templates/${id}`, { method: 'DELETE' })
    reload()
  }

  const addCustomField = () => {
    setCustom(c => ({ ...c, fields: [...c.fields, { key: '', default: '', options: [] }] }))
  }
  const updateCustomField = (i, val) => {
    setCustom(c => { const f = [...c.fields]; f[i] = val; return { ...c, fields: f } })
  }
  const deleteCustomField = (i) => {
    setCustom(c => ({ ...c, fields: c.fields.filter((_, idx) => idx !== i) }))
  }

  const typeDefaults = based.activity_type ? ACTIVITY_DEFAULTS[based.activity_type] || {} : {}

  // ── Render ────────────────────────────────────────────────────────────────
  if (mode === 'create-based') return (
    <div style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setMode('list')}>← Back</button>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}>Template based on activity type</span>
      </div>
      <div className="form-group" style={{ marginBottom: 8 }}>
        <label>Template name *</label>
        <input autoFocus value={based.name} onChange={e => setBased(b => ({ ...b, name: e.target.value }))} placeholder="e.g. Standard Cryo-EM Grid Prep" />
      </div>
      <div className="form-group" style={{ marginBottom: 10 }}>
        <label>Activity type *</label>
        <select value={based.activity_type} onChange={e => setBased(b => ({ ...b, activity_type: e.target.value, fields: {} }))}
          style={{ padding: '7px 10px', border: '1px solid var(--border2)', borderRadius: 6, fontSize: 13, fontFamily: 'var(--font)', background: 'var(--surface)', color: 'var(--text)', outline: 'none' }}>
          <option value="">Select type…</option>
          {ACTIVITY_CATEGORIES.map(cat => (
            <optgroup key={cat.id} label={cat.label}>
              {cat.activities.map(a => <option key={a} value={a}>{a}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      {based.activity_type && Object.keys(typeDefaults).filter(k => k !== 'Notes').length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 8 }}>
            Pre-fill values
          </div>
          {Object.keys(typeDefaults).filter(k => k !== 'Notes').map(k => (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 8, alignItems: 'center', marginBottom: 5 }}>
              <span style={{ fontSize: 12, color: 'var(--text3)' }}>{k}</span>
              <input value={based.fields[k] || ''}
                onChange={e => setBased(b => ({ ...b, fields: { ...b.fields, [k]: e.target.value } }))}
                style={{ padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 5, fontSize: 12, fontFamily: 'var(--font)', color: 'var(--text)', background: 'var(--surface)', outline: 'none' }}
              />
            </div>
          ))}
        </div>
      )}
      <button className="btn btn-primary btn-sm" onClick={saveBasedTemplate} disabled={saving || !based.name.trim() || !based.activity_type}>
        {saving ? <span className="spinner" /> : null} Save template
      </button>
    </div>
  )

  if (mode === 'create-custom') return (
    <div style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setMode('list')}>← Back</button>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}>Create custom activity type</span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 14, lineHeight: 1.6, background: 'var(--bg)', borderRadius: 6, padding: '8px 10px' }}>
        Define a completely new activity with any fields you need — e.g. FIB Milling, Western Blot, a custom assay. It will appear in the activity picker under <strong>Custom</strong>.
      </div>

      <div className="form-group" style={{ marginBottom: 8 }}>
        <label>Template name * <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0 }}>(shown in template list)</span></label>
        <input autoFocus value={custom.name} onChange={e => setCustom(c => ({ ...c, name: e.target.value }))} placeholder="e.g. FIB Milling — Aquilos 2" />
      </div>
      <div className="form-group" style={{ marginBottom: 14 }}>
        <label>Activity type name * <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0 }}>(shown on the badge)</span></label>
        <input value={custom.activity_type} onChange={e => setCustom(c => ({ ...c, activity_type: e.target.value }))} placeholder="e.g. FIB Milling" />
      </div>

      <div style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px' }}>Fields</div>
          <button className="btn btn-ghost btn-xs" onClick={addCustomField}>+ Add field</button>
        </div>
        {custom.fields.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text4)', textAlign: 'center', padding: '12px 0', border: '1.5px dashed var(--border)', borderRadius: 6 }}>
            No fields yet — click <strong>+ Add field</strong>
          </div>
        )}
        {/* Column headers */}
        {custom.fields.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 28px', gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px' }}>Field name</span>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.4px' }}>Default / options</span>
          </div>
        )}
        {custom.fields.map((f, i) => (
          <CustomFieldRow key={i} field={f}
            onChange={val => updateCustomField(i, val)}
            onDelete={() => deleteCustomField(i)}
          />
        ))}
        {custom.fields.length > 0 && (
          <button className="btn btn-ghost btn-xs" onClick={addCustomField} style={{ marginTop: 4 }}>+ Add field</button>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
        <button className="btn btn-primary btn-sm" onClick={saveCustomTemplate}
          disabled={saving || !custom.name.trim() || !custom.activity_type.trim()}>
          {saving ? <span className="spinner" /> : null} Save custom template
        </button>
      </div>
    </div>
  )

  // ── List view ──────────────────────────────────────────────────────────────
  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}>Activity templates</div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button className="btn btn-sm" onClick={() => setMode('create-based')}>+ From type</button>
          <button className="btn btn-primary btn-sm" onClick={() => setMode('create-custom')}>+ Custom</button>
        </div>
      </div>

      {templates.length === 0 && (
        <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--text4)', fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8, opacity: .5 }}><ClipboardList size={28} /></div>
          <div>No templates yet.</div>
          <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.6 }}>
            Use <strong>+ From type</strong> to save pre-filled values for existing activities,<br/>
            or <strong>+ Custom</strong> to build a new activity type from scratch.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {templates.map(t => {
          const cat = ACTIVITY_CATEGORIES.find(c => c.activities.includes(t.activity_type))
          const catColor = cat?.color || '#374151'
          const filledFields = Object.entries(t.fields || {}).filter(([, v]) => v)
          const isCustom = t.is_custom || !cat
          return (
            <div key={t.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{t.name}</span>
                  <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: catColor, color: '#fff', fontWeight: 500 }}>
                    {t.activity_type}
                  </span>
                  {isCustom && (
                    <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'var(--surface2)', color: 'var(--text3)', border: '1px solid var(--border)' }}>
                      custom
                    </span>
                  )}
                </div>
                {filledFields.length > 0 ? (
                  <div style={{ fontSize: 11, color: 'var(--text4)', lineHeight: 1.6 }}>
                    {filledFields.slice(0, 4).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                    {filledFields.length > 4 && ` · +${filledFields.length - 4} more`}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--text4)' }}>
                    {Object.keys(t.fields || {}).length} field{Object.keys(t.fields || {}).length !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <button className="btn btn-primary btn-xs" onClick={() => onUseTemplate(t)}>Use</button>
                <button className="btn btn-ghost btn-xs btn-danger" onClick={() => deleteTemplate(t.id)} aria-label="Delete"><Trash2 size={12} /></button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Import from .db Tab ───────────────────────────────────────────────────────
function ImportTab({ targetEntryId, onImported, toast }) {
  const [preview, setPreview] = useState(null)
  const [selected, setSelected] = useState([])
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef()

  const loadFile = async (file) => {
    if (!file) return
    setLoading(true); setPreview(null); setSelected([])
    const fd = new FormData(); fd.append('file', file)
    try {
      const res = await fetch(`${API}/import/preview`, { method: 'POST', body: fd })
      if (!res.ok) throw new Error(await res.text())
      setPreview(await res.json())
    } catch (e) { toast(`Cannot read file: ${e.message}`, 'error') }
    setLoading(false)
  }

  const allActivities = preview ? preview.projects.flatMap(p =>
    p.entries.flatMap(e =>
      (e.activities || []).map((a, i) => ({
        key: `${p.id}-${e.id}-${i}`,
        project: p.name, experiment: e.title, date: e.entry_date,
        activity: a,
      }))
    )
  ) : []

  const toggle = (key) => setSelected(s => s.includes(key) ? s.filter(x => x !== key) : [...s, key])
  const toggleAll = () => setSelected(s => s.length === allActivities.length ? [] : allActivities.map(a => a.key))

  const doImport = async () => {
    if (!targetEntryId) { toast('No experiment selected', 'error'); return }
    const activities = allActivities.filter(a => selected.includes(a.key)).map(a => a.activity)
    setImporting(true)
    try {
      const res = await fetch(`${API}/import/activities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry_id: targetEntryId, activities }),
      })
      if (!res.ok) throw new Error()
      onImported()
    } catch { toast('Import failed', 'error') }
    setImporting(false)
  }

  return (
    <div style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 12, lineHeight: 1.6, background: 'var(--bg)', borderRadius: 6, padding: '8px 10px' }}>
        Import activities from another LaBook <code style={{ fontSize: 11, background: 'var(--surface2)', padding: '1px 4px', borderRadius: 3 }}>labook.db</code> file — e.g. from a colleague. Activities are added to the current experiment.
      </div>

      <input type="file" ref={fileRef} accept=".db" onChange={e => loadFile(e.target.files[0])} style={{ display: 'none' }} />
      <button className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={loading}>
        {loading ? <span className="spinner" /> : <FolderOpen size={13} />} Select .db file
      </button>

      {allActivities.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)' }}>
              {allActivities.length} activities found across {preview.projects.length} project{preview.projects.length !== 1 ? 's' : ''}
            </div>
            <button className="btn btn-ghost btn-xs" onClick={toggleAll}>
              {selected.length === allActivities.length ? 'Deselect all' : 'Select all'}
            </button>
          </div>

          {/* Group by project */}
          {preview.projects.map(p => {
            const pActs = allActivities.filter(a => a.project === p.name)
            if (!pActs.length) return null
            return (
              <div key={p.id} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: p.color || '#1d4ed8', flexShrink: 0 }} />
                  {p.name}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {pActs.map(({ key, experiment, date, activity }) => {
                    const cat = ACTIVITY_CATEGORIES.find(c => c.activities.includes(activity.type))
                    const isSel = selected.includes(key)
                    return (
                      <div key={key} onClick={() => toggle(key)} style={{
                        display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px',
                        border: isSel ? '1.5px solid var(--blue)' : '1px solid var(--border)',
                        borderRadius: 7, cursor: 'pointer',
                        background: isSel ? 'var(--blue-lt)' : 'var(--surface)',
                      }}>
                        <span style={{ color: isSel ? 'var(--blue)' : 'var(--text4)', fontSize: 13, flexShrink: 0, display: 'flex' }}>
                          {isSel ? <Check size={14} /> : <Circle size={14} />}
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 1 }}>
                            <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 3,
                              background: cat?.color || '#374151', color: '#fff', fontWeight: 500, flexShrink: 0 }}>
                              {activity.type}
                            </span>
                            <span style={{ fontSize: 11, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {experiment}
                            </span>
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text4)' }}>{activity.date || date}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {selected.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={doImport} disabled={importing}>
                {importing ? <span className="spinner" /> : null}
                Import {selected.length} activit{selected.length === 1 ? 'y' : 'ies'} into this experiment
              </button>
            </div>
          )}
        </div>
      )}
      {preview && allActivities.length === 0 && (
        <div style={{ marginTop: 14, fontSize: 13, color: 'var(--text4)', textAlign: 'center' }}>No activities found in this database.</div>
      )}
    </div>
  )
}

// ── Main modal ────────────────────────────────────────────────────────────────
export function TemplateImportModal({ userId, targetEntryId, onUseTemplate, onImported, onClose, toast }) {
  const [tab, setTab] = useState('templates')
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={e => e.stopPropagation()} style={{ maxHeight: '88vh' }}>
        <div className="modal-header" style={{ background: 'var(--surface)', paddingBottom: 0, borderBottom: 'none' }}>
          <div style={{ display: 'flex', gap: 2, background: 'var(--surface2)', borderRadius: 7, padding: 3 }}>
            <button className={`btn btn-sm ${tab === 'templates' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('templates')} style={{ fontSize: 12 }}>
              <ClipboardList size={13} /> Templates
            </button>
            <button className={`btn btn-sm ${tab === 'import' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('import')} style={{ fontSize: 12 }}>
              <FolderOpen size={13} /> Import from .db
            </button>
          </div>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', borderTop: '1px solid var(--border)' }}>
          {tab === 'templates'
            ? <TemplatesTab userId={userId} onUseTemplate={t => { onUseTemplate(t) }} />
            : <ImportTab targetEntryId={targetEntryId} onImported={onImported} toast={toast} />
          }
        </div>
      </div>
    </div>
  )
}
