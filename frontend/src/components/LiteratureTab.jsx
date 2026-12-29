import { useState, useEffect } from 'react'
import { X, Pencil, Trash2 } from 'lucide-react'
import { createPaper, updatePaper, deletePaper, getPaper } from '../utils/api.js'

function PaperModal({ initial, projectId, onSave, onClose }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    authors: initial?.authors || '',
    journal: initial?.journal || '',
    year: initial?.year || '',
    doi: initial?.doi || '',
    url: initial?.url || '',
    notes: initial?.notes || '',
    methods_text: initial?.methods_text || '',
  })
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(!initial?.id)  // the list leaves out the long methods text; until it is loaded the save does not send the field, so it cannot be erased
  useEffect(() => { if (initial?.id) getPaper(initial.id).then(p => { setForm(f => ({ ...f, methods_text: p.methods_text || '' })); setLoaded(true) }).catch(() => {}) }, [initial?.id])
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    if (!form.title.trim()) return
    setSaving(true)
    try {
      const result = initial
        ? await updatePaper(initial.id, loaded ? form : { ...form, methods_text: undefined })  // undefined is dropped from the JSON: stored text stays
        : await createPaper(projectId, form)
      onSave(result)
    } catch (e) { console.error(e) }
    finally { setSaving(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial ? 'Edit paper' : 'Add paper'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Title *</label>
            <input autoFocus value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Authors</label>
            <input value={form.authors} onChange={e => set('authors', e.target.value)} />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Journal</label>
              <input value={form.journal} onChange={e => set('journal', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Year</label>
              <input value={form.year} onChange={e => set('year', e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>DOI</label>
            <input className="input-mono" value={form.doi} onChange={e => set('doi', e.target.value)}
              placeholder="10.xxxx/xxxxx" />
          </div>
          <div className="form-group">
            <label>URL</label>
            <input className="input-mono" value={form.url} onChange={e => set('url', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
          <div className="form-group">
            <label>Methods text (optional)</label>
            <textarea className="input-mono" disabled={!loaded} value={form.methods_text} onChange={e => set('methods_text', e.target.value)} rows={5} placeholder={loaded ? 'Paste the methods section. The assistant can draft a protocol from it.' : 'Loading…'} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.title.trim()}>
            {saving ? <span className="spinner" /> : null}
            {initial ? 'Update' : 'Add paper'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function LiteratureTab({ papers, projectId, onPapersChange, toast }) {
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState('')

  const filtered = papers.filter(p =>
    !search ||
    p.title.toLowerCase().includes(search.toLowerCase()) ||
    (p.authors || '').toLowerCase().includes(search.toLowerCase()) ||
    (p.year || '').includes(search)
  )

  const handleSave = (paper) => {
    toast(editing ? 'Paper updated' : 'Paper added')
    onPapersChange()
    setShowModal(false); setEditing(null)
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this paper?')) return
    try { await deletePaper(id); toast('Deleted'); onPapersChange() }
    catch (e) { toast(e.message, 'error') }
  }

  return (
    <div style={{ padding: '12px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search papers…"
          style={{
            flex: 1, padding: '6px 10px', fontSize: 13,
            border: '1px solid var(--border)', borderRadius: 6,
            background: 'var(--bg)', fontFamily: 'var(--font)', outline: 'none',
          }}
        />
        <button className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setShowModal(true) }}>
          + Add paper
        </button>
      </div>

      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', color: 'var(--text4)', fontSize: 13, padding: '24px 0' }}>
          {search ? 'No papers found.' : 'No papers yet. Add the first one.'}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.map(p => (
          <div key={p.id} style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '12px 14px',
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', marginBottom: 2 }}>
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noreferrer"
                      style={{ color: 'var(--blue)', textDecoration: 'none' }}>
                      {p.title}
                    </a>
                  ) : p.title}
                </div>
                {p.authors && <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 2 }}>{p.authors}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {p.journal && <span style={{ fontSize: 11, color: 'var(--text3)', fontStyle: 'italic' }}>{p.journal}</span>}
                  {p.year && <span style={{ fontSize: 11, color: 'var(--text4)' }}>{p.year}</span>}
                  {p.doi && (
                    <a href={`https://doi.org/${p.doi}`} target="_blank" rel="noreferrer"
                      style={{ fontSize: 11, color: 'var(--blue)', fontFamily: 'var(--mono)' }}>
                      {p.doi}
                    </a>
                  )}
                </div>
                {p.notes && <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, fontStyle: 'italic' }}>{p.notes}</div>}
              </div>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <button className="btn btn-ghost btn-xs" onClick={() => { setEditing(p); setShowModal(true) }}><Pencil size={12} /> Edit</button>
                <button className="btn btn-ghost btn-xs btn-danger" onClick={() => handleDelete(p.id)} aria-label="Delete"><Trash2 size={12} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <PaperModal
          initial={editing}
          projectId={projectId}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null) }}
        />
      )}
    </div>
  )
}
