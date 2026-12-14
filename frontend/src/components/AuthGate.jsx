import { useState, useEffect, useRef } from 'react'
import { Save, Search, Users, RefreshCw, FileText, Key, Lock, Folder, Check, X } from 'lucide-react'
import { getSetupStatus, scanForDbs, getUsers, loginUser, registerUser } from '../utils/api.js'
import logoIcon from '../assets/labook-icon.png'
import { getAllDisciplines, setDisciplines, saveCustomPack, exportPack } from '../disciplines/index.js'

function Logo({ onHelp }) {
  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:24 }}>
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        <img src={logoIcon} alt="" width="64" height="64" style={{ borderRadius:12, flexShrink:0, border:'1px solid rgba(255,255,255,.3)' }} />
        <div>
          <div style={{ fontSize:30, fontWeight:700, color:'#fff', lineHeight:1.1 }}>LaBook</div>
          <div style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginTop:3 }}>Lab notebook</div>
        </div>
      </div>
      {onHelp && (
        <button onClick={onHelp} style={{ padding:'5px 10px', background:'rgba(255,255,255,.08)',
          border:'1px solid rgba(255,255,255,.12)', borderRadius:6,
          color:'rgba(255,255,255,.5)', fontSize:11, cursor:'pointer' }}>
          ? Help
        </button>
      )}
    </div>
  )
}

function StepDots({ total, current }) {
  return (
    <div style={{ display:'flex', gap:5, justifyContent:'center', marginBottom:22 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} style={{
          width: i === current ? 18 : 6, height:6, borderRadius:3,
          background: i === current ? '#1d4ed8' : i < current ? '#93c5fd' : 'rgba(255,255,255,.15)',
          transition:'all .2s',
        }} />
      ))}
    </div>
  )
}

function InfoBox({ items }) {
  return (
    <div style={{ background:'rgba(29,78,216,.15)', border:'1px solid rgba(29,78,216,.3)',
      borderRadius:8, padding:'10px 14px', marginBottom:16 }}>
      {items.map((item, i) => (
        <div key={i} style={{ display:'flex', gap:8, fontSize:12, color:'#93c5fd',
          lineHeight:1.55, marginBottom: i < items.length-1 ? 5 : 0 }}>
          <span style={{ flexShrink:0, display:'flex' }}><item.icon size={14} /></span>
          <span>{item.text}</span>
        </div>
      ))}
    </div>
  )
}

function DarkInput({ value, onChange, onKeyDown, placeholder, mono, autoFocus, type }) {
  return (
    <input type={type||'text'} autoFocus={autoFocus} value={value}
      onChange={onChange} onKeyDown={onKeyDown} placeholder={placeholder}
      style={{ width:'100%', padding:'11px 13px', fontSize:13,
        background:'rgba(255,255,255,.06)', border:'1px solid rgba(255,255,255,.12)',
        borderRadius:7, color:'#f1f5f9', fontFamily: mono ? 'monospace' : 'inherit',
        outline:'none' }} />
  )
}

function DarkLabel({ children }) {
  return (
    <div style={{ fontSize:10, fontWeight:500, color:'rgba(255,255,255,.65)',
      textTransform:'uppercase', letterSpacing:'.5px', marginBottom:6 }}>
      {children}
    </div>
  )
}

function DisciplinePicker({ value, onChange }) {
  const fileRef = useRef()
  const packs = Object.values(getAllDisciplines())

  const toggle = (id) => {
    const next = value.includes(id) ? value.filter(x => x !== id) : [...value, id]
    if (next.length) onChange(next)
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const pack = JSON.parse(await file.text())
      saveCustomPack(pack)
      onChange([...value, pack.id])
    } catch (err) { alert('Invalid pack file: ' + err.message) }
  }

  return (
    <div style={{ marginBottom:12 }}>
      <DarkLabel>Field of work <span style={{ fontWeight:400, textTransform:'none', letterSpacing:0 }}>(select one or more)</span></DarkLabel>
      <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
        {packs.map(d => (
          <div key={d.id} onClick={() => toggle(d.id)}
            style={{ flex:'1 1 auto', minWidth:100, padding:'8px 10px', borderRadius:7, cursor:'pointer',
              border:`1px solid ${value.includes(d.id) ? 'rgba(29,78,216,.6)' : 'rgba(255,255,255,.1)'}`,
              background: value.includes(d.id) ? 'rgba(29,78,216,.2)' : 'rgba(255,255,255,.04)',
              fontSize:12, color: value.includes(d.id) ? '#fff' : 'rgba(255,255,255,.5)', textAlign:'center' }}>
            {value.includes(d.id) && <Check size={11} style={{verticalAlign:'-1px', marginRight:3}} />}{d.label}
          </div>
        ))}
      </div>
      <div style={{ display:'flex', gap:10, marginTop:6 }}>
        <button type="button" onClick={() => fileRef.current?.click()}
          style={{ background:'none', border:'none', fontSize:11, color:'rgba(255,255,255,.65)', cursor:'pointer', padding:0 }}>
          + Import pack (.json)
        </button>
        <input ref={fileRef} type="file" accept=".json" style={{ display:'none' }} onChange={handleImport} />
        {value.length === 1 && (
          <button type="button" onClick={() => exportPack(getAllDisciplines()[value[0]])}
            style={{ background:'none', border:'none', fontSize:11, color:'rgba(255,255,255,.65)', cursor:'pointer', padding:0 }}>
            ⤓ Export "{getAllDisciplines()[value[0]]?.label}"
          </button>
        )}
      </div>
    </div>
  )
}

export function FolderPicker({ start, onPick, onClose, mode = 'folder' }) {  // mode 'file': click a .db to pick it
  const [info, setInfo] = useState(null)
  const [err, setErr] = useState('')
  const [newName, setNewName] = useState('')
  const [typed, setTyped] = useState(null)
  const call = async (url, opts) => {
    const r = await fetch(url, opts)
    const j = await r.json().catch(() => null)
    if (!j) throw new Error('LaBook backend not reachable. Restart LaBook and try again.')
    if (!r.ok) throw new Error(j.detail || 'Failed')
    return j
  }
  const go = (p) => call('/api/setup/browse?path=' + encodeURIComponent(p || ''))
    .then(i => { setInfo(i); setErr('') }).catch(e => setErr(e.message))
  useEffect(() => { go(start) }, [])
  const mkdir = async () => {
    try {
      const r = await call('/api/setup/mkdir', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ path: info.path, name: newName }) })
      setNewName(''); go(r.path)
    } catch (e) { setErr(e.message) }
  }
  const row = { padding:'7px 10px', fontSize:12, color:'rgba(255,255,255,.7)', cursor:'pointer', borderRadius:6 }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', display:'flex',
      alignItems:'center', justifyContent:'center', zIndex:400 }} onClick={onClose}>
      <div style={{ background:'#0f172a', border:'1px solid rgba(255,255,255,.1)', borderRadius:12,
        width:420, maxHeight:'80vh', display:'flex', flexDirection:'column', padding:18 }} onClick={e => e.stopPropagation()}>
        <div style={{ fontSize:13, fontWeight:600, color:'#fff', marginBottom:4 }}>
          {mode === 'file' ? 'Select a database (.db file)' : 'Select a folder'}
        </div>
        <div style={{ display:'flex', gap:5, flexWrap:'wrap', marginBottom:8 }}>
          {info?.places.map(pl => (
            <button key={pl.path} onClick={() => go(pl.path)} title={pl.path}
              style={{ padding:'3px 8px', fontSize:11, borderRadius:12, cursor:'pointer',
                background: info.path === pl.path ? 'rgba(29,78,216,.35)' : 'rgba(255,255,255,.06)',
                border:'1px solid rgba(255,255,255,.12)', color:'rgba(255,255,255,.7)' }}>{pl.name}</button>
          ))}
        </div>
        <input value={typed ?? info?.path ?? ''} onChange={e => setTyped(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { go(typed); setTyped(null) } }}
          onBlur={() => setTyped(null)} spellCheck={false} title="Type or paste a path and press Enter"
          style={{ width:'100%', boxSizing:'border-box', marginBottom:8, padding:'6px 8px', fontSize:11, fontFamily:'monospace',
            background:'rgba(255,255,255,.06)', border:'1px solid rgba(255,255,255,.12)', borderRadius:6, color:'#f1f5f9', outline:'none' }} />
        <div style={{ overflowY:'auto', flex:1, minHeight:120 }}>
          {info?.parent && <div style={row} onClick={() => go(info.parent)}>.. (up)</div>}
          {info?.dirs.map(d => <div key={d} style={row} onClick={() => go(info.path + '/' + d)}>{d}/</div>)}
          {info?.dbs.map(d => mode === 'file'
            ? <div key={d} style={{ ...row, color:'#86efac', fontWeight:600 }} onClick={() => onPick(info.path, d)}>{d}</div>
            : <div key={d} style={{ ...row, cursor:'default', color:'#86efac' }}>{d}</div>)}
          {info && !info.dirs.length && !info.dbs.length && (
            <div style={{ ...row, cursor:'default', color:'rgba(255,255,255,.65)' }}>Empty folder</div>
          )}
        </div>
        {mode !== 'file' && <div style={{ display:'flex', gap:6, marginTop:10 }}>
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="New folder name"
            onKeyDown={e => e.key === 'Enter' && newName.trim() && mkdir()}
            style={{ flex:1, padding:'8px 10px', fontSize:12, background:'rgba(255,255,255,.06)',
              border:'1px solid rgba(255,255,255,.12)', borderRadius:6, color:'#f1f5f9', outline:'none' }} />
          <button onClick={mkdir} disabled={!newName.trim()}
            style={{ padding:'0 12px', background:'rgba(255,255,255,.08)', border:'1px solid rgba(255,255,255,.12)',
              borderRadius:6, color:'rgba(255,255,255,.6)', fontSize:12, cursor:'pointer' }}>Create</button>
        </div>}
        {err && <p style={{ fontSize:12, color:'#f87171', margin:'8px 0 0' }}>{err}</p>}
        <div style={{ display:'flex', gap:8, marginTop:12 }}>
          {mode !== 'file' && <button onClick={() => info && onPick(info.path)} disabled={!info}
            style={{ flex:1, padding:'10px', background:'#1d4ed8', border:'none', borderRadius:8,
              color:'#fff', fontSize:13, fontWeight:500, cursor:'pointer' }}>Use this folder</button>}
          {mode === 'file' && <div style={{ flex:1, alignSelf:'center', fontSize:11, color:'rgba(255,255,255,.65)' }}>
            Open folders until you see your .db file, then click it.</div>}
          <button onClick={onClose}
            style={{ padding:'10px 14px', background:'rgba(255,255,255,.06)', border:'1px solid rgba(255,255,255,.1)',
              borderRadius:8, color:'rgba(255,255,255,.5)', fontSize:12, cursor:'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

function PathField({ value, onChange, onKeyDown, placeholder }) {
  const [picking, setPicking] = useState(false)
  return (
    <div style={{ display:'flex', gap:6 }}>
      {picking && <FolderPicker start={value} onClose={() => setPicking(false)}
        onPick={p => { onChange({ target: { value: p } }); setPicking(false) }} />}
      <input value={value} onChange={onChange} onKeyDown={onKeyDown}
        placeholder={placeholder || '~/Documents/LaBook-Data'}
        style={{ flex:1, padding:'11px 13px', fontSize:12,
          background:'rgba(255,255,255,.06)', border:'1px solid rgba(255,255,255,.12)',
          borderRadius:7, color:'#f1f5f9', fontFamily:'monospace', outline:'none' }} />
      <button
        onClick={() => setPicking(true)}
        style={{ padding:'0 14px', background:'rgba(255,255,255,.08)',
          border:'1px solid rgba(255,255,255,.12)', borderRadius:7,
          color:'rgba(255,255,255,.6)', fontSize:12, cursor:'pointer',
          display:'flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}>
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
          <rect x="1" y="4" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.3"/>
          <path d="M1 7h14M5 4V2.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5V4" stroke="currentColor" strokeWidth="1.3"/>
        </svg>
        Browse
      </button>
    </div>
  )
}

// ── Help Modal ────────────────────────────────────────────────────────────────
export function HelpModal({ onClose }) {
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const sections = [
    { icon: Save, title:'Local data', text:'All data stays on your machine. LaBook creates a .db file per user in the folder you choose — e.g. Lukas.db.' },
    { icon: Search, title:'Find existing databases', text:'On the login screen, click "+ Open another database" and pick the .db file. It is added to the login list.' },
    { icon: Users, title:'Multiple users', text:'Each user has their own database. Users on the same machine share a folder; users on different machines each have their own copy.' },
    { icon: RefreshCw, title:'Multi-machine sync', text:'Copy your .db file to the other machine via scp or a shared folder. Use "Import .db" inside an experiment to merge activities.' },
    { icon: FileText, title:'Protocols', text:'Upload .md files for interactive protocols (checklist, pre-fill fields) or .pdf files as reference documents.' },
    { icon: Key, title:'PIN', text:'PIN is optional. Skip it if only you use this machine. If set, it is required to log in.' },
  ]
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:300 }}
      onClick={onClose}>
      <div style={{ background:'#0f172a', border:'1px solid rgba(255,255,255,.1)',
        borderRadius:16, width:420, maxHeight:'85vh', overflowY:'auto', padding:28 }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
          <div style={{ fontSize:16, fontWeight:600, color:'#fff' }}>LaBook — Help</div>
          <button onClick={onClose} aria-label="Close" style={{ background:'none', border:'none',
            fontSize:18, cursor:'pointer', color:'rgba(255,255,255,.65)', display:'flex' }}><X size={16} /></button>
        </div>
        {sections.map((s, i) => (
          <div key={i} style={{ marginBottom:16, paddingBottom:16,
            borderBottom: i < sections.length-1 ? '1px solid rgba(255,255,255,.06)' : 'none' }}>
            <div style={{ display:'flex', gap:8, alignItems:'baseline', marginBottom:4 }}>
              <span style={{ fontSize:14, display:'flex' }}><s.icon size={14} /></span>
              <span style={{ fontSize:13, fontWeight:600, color:'#f1f5f9' }}>{s.title}</span>
            </div>
            <div style={{ fontSize:12, color:'rgba(255,255,255,.5)', lineHeight:1.65, paddingLeft:22 }}>
              {s.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Step 1: Choose folder ─────────────────────────────────────────────────────
function SetupStep({ onDone }) {
  const [mode, setMode] = useState(null)  // null = choose, 'new' = pick a folder for a new database
  const [dir, setDir] = useState('~/Documents/LaBook-Data')
  const [picking, setPicking] = useState(false)
  const [err, setErr] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  const openDb = async (folder, file) => {
    setPicking(false); setErr('')
    try {
      const res = await scanForDbs(folder)
      const db = (res.databases || []).find(d => d.username === file.replace(/\.db$/, '') && d.confirmed)
      if (!db) return setErr(`${file} is not a LaBook database.`)
      onDone(folder, [db])
    } catch { setErr('Could not read this folder.') }
  }

  const card = { display:'block', width:'100%', textAlign:'left', padding:'14px 16px', marginBottom:10,
    background:'rgba(255,255,255,.05)', border:'1px solid rgba(255,255,255,.12)', borderRadius:10, cursor:'pointer' }

  return (
    <div className="auth-shell">
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      {picking && <FolderPicker mode="file" start="" onClose={() => setPicking(false)} onPick={openDb} />}
      <div style={{ background:'#0f172a', borderRadius:16, padding:28, width:440 }}>
        <Logo onHelp={() => setShowHelp(true)} />
        {mode === null ? (
          <>
            <div style={{ fontSize:15, fontWeight:600, color:'#fff', marginBottom:14 }}>Welcome to LaBook</div>
            <button style={card} onClick={() => setPicking(true)}>
              <div style={{ fontSize:14, fontWeight:600, color:'#fff' }}>Open an existing database</div>
              <div style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginTop:3 }}>Pick your Lukas.db, Andy.db or Serhat.db.</div>
            </button>
            <button style={card} onClick={() => setMode('new')}>
              <div style={{ fontSize:14, fontWeight:600, color:'#fff' }}>Create a new database</div>
              <div style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginTop:3 }}>Start fresh. Everything stays on this computer.</div>
            </button>
            {err && <p style={{ fontSize:12, color:'#f87171', marginTop:8 }}>{err}</p>}
          </>
        ) : (
          <>
            <div style={{ fontSize:15, fontWeight:600, color:'#fff', marginBottom:6 }}>Where should the database be stored?</div>
            <p style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginBottom:14, lineHeight:1.6 }}>
              The folder is created if it does not exist.
            </p>
            <div style={{ marginBottom:12 }}>
              <DarkLabel>Folder</DarkLabel>
              <PathField value={dir} onChange={e => setDir(e.target.value)} onKeyDown={e => e.key === 'Enter' && dir.trim() && onDone(dir.trim(), [])} />
            </div>
            <button onClick={() => onDone(dir.trim(), [])} disabled={!dir.trim()}
              style={{ width:'100%', padding:'11px', background: dir.trim() ? '#1d4ed8' : 'rgba(255,255,255,.06)',
                border:'none', borderRadius:8, color: dir.trim() ? '#fff' : 'rgba(255,255,255,.3)',
                fontSize:13, fontWeight:500, cursor: dir.trim() ? 'pointer' : 'default' }}>
              Continue
            </button>
            <button style={{ marginTop:8, background:'none', border:'none', fontSize:12,
              color:'rgba(255,255,255,.65)', cursor:'pointer', width:'100%' }} onClick={() => setMode(null)}>
              ← Back
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ── Step 2: Create account ────────────────────────────────────────────────────
function FirstUserStep({ dataDir, onLogin }) {
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [usePin, setUsePin] = useState(false)
  const [disciplines, setDisciplinesChoice] = useState(['structural-biology'])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  const register = async () => {
    if (!name.trim()) return
    if (usePin && pin !== pin2) { setErr('PINs do not match'); return }
    setLoading(true); setErr('')
    try {
      const user = await registerUser(name.trim(), usePin ? pin : '', dataDir)
      setDisciplines(name.trim(), disciplines)
      onLogin(user)
    }
    catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }

  return (
    <div className="auth-shell">
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      <div style={{ background:'#0f172a', borderRadius:16, padding:28, width:440 }}>
        <Logo onHelp={() => setShowHelp(true)} />
        <StepDots total={2} current={1} />
        <div style={{ fontSize:15, fontWeight:600, color:'#fff', marginBottom:6 }}>
          Create your account
        </div>
        <p style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginBottom:14, lineHeight:1.6 }}>
          Your database will be saved as <code style={{ color:'#93c5fd' }}>[name].db</code> in the folder you chose.
        </p>
        <InfoBox items={[
          { icon: Folder, text: `Data folder: ${dataDir}` },
          { icon: Key, text:'PIN is optional — skip if only you use this machine.' },
          { icon: Users, text:'More users can be added anytime from the login screen.' },
        ]} />

        <div style={{ marginBottom:12 }}>
          <DarkLabel>Your name</DarkLabel>
          <DarkInput autoFocus value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !usePin && register()}
            placeholder="e.g. Lukas" />
          {name.trim() && (
            <div style={{ fontSize:10, color:'rgba(255,255,255,.65)', marginTop:5 }}>
              Database file: {name.trim()}.db
            </div>
          )}
        </div>

        <DisciplinePicker value={disciplines} onChange={setDisciplinesChoice} />

        <div style={{ display:'flex', alignItems:'center', gap:8, margin:'10px 0 8px' }}>
          <input type="checkbox" id="use-pin" checked={usePin}
            onChange={e => setUsePin(e.target.checked)}
            style={{ width:14, height:14, cursor:'pointer', accentColor:'#1d4ed8' }} />
          <label htmlFor="use-pin" style={{ fontSize:12, color:'rgba(255,255,255,.5)', cursor:'pointer' }}>
            Protect with PIN <span style={{ color:'rgba(255,255,255,.65)' }}>(optional)</span>
          </label>
        </div>

        {usePin && (
          <>
            <div style={{ marginBottom:8 }}>
              <DarkLabel>PIN</DarkLabel>
              <DarkInput type="password" value={pin} onChange={e => setPin(e.target.value)} />
            </div>
            <div style={{ marginBottom:8 }}>
              <DarkLabel>Confirm PIN</DarkLabel>
              <DarkInput type="password" value={pin2} onChange={e => setPin2(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && register()} />
            </div>
          </>
        )}

        {err && <p style={{ fontSize:12, color:'#f87171', marginBottom:8 }}>{err}</p>}

        <button onClick={register} disabled={loading || !name.trim()}
          style={{ width:'100%', padding:'11px', marginTop:4,
            background: name.trim() ? '#1d4ed8' : 'rgba(255,255,255,.06)',
            border:'none', borderRadius:8,
            color: name.trim() ? '#fff' : 'rgba(255,255,255,.3)',
            fontSize:13, fontWeight:500, cursor: name.trim() ? 'pointer' : 'default' }}>
          {loading ? 'Creating...' : 'Create account & open LaBook'}
        </button>
        <button style={{ marginTop:8, background:'none', border:'none', fontSize:12,
          color:'rgba(255,255,255,.65)', cursor:'pointer', width:'100%' }}
          onClick={() => window.location.reload()}>
          ← Back
        </button>
      </div>
    </div>
  )
}

// ── Login screen ──────────────────────────────────────────────────────────────
function LoginStep({ onLogin }) {
  const [users, setUsers] = useState([])
  const [tab, setTab] = useState('login')
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [usePin, setUsePin] = useState(false)
  const [newPin, setNewPin] = useState('')
  const [disciplines, setDisciplinesChoice] = useState(['structural-biology'])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [newDir, setNewDir] = useState('')
  const [picking, setPicking] = useState(false)

  useEffect(() => { getUsers().then(setUsers).catch(() => {}) }, [])

  const openDb = async (folder, file) => {
    setPicking(false); setErr('')
    try {
      const res = await scanForDbs(folder)
      const db = (res.databases || []).find(d => d.username === file.replace(/\.db$/, '') && d.confirmed)
      if (!db) return setErr(`${file} is not a LaBook database.`)
      const r = await fetch('/api/auth/register', {
        method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ name: db.username, pin:'', data_dir: folder })
      })
      if (!r.ok) return setErr((await r.json().catch(() => ({}))).detail || 'Could not open this database')
      setUsers(await getUsers())
    } catch { setErr('Could not open this database') }
  }

  const login = async (userName) => {
    const target = userName || selected
    if (!target) return
    const u = users.find(u => u.name === target)
    if (!u?.has_pin) {
      setLoading(true); setErr('')
      try { onLogin(await loginUser(target, '')) }
      catch (e) { setErr(e.message) }
      finally { setLoading(false) }
      return
    }
    setSelected(target)
  }

  const loginWithPin = async () => {
    setLoading(true); setErr('')
    try { onLogin(await loginUser(selected, pin)) }
    catch (e) { setErr(/Too many wrong PINs[^"]*/.exec(e.message)?.[0] || 'Wrong PIN') }
    finally { setLoading(false) }
  }

  const register = async () => {
    if (!name.trim()) return
    const dataDir = newDir.trim() || users[0]?.data_dir || ''
    setLoading(true); setErr('')
    try {
      const user = await registerUser(name.trim(), usePin ? newPin : '', dataDir)
      setDisciplines(name.trim(), disciplines)
      onLogin(user)
    }
    catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }

  return (
    <div className="auth-shell">
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      <div style={{ background:'#0f172a', borderRadius:16, padding:28, width:400 }}>
        <Logo onHelp={() => setShowHelp(true)} />

        {users.length > 0 && (
          <div style={{ display:'flex', background:'rgba(255,255,255,.06)',
            borderRadius:8, overflow:'hidden', marginBottom:18 }}>
            {['login','register'].map(t => (
              <button key={t} onClick={() => { setTab(t); setSelected(''); setPin(''); setErr('') }}
                style={{ flex:1, padding:'8px', fontSize:13, border:'none', cursor:'pointer',
                  background: tab===t ? 'rgba(255,255,255,.12)' : 'transparent',
                  color: tab===t ? '#fff' : 'rgba(255,255,255,.4)' }}>
                {t === 'login' ? 'Sign in' : 'New user'}
              </button>
            ))}
          </div>
        )}

        {tab === 'login' && (
          <>
            <p style={{ fontSize:12, color:'rgba(255,255,255,.65)', marginBottom:12 }}>Select your profile</p>
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              {users.map(u => (
                <div key={u.name}
                  onClick={() => !u.missing && login(u.name)}
                  style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px',
                    borderRadius:8, cursor: u.missing ? 'default' : 'pointer', opacity: u.missing ? .55 : 1,
                    border:`1px solid ${selected===u.name ? 'rgba(29,78,216,.6)' : 'rgba(255,255,255,.08)'}`,
                    background: selected===u.name ? 'rgba(29,78,216,.2)' : 'rgba(255,255,255,.04)' }}>
                  <div style={{ width:34, height:34, borderRadius:'50%', background:'#1d4ed8',
                    color:'#fff', display:'flex', alignItems:'center', justifyContent:'center',
                    fontSize:11, fontWeight:600, flexShrink:0 }}>
                    {u.name.slice(0,2).toUpperCase()}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:500, color:'#f1f5f9' }}>{u.name}</div>
                    {u.data_dir && (
                      <div style={{ fontSize:10, color:'rgba(255,255,255,.65)', fontFamily:'monospace',
                        marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:220 }}>
                        {u.data_dir}
                      </div>
                    )}
                  </div>
                  {u.has_pin && <span style={{ fontSize:11, display:'flex' }}><Lock size={11} /></span>}
                  {u.missing && (
                    <>
                      <span style={{ fontSize:11, color:'#fca5a5', whiteSpace:'nowrap' }}>file not found</span>
                      <button title="Remove from list (the file is not touched)"
                        onClick={async () => { await fetch('/api/users/' + encodeURIComponent(u.name), { method:'DELETE' }); setUsers(await getUsers()) }}
                        style={{ background:'none', border:'none', color:'rgba(255,255,255,.5)', cursor:'pointer', display:'flex' }}>
                        <X size={13} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div style={{ height:1, background:'rgba(255,255,255,.06)', margin:'12px 0' }} />

            <button onClick={() => setPicking(true)}
              style={{ width:'100%', padding:'8px', fontSize:12, background:'transparent',
                border:'1px dashed rgba(255,255,255,.2)', borderRadius:7,
                color:'rgba(255,255,255,.65)', cursor:'pointer' }}>
              + Open another database
            </button>
            {picking && <FolderPicker mode="file" start="" onClose={() => setPicking(false)} onPick={openDb} />}

            {selected && users.find(u => u.name === selected)?.has_pin && (
              <div style={{ marginTop:12 }}>
                <DarkLabel>PIN</DarkLabel>
                <DarkInput type="password" value={pin} autoFocus
                  onChange={e => setPin(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && loginWithPin()} />
                <button onClick={loginWithPin} disabled={loading}
                  style={{ width:'100%', marginTop:8, padding:'11px', background:'#1d4ed8',
                    border:'none', borderRadius:8, color:'#fff', fontSize:13,
                    fontWeight:500, cursor:'pointer' }}>
                  Sign in
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'register' && (
          <>
            <div style={{ marginBottom:10 }}>
              <DarkLabel>Name</DarkLabel>
              <DarkInput autoFocus value={name} onChange={e => setName(e.target.value)} />
              {name.trim() && (
                <div style={{ fontSize:10, color:'rgba(255,255,255,.65)', marginTop:4 }}>
                  Database file: {name.trim()}.db
                </div>
              )}
            </div>
            <div style={{ marginBottom:10 }}>
              <DarkLabel>Data folder</DarkLabel>
              <PathField value={newDir} onChange={e => setNewDir(e.target.value)}
                placeholder={users[0]?.data_dir || '~/Documents/LaBook-Data'} />
              <div style={{ fontSize:10, color:'rgba(255,255,255,.65)', marginTop:4 }}>
                Leave empty to use the current folder. Use Browse → Create to make a new one.
              </div>
            </div>
            <DisciplinePicker value={disciplines} onChange={setDisciplinesChoice} />
            <div style={{ display:'flex', alignItems:'center', gap:8, margin:'8px 0' }}>
              <input type="checkbox" id="new-use-pin" checked={usePin}
                onChange={e => setUsePin(e.target.checked)}
                style={{ width:14, height:14, cursor:'pointer', accentColor:'#1d4ed8' }} />
              <label htmlFor="new-use-pin" style={{ fontSize:12, color:'rgba(255,255,255,.5)', cursor:'pointer' }}>
                Protect with PIN <span style={{ color:'rgba(255,255,255,.65)' }}>(optional)</span>
              </label>
            </div>
            {usePin && (
              <div style={{ marginBottom:8 }}>
                <DarkLabel>PIN</DarkLabel>
                <DarkInput type="password" value={newPin} onChange={e => setNewPin(e.target.value)} />
              </div>
            )}
            <button onClick={register} disabled={loading || !name.trim()}
              style={{ width:'100%', marginTop:10, padding:'11px',
                background: name.trim() ? '#1d4ed8' : 'rgba(255,255,255,.06)',
                border:'none', borderRadius:8,
                color: name.trim() ? '#fff' : 'rgba(255,255,255,.3)',
                fontSize:13, fontWeight:500, cursor: name.trim() ? 'pointer' : 'default' }}>
              Create account
            </button>
          </>
        )}

        {err && <p style={{ fontSize:12, color:'#f87171', marginTop:8 }}>{err}</p>}

        {window.location.port === '5174' && (
          <p style={{ fontSize:10, color:'rgba(255,255,255,.65)', marginTop:16, textAlign:'center', lineHeight:1.4 }}>
            Your browser may have warned about the certificate — that's expected on phone/LAN access. LaBook runs only on your local network; it is not reachable from the internet.
          </p>
        )}
      </div>
    </div>
  )
}

// ── Main AuthGate ─────────────────────────────────────────────────────────────
export function AuthGate({ onLogin }) {
  const [phase, setPhase] = useState('loading')
  const [dataDir, setDataDir] = useState('')

  useEffect(() => {
    getSetupStatus()
      .then(s => {
        setDataDir(s.data_dir || '')
        if (!s.configured) setPhase('setup')
        else if (!s.has_users) setPhase('first-user')
        else setPhase('login')
      })
      .catch(() => setPhase('setup'))
  }, [])

  if (phase === 'loading') return (
    <div className="auth-shell">
      <div style={{ fontSize:13, color:'rgba(255,255,255,.65)' }}>Loading...</div>
    </div>
  )

  if (phase === 'setup') return (
    <SetupStep onDone={(dir, found) => {
      setDataDir(dir)
      found.forEach(db => {
        fetch('/api/auth/register', {
          method:'POST', headers:{ 'Content-Type':'application/json' },
          body: JSON.stringify({ name: db.username, pin:'', data_dir: dir })
        }).catch(() => {})
      })
      setTimeout(() => setPhase(found.length > 0 ? 'login' : 'first-user'), 300)
    }} />
  )

  if (phase === 'first-user') return (
    <FirstUserStep dataDir={dataDir} onLogin={onLogin} />
  )

  return <LoginStep onLogin={onLogin} />
}