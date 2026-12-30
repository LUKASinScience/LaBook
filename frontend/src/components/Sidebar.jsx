import { useState, useEffect, useRef } from 'react'
import { Pencil, Folder, X, Smartphone, HelpCircle, LogOut, Share2, Copy } from 'lucide-react'
import QRCode from 'qrcode'
import logoIcon from '../assets/labook-icon.png'
import { PROJECT_COLORS } from '../utils/constants.js'
import {
  createProject, updateProject, deleteProject, getVaultSizes, getLanIp,
  getLabShareStatus, enableLabShareHost, disableLabShareHost,
  connectLabShareClient, disconnectLabShareClient,
  getMobileScanning, setMobileScanning, saveBackup, restoreBackup,
} from '../utils/api.js'

function fmtSize(bytes) {
  if (!bytes) return ''
  const mb = bytes / (1024 * 1024)
  if (mb < 1) return `${(bytes / 1024).toFixed(0)} KB`
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

export function Sidebar({ user, projects, activeProject, dataDir, onSelect, onProjectsChange, onLogout, onOpenHelp, onOpenTutorial, toast }) {
  const [showModal, setShowModal] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', color: PROJECT_COLORS[0], notion_page_id: '', investigators: '' })
  const [editId, setEditId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [sizes, setSizes] = useState({})
  const [lanUrl, setLanUrl] = useState(null)
  const [mobileScanning, setMobileScanningState] = useState(null)
  const [phoneSecure, setPhoneSecure] = useState(false)
  const qrCanvasRef = useRef(null)
  const [shareStatus, setShareStatus] = useState(null)
  const [showShareForm, setShowShareForm] = useState(false)
  const [shareUrlInput, setShareUrlInput] = useState('')
  const [shareTokenInput, setShareTokenInput] = useState('')
  const [shareBusy, setShareBusy] = useState(false)

  const loadShareStatus = () => getLabShareStatus().then(setShareStatus).catch(() => {})
  useEffect(() => { loadShareStatus() }, [])

  const hostShare = async () => {
    setShareBusy(true)
    try { await enableLabShareHost(); await loadShareStatus() }
    catch (e) { toast(e.message, 'error') }
    setShareBusy(false)
  }
  const stopHosting = async () => {
    setShareBusy(true)
    try { await disableLabShareHost(); await loadShareStatus() }
    catch (e) { toast(e.message, 'error') }
    setShareBusy(false)
  }
  const connectShare = async () => {
    if (!shareUrlInput.trim() || !shareTokenInput.trim()) return
    setShareBusy(true)
    try {
      await connectLabShareClient(shareUrlInput.trim(), shareTokenInput.trim())
      setShowShareForm(false); setShareUrlInput(''); setShareTokenInput('')
      await loadShareStatus()
      toast('Connected to shared inventory')
    } catch (e) { toast(e.message, 'error') }
    setShareBusy(false)
  }
  const disconnectShare = async () => {
    setShareBusy(true)
    try { await disconnectLabShareClient(); await loadShareStatus() }
    catch (e) { toast(e.message, 'error') }
    setShareBusy(false)
  }

  useEffect(() => {
    getMobileScanning().then(({ enabled, secure }) => { setMobileScanningState(enabled); setPhoneSecure(!!secure) }).catch(() => {})
  }, [])

  const [restoring, setRestoring] = useState(false)
  const restoreInput = useRef(null)
  const restoreFile = async (file) => {
    if (!file) return
    const detail = e => { try { return JSON.parse(e.message).detail } catch { return e.message } }
    setRestoring(true)
    try {
      const { users } = await restoreBackup(file, false)
      const list = users.map(u => `  ${u.name}: ${u.target}`).join('\n')
      if (!confirm(`Restore "${file.name}"?\n\nThe data of these users is replaced by the backup:\n${list}\n\n` +
        'Your current data is first saved as a safety backup in Downloads, and each replaced folder is kept next to it ' +
        '(".before-restore-..."). Changes made after this backup are not in the restored data.\n\nYou will be signed out.')) return
      const r = await restoreBackup(file, true)
      toast(`Backup restored. Safety backup: ${r.safety_backup}`)
      onLogout()
    } catch (e) { toast(detail(e), 'error') }
    finally { setRestoring(false) }
  }

  const toggleSecure = async () => {
    try {
      const { secure } = await setMobileScanning(undefined, !phoneSecure)
      setPhoneSecure(!!secure)
      toast('Mode changed — restart LaBook (start.sh) to apply')
    } catch (e) { toast(e.message, 'error') }
  }

  const toggleMobileScanning = async () => {
    try {
      const { enabled } = await setMobileScanning(!mobileScanning)
      setMobileScanningState(enabled)
      const dev = window.location.port === '5173'
      toast(enabled ? (dev ? 'Enabled — restart LaBook (start.sh) to activate' : 'Phone access on') : (dev ? 'Disabled — restart LaBook (start.sh) to apply' : 'Phone access off'))
    } catch (e) { toast(e.message, 'error') }
  }

  useEffect(() => {
    if (!mobileScanning) { setLanUrl(null); return }
    getLanIp().then(({ ip, token, tls_port, secure }) => {
      if (!ip) return
      // Desktop app: the backend itself serves the UI; the token in the QR
      // code pairs the phone. HTTPS (tls_port, self-signed) gives the phone camera access;
      // plain HTTP is the fallback when that listener isn't up.
      if (window.location.port !== '5173') {
        if (tls_port) { setLanUrl(`https://${ip}:${tls_port}/?t=${token}`); return }
        setLanUrl(`http://${ip}:${window.location.port || 80}/?t=${token}`); return }
      // Secure mode: the phone talks to the backend itself (needs the restart + firewall OK, see the toggle below).
      if (secure) { setLanUrl(tls_port ? `https://${ip}:${tls_port}/?t=${token}` : null); return }
      // HTTPS on 5174 — the dedicated LAN instance (see vite.config.js and
      // start.sh), only running when mobile scanning is on; camera access
      // for barcode scanning needs it.
      setLanUrl(`https://${ip}:5174`)
    }).catch(() => {})
  }, [mobileScanning, phoneSecure])

  useEffect(() => {
    if (!lanUrl || !qrCanvasRef.current) return
    QRCode.toCanvas(qrCanvasRef.current, lanUrl, { width: 160, margin: 1, color: { dark: '#111827', light: '#ffffff' } }).catch(() => {})
  }, [lanUrl])

  useEffect(() => {
    if (!user?.name) return
    getVaultSizes(user.name).then(setSizes).catch(() => {})
  }, [user?.name, projects.length])

  const openNew = () => { setForm({ name: '', description: '', color: PROJECT_COLORS[0], notion_page_id: '', investigators: '' }); setEditId(null); setShowModal(true) }
  const openEdit = (e, p) => { e.stopPropagation(); setForm({ name: p.name, description: p.description, color: p.color, notion_page_id: p.notion_page_id || '', investigators: p.investigators || '' }); setEditId(p.id); setShowModal(true) }

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      if (editId) {
        await updateProject(editId, form)
        toast('Project updated')
        onProjectsChange()
      } else {
        const newProject = await createProject(user.name, form)
        toast('Project created')
        onProjectsChange(newProject)
      }
      setShowModal(false)
    } catch (e) { toast(e.message, 'error') }
    finally { setSaving(false) }
  }

  const remove = async (id) => {
    if (!confirm('Delete this project and all its experiments?')) return
    try { await deleteProject(id); toast('Deleted'); onProjectsChange() }
    catch (e) { toast(e.message, 'error') }
  }

  return (
    <>
      <aside className="sidebar">

        {/* ── Logo: the app icon ── */}
        <div style={{
          padding: '14px 14px 12px',
          display: 'flex', alignItems: 'center', gap: 10,
          borderBottom: '1px solid rgba(255,255,255,.08)'
        }}>
          <img src={logoIcon} alt="" width="56" height="56" style={{ borderRadius: 10, flexShrink: 0, border: '1px solid rgba(255,255,255,.3)' }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#fff', lineHeight: 1.1 }}>LaBook</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,.6)', marginTop: 3 }}>Lab notebook</div>
          </div>
        </div>

        {/* Account row — hidden on desktop (topbar already has this), the
            only way to sign out or reach Help on a phone since the desktop
            topbar is hidden there to save vertical space */}
        <div className="sb-mobile-account">
          <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--blue)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 600, color: '#fff', flexShrink: 0 }}>
            {user.name.slice(0, 2).toUpperCase()}
          </div>
          <span style={{ fontSize: 13, fontWeight: 500, color: '#fff', flex: 1, minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
          <button onClick={onOpenTutorial} title="Tutorial" aria-label="Tutorial"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.78)',
              display: 'flex', padding: 8, fontSize: 12 }}>Tutorial</button>
          <button onClick={onOpenHelp} title="Help" aria-label="Help"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.78)',
              display: 'flex', padding: 8 }}><HelpCircle size={16} /></button>
          <button onClick={onLogout} title="Sign out" aria-label="Sign out"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.78)',
              display: 'flex', padding: 8 }}><LogOut size={16} /></button>
        </div>

        {/* New project button */}
        <div style={{ padding: '10px 10px 0' }}>
          <button onClick={openNew} style={{
            width: '100%', padding: '9px 12px',
            background: '#1d4ed8', color: '#fff',
            border: 'none', borderRadius: 7,
            fontSize: 13, fontWeight: 600, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
            fontFamily: 'var(--font)',
          }}>
            <svg width="13" height="13" viewBox="0 0 12 12" fill="none">
              <line x1="6" y1="1" x2="6" y2="11" stroke="white" strokeWidth="2" strokeLinecap="round"/>
              <line x1="1" y1="6" x2="11" y2="6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            New project
          </button>
        </div>

        {/* Hierarchy hint */}
        <div style={{ margin: '8px 10px 0', padding: '6px 10px', background: 'rgba(255,255,255,.05)', borderRadius: 6, fontSize: 10, color: 'rgba(255,255,255,.58)', lineHeight: 1.8 }}>
          <span style={{ color: 'rgba(255,255,255,.78)', fontWeight: 600 }}>Project</span>
          <span style={{ margin: '0 4px' }}>›</span>
          <span style={{ color: 'rgba(255,255,255,.65)' }}>Experiments</span>
          <span style={{ margin: '0 4px' }}>›</span>
          <span>Activities</span>
        </div>

        <div className="sb-section">Projects</div>
        <div className="sb-projects">
          {projects.length === 0 && (
            <div style={{ padding: '6px 8px', fontSize: 11, color: 'rgba(255,255,255,.55)', lineHeight: 1.5 }}>No projects yet.</div>
          )}
          {projects.map(p => (
            <div key={p.id} className={`sb-proj ${activeProject?.id === p.id ? 'active' : ''}`} onClick={() => onSelect(p)}>
              <div className="sb-proj-dot" style={{ background: p.color }} />
              <span className="sb-proj-name">{p.name}</span>
              {sizes[p.id] > 0 && (
                <span style={{ fontSize: 10, color: 'rgba(255,255,255,.58)', fontFamily: 'var(--mono)', flexShrink: 0 }}>
                  {fmtSize(sizes[p.id])}
                </span>
              )}
              <span className="proj-edit" style={{ opacity: 0, fontSize: 11, color: 'rgba(255,255,255,.65)', cursor: 'pointer', padding: '0 2px', display: 'flex' }}
                onClick={e => openEdit(e, p)}><Pencil size={11} /></span>
            </div>
          ))}
        </div>
        <style>{`.sb-proj:hover .proj-edit { opacity: 1 !important; }`}</style>

        {/* Phone QR code — scan to open LaBook on the same WiFi. Off by
            default (see start.sh): the HTTPS/LAN instance this needs only
            runs when mobile scanning is enabled, so desktop-only users never
            see a certificate warning. */}
        <div className="sb-qr" data-tour="phone">
          {mobileScanning && lanUrl ? (
            <>
              <canvas ref={qrCanvasRef} style={{ width: 140, height: 140, borderRadius: 8 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, color: 'rgba(255,255,255,.85)', fontSize: 12, fontWeight: 500, textAlign: 'center' }}>
                <Smartphone size={13} /> Scan to open on your phone
              </div>
              <div style={{ marginTop: 6, color: 'rgba(255,255,255,.5)', fontSize: 10, textAlign: 'center', lineHeight: 1.4, maxWidth: 160 }}>
                Same WiFi only; nothing leaves your network. The link contains a private key — don't share the QR code.
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,.5)', fontSize: 11, textAlign: 'center' }}>
              <Smartphone size={13} /> {mobileScanning ? 'Restart LaBook (start.sh) to show the QR code' : 'Phone scanning is off'}
            </div>
          )}
          {mobileScanning !== null && (
            <button onClick={toggleMobileScanning} style={{
              marginTop: 10, fontSize: 10, padding: '4px 10px', borderRadius: 4,
              border: '1px solid rgba(255,255,255,.15)', cursor: 'pointer',
              background: mobileScanning ? 'rgba(239,68,68,.15)' : 'var(--blue)',
              color: mobileScanning ? '#fca5a5' : '#fff' }}>
              {mobileScanning ? 'Turn off phone scanning' : 'Turn on phone scanning'}
            </button>
          )}
          {mobileScanning !== null && (
            <label style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 10, color: 'rgba(255,255,255,.6)', maxWidth: 170, lineHeight: 1.4, cursor: 'pointer' }}>
              <input type="checkbox" checked={phoneSecure} onChange={toggleSecure} style={{ marginTop: 2 }} />
              <span>Secure mode (phone reaches only LaBook's own server). Needs a restart and, on macOS, "Allow incoming connections" for Python in the firewall; slower to start. Off = default, works without firewall changes but anyone on this WiFi can reach LaBook while phone scanning is on.</span>
            </label>
          )}
        </div>

        <button onClick={async () => { try { const { path } = await saveBackup(); toast(`Backup saved: ${path}`) } catch (e) { toast(e.message, 'error') } }}
          style={{ margin: '0 10px 8px', fontSize: 10, padding: '4px 10px', borderRadius: 4, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,.15)', background: 'transparent', color: 'rgba(255,255,255,.7)' }}>
          Back up all data (ZIP → Downloads)
        </button>
        <button onClick={() => restoreInput.current?.click()} disabled={restoring}
          style={{ margin: '0 10px 8px', fontSize: 10, padding: '4px 10px', borderRadius: 4, cursor: restoring ? 'default' : 'pointer',
            border: '1px solid rgba(255,255,255,.15)', background: 'transparent', color: 'rgba(255,255,255,.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          {restoring && <span className="spinner" />}
          {restoring ? 'Restoring…' : 'Restore from backup…'}
        </button>
        <input ref={restoreInput} type="file" accept=".zip" style={{ display: 'none' }}
          onChange={e => { restoreFile(e.target.files[0]); e.target.value = '' }} />

        {/* Shared Inventory — host or connect to another install's lab.db */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,.08)', padding: '8px 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'rgba(255,255,255,.58)',
            textTransform: 'uppercase', letterSpacing: '.3px' }}>
            <Share2 size={11} /> Shared Inventory
          </div>
          {!shareStatus ? null : shareStatus.role === 'none' ? (
            showShareForm ? (
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <input value={shareUrlInput} onChange={e => setShareUrlInput(e.target.value)}
                  placeholder="http://192.168.1.23:8080"
                  style={{ fontSize: 11, padding: '4px 6px', borderRadius: 4, border: '1px solid rgba(255,255,255,.15)',
                    background: 'rgba(255,255,255,.06)', color: '#fff' }} />
                <input value={shareTokenInput} onChange={e => setShareTokenInput(e.target.value)}
                  placeholder="token from the host"
                  style={{ fontSize: 11, padding: '4px 6px', borderRadius: 4, border: '1px solid rgba(255,255,255,.15)',
                    background: 'rgba(255,255,255,.06)', color: '#fff', fontFamily: 'var(--mono)' }} />
                <div style={{ display: 'flex', gap: 5 }}>
                  <button onClick={connectShare} disabled={shareBusy}
                    style={{ flex: 1, fontSize: 10, padding: '4px 0', borderRadius: 4, border: 'none',
                      background: 'var(--blue)', color: '#fff', cursor: 'pointer' }}>Connect</button>
                  <button onClick={() => setShowShareForm(false)}
                    style={{ fontSize: 10, padding: '4px 8px', borderRadius: 4, border: '1px solid rgba(255,255,255,.15)',
                      background: 'none', color: 'rgba(255,255,255,.7)', cursor: 'pointer' }}>Cancel</button>
                </div>
              </div>
            ) : (
              <div style={{ marginTop: 6, display: 'flex', gap: 5 }}>
                <button onClick={hostShare} disabled={shareBusy}
                  style={{ flex: 1, fontSize: 10, padding: '5px 0', borderRadius: 4, border: '1px solid rgba(255,255,255,.15)',
                    background: 'none', color: 'rgba(255,255,255,.78)', cursor: 'pointer' }}>Host this lab's</button>
                <button onClick={() => setShowShareForm(true)} disabled={shareBusy}
                  style={{ flex: 1, fontSize: 10, padding: '5px 0', borderRadius: 4, border: '1px solid rgba(255,255,255,.15)',
                    background: 'none', color: 'rgba(255,255,255,.78)', cursor: 'pointer' }}>Connect to a host</button>
              </div>
            )
          ) : shareStatus.role === 'host' ? (
            <div style={{ marginTop: 6, fontSize: 10, color: 'rgba(255,255,255,.7)', lineHeight: 1.6 }}>
              <div>Hosting — give labmates this address and token:</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                <code style={{ background: 'rgba(255,255,255,.08)', padding: '2px 5px', borderRadius: 3, fontSize: 10, flex: 1, wordBreak: 'break-all' }}>
                  http://{shareStatus.ip}:8080
                </code>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                <code style={{ background: 'rgba(255,255,255,.08)', padding: '2px 5px', borderRadius: 3, fontSize: 10, flex: 1, wordBreak: 'break-all' }}>
                  {shareStatus.token}
                </code>
                <button onClick={() => navigator.clipboard?.writeText(shareStatus.token)} title="Copy token"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.7)', display: 'flex' }}>
                  <Copy size={11} />
                </button>
              </div>
              <button onClick={stopHosting} disabled={shareBusy}
                style={{ marginTop: 6, width: '100%', fontSize: 10, padding: '4px 0', borderRadius: 4,
                  border: '1px solid rgba(255,255,255,.15)', background: 'none', color: 'rgba(255,255,255,.78)', cursor: 'pointer' }}>
                Stop hosting
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 6, fontSize: 10, color: 'rgba(255,255,255,.7)' }}>
              <div>Connected to {shareStatus.remote?.url}</div>
              <button onClick={disconnectShare} disabled={shareBusy}
                style={{ marginTop: 6, width: '100%', fontSize: 10, padding: '4px 0', borderRadius: 4,
                  border: '1px solid rgba(255,255,255,.15)', background: 'none', color: 'rgba(255,255,255,.78)', cursor: 'pointer' }}>
                Disconnect
              </button>
            </div>
          )}
        </div>

        {/* Storage path at bottom */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,.08)', padding: '8px 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: 10, color: 'rgba(255,255,255,.58)', cursor: 'pointer' }}
              onClick={() => setShowInfo(s => !s)}>⋯ Storage &amp; files</span>
          </div>
          {showInfo && (
            <div style={{ marginTop: 5, fontSize: 10, color: 'rgba(255,255,255,.68)', fontFamily: 'var(--mono)', padding: '5px 7px', background: 'rgba(255,255,255,.06)', borderRadius: 4, wordBreak: 'break-all', lineHeight: 1.5, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Folder size={11} /> {dataDir || '—'}
            </div>
          )}
        </div>
      </aside>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">{editId ? 'Edit project' : 'New project'}</span>
              <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={() => setShowModal(false)}><X size={14} /></button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Project name *</label>
                <input autoFocus value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} onKeyDown={e => e.key === 'Enter' && save()} />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} />
              </div>
              <div className="form-group">
                <label>Investigators <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>(optional)</span></label>
                <input value={form.investigators} onChange={e => setForm(f => ({ ...f, investigators: e.target.value }))}
                  placeholder="e.g. Lukas, Andy, Serhat" />
              </div>
              <div className="form-group">
                <label>Notion page ID <span style={{ fontWeight: 400, color: 'var(--text4)', textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>(optional)</span></label>
                <input className="input-mono" value={form.notion_page_id} onChange={e => setForm(f => ({ ...f, notion_page_id: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Color</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {PROJECT_COLORS.map(c => (
                    <button type="button" key={c} aria-label={`Color ${c}`} aria-pressed={form.color === c} onClick={() => setForm(f => ({ ...f, color: c }))}
                      style={{ width: 26, height: 26, borderRadius: '50%', background: c, cursor: 'pointer', border: 'none', padding: 0, outline: form.color === c ? `3px solid ${c}` : '3px solid transparent', outlineOffset: 2 }} />
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              {editId && <button className="btn btn-danger btn-sm" style={{ marginRight: 'auto' }} onClick={() => { remove(editId); setShowModal(false) }}>Delete</button>}
              <button className="btn" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={save} disabled={saving || !form.name.trim()}>
                {saving ? <span className="spinner" /> : null}{editId ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}