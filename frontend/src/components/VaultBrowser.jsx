import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { X, FolderTree, ScrollText, Receipt, Package, HardDrive, Search, Plus, Pencil, Trash2, BarChart3, Upload, File as FileIcon } from 'lucide-react'
import { getVaultOverview, getVaults, createVault, updateVault, deleteVault,
         getVaultFiles, uploadVaultFile, deleteVaultFile } from '../utils/api.js'

function fmtSize(bytes) {
  if (!bytes) return '0 MB'
  const mb = bytes / (1024 * 1024)
  if (mb < 1) return `${(bytes / 1024).toFixed(0)} KB`
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

function VaultFormModal({ initial, onSave, onClose }) {
  const [name, setName] = useState(initial?.name || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!name.trim()) return
    setSaving(true)
    try { await onSave({ name: name.trim(), description }) }
    finally { setSaving(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: 380 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span>{initial ? 'Edit vault' : 'New vault'}</span>
          <button aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm"><X size={14} /></button>
        </div>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="form-group">
            <label>Name</label>
            <input value={name} onChange={e => setName(e.target.value)} autoFocus />
          </div>
          <div className="form-group">
            <label>Description</label>
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="What lives in this vault?" />
          </div>
          <button className="btn btn-primary" disabled={saving || !name.trim()} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function VaultBrowser({ project, entries, dataDir, onClose, toast }) {
  const [overview, setOverview] = useState(null)
  const [vaults, setVaults] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingVault, setEditingVault] = useState(null)
  const [selectedVaultId, setSelectedVaultId] = useState(null)
  const [vaultFiles, setVaultFiles] = useState([])
  const [uploadingFile, setUploadingFile] = useState(false)
  const fileInputRef = useRef(null)

  const load = useCallback(() => {
    if (!project) return
    setLoading(true)
    Promise.all([getVaultOverview(project.id), getVaults(project.id)])
      .then(([ov, vs]) => {
        setOverview(ov); setVaults(vs)
        setSelectedVaultId(prev => prev && vs.some(v => v.id === prev) ? prev : (vs.find(v => v.is_default) || vs[0])?.id)
      })
      .finally(() => setLoading(false))
  }, [project])

  useEffect(() => { load() }, [load])

  const loadVaultFiles = useCallback(() => {
    if (!selectedVaultId) return
    getVaultFiles(selectedVaultId).then(setVaultFiles).catch(() => setVaultFiles([]))
  }, [selectedVaultId])

  useEffect(() => { loadVaultFiles() }, [loadVaultFiles])

  const uploadToSelectedVault = async fileList => {
    if (!fileList?.length || !selectedVaultId) return
    setUploadingFile(true)
    try {
      for (const f of Array.from(fileList)) await uploadVaultFile(selectedVaultId, f)
      loadVaultFiles(); load()
    } catch (e) { toast?.(e.message, 'error') }
    finally { setUploadingFile(false) }
  }

  const removeVaultFile = async fname => {
    try { await deleteVaultFile(selectedVaultId, fname); loadVaultFiles(); load() }
    catch (e) { toast?.(e.message, 'error') }
  }

  const tagByFile = {}
  for (const e of entries || []) {
    for (const a of e.activities || []) {
      for (const f of a.files || []) {
        tagByFile[`${e.id}::${f.bundle_id}::${f.name}`] = f.tag
      }
    }
  }
  const tagIcon = { 'job-script': ScrollText, 'job-log': Receipt, 'job-output': Package }
  const tagLabel = { 'job-script': 'script', 'job-log': 'log', 'job-output': 'output' }

  const byBundle = {}
  for (const f of overview?.files || []) {
    const key = `${f.entry_id}::${f.bundle_id}`
    if (!byBundle[key]) byBundle[key] = { entry_id: f.entry_id, entry_title: f.entry_title, bundle_id: f.bundle_id, files: [] }
    byBundle[key].files.push(f)
  }
  const allBundles = Object.values(byBundle)
  const bundles = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allBundles
    return allBundles
      .map(b => ({ ...b, files: b.files.filter(f => f.name.toLowerCase().includes(q)) }))
      .filter(b => b.files.length > 0 || b.entry_title.toLowerCase().includes(q))
  }, [allBundles, query])

  const saveVault = async data => {
    try {
      if (editingVault) await updateVault(editingVault.id, data)
      else await createVault(project.id, data)
      toast?.(editingVault ? 'Vault updated' : 'Vault created')
      setShowForm(false); setEditingVault(null)
      load()
    } catch (e) { toast?.(e.message, 'error') }
  }

  const removeVault = async v => {
    if (!confirm(`Delete vault "${v.name}"?`)) return
    try { await deleteVault(v.id); toast?.('Vault deleted'); load() }
    catch (e) { toast?.(e.message, 'error') }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: 680, maxWidth: '90vw', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderTree size={16} />
            <span className="modal-title">Storage & Files</span>
          </div>
          <button aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm"><X size={14} /></button>
        </div>
        <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 16, fontSize: 12, color: 'var(--text3)' }}>
            <HardDrive size={14} style={{ marginTop: 1, flexShrink: 0 }} />
            <div>
              <div>All your data lives on this computer, under one root folder:</div>
              <div style={{ fontFamily: 'var(--mono)', color: 'var(--text2)', marginTop: 2, wordBreak: 'break-all' }}>{dataDir || '(unknown)'}</div>
              <ul style={{ margin: '8px 0 0 16px', padding: 0 }}>
                <li><code>{'{username}'}.db</code> — all your notes, entries, protocols</li>
                <li><code>vaults/{project?.id}/</code> — this project's vaults (below)</li>
                <li><code>protocols/</code> — shared protocol templates</li>
              </ul>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12,
            padding: '8px 12px', background: 'var(--surface2)', borderRadius: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--text3)' }}>Vault size — this project</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text2)' }}>
              {loading ? '…' : fmtSize(overview?.size_bytes)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
              Vaults
            </div>
            <button className="btn btn-xs" onClick={() => { setEditingVault(null); setShowForm(true) }}>
              <Plus size={12} /> New vault
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
            {vaults.map(v => (
              <div key={v.id} onClick={() => setSelectedVaultId(v.id)} style={{ display: 'flex', alignItems: 'center', gap: 8,
                border: v.id === selectedVaultId ? '1.5px solid var(--blue)' : '1px solid var(--border)',
                background: v.id === selectedVaultId ? 'var(--blue-lt)' : 'transparent',
                borderRadius: 6, padding: '6px 10px', cursor: 'pointer' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>{v.name}</span>
                  {v.is_default && <span style={{ fontSize: 10, color: 'var(--text4)', marginLeft: 6 }}>(default)</span>}
                  {v.description && <div style={{ fontSize: 11, color: 'var(--text4)' }}>{v.description}</div>}
                </div>
                <button className="btn btn-xs" onClick={e => { e.stopPropagation(); setEditingVault(v); setShowForm(true) }}><Pencil size={11} /> Edit</button>
                {!v.is_default && (
                  <button className="btn btn-xs btn-danger" onClick={e => { e.stopPropagation(); removeVault(v) }} aria-label="Delete"><Trash2 size={11} /></button>
                )}
              </div>
            ))}
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
                Files in "{vaults.find(v => v.id === selectedVaultId)?.name || '…'}"
              </div>
              <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }}
                onChange={e => { uploadToSelectedVault(e.target.files); e.target.value = '' }} />
              <button className="btn btn-xs" disabled={uploadingFile || !selectedVaultId} onClick={() => fileInputRef.current?.click()}>
                <Upload size={11} /> {uploadingFile ? 'Uploading…' : 'Upload'}
              </button>
            </div>
            {vaultFiles.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--text4)', fontStyle: 'italic', padding: '6px 0' }}>
                No files here yet — upload anything you want to keep in this vault.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {vaultFiles.map(f => (
                  <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '3px 0' }}>
                    <FileIcon size={12} color="var(--text4)" />
                    <a href={`/api/vaults/${selectedVaultId}/files/${encodeURIComponent(f.name)}`} download={f.name}
                      style={{ flex: 1, color: 'var(--blue)' }}>{f.name}</a>
                    <span style={{ color: 'var(--text4)' }}>{fmtSize(f.size)}</span>
                    <button className="btn btn-ghost btn-xs btn-danger" onClick={() => removeVaultFile(f.name)}><X size={12} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 16, fontSize: 11,
            color: 'var(--text4)', background: 'var(--surface2)', borderRadius: 6, padding: '8px 10px' }}>
            <BarChart3 size={13} style={{ marginTop: 1, flexShrink: 0 }} />
            <div>Scripts, logs and outputs from Compute Jobs are uploaded from the <strong>Analysis</strong> tab and always live in the default vault — the list below is for browsing those.</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Search size={13} color="var(--text4)" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search files in this vault..."
              style={{ flex: 1, fontSize: 12, padding: '5px 8px', borderRadius: 5, border: '1px solid var(--border)' }} />
          </div>

          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px', marginBottom: 6 }}>
            Scripts, logs & outputs — "{project?.name}"
          </div>
          {loading ? (
            <div style={{ fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>Loading...</div>
          ) : bundles.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text4)', fontStyle: 'italic', padding: '10px 0' }}>
              {query ? 'No files match.' : 'Nothing uploaded yet — upload from a Compute Job in the Analysis tab.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {bundles.map(b => (
                <div key={b.bundle_id} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 4 }}>{b.entry_title}</div>
                  {b.files.map((f, i) => {
                    const tag = tagByFile[`${f.entry_id}::${f.bundle_id}::${f.name}`]
                    const Icon = tagIcon[tag] || ScrollText
                    return (
                      <a key={i} href={`/api/entries/${f.entry_id}/jobs/${f.bundle_id}/${encodeURIComponent(f.name)}`}
                        download={f.name}
                        style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--blue)', padding: '2px 0' }}>
                        <Icon size={12} /> {f.name} {tag && <span style={{ color: 'var(--text4)' }}>({tagLabel[tag]})</span>}
                      </a>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {showForm && (
        <VaultFormModal initial={editingVault} onSave={saveVault} onClose={() => { setShowForm(false); setEditingVault(null) }} />
      )}
    </div>
  )
}
