import { useState, useEffect, useCallback } from 'react'
import { Folder, Menu, ChevronDown } from 'lucide-react'
import { AuthGate } from './components/AuthGate.jsx'
import { Sidebar } from './components/Sidebar.jsx'
import { EntryPanel } from './components/EntryPanel.jsx'
import { EditorMain } from './components/EditorMain.jsx'
import { EntryEditorModal } from './components/EntryEditorModal.jsx'
import { isPhone } from './components/TabNav.jsx'
import { TourOverlay } from './components/TourOverlay.jsx'
import { TourHub } from './components/TourHub.jsx'
import { TutorialModal } from './components/TutorialModal.jsx'
import { VaultBrowser } from './components/VaultBrowser.jsx'
import { HelpModal } from './components/AuthGate.jsx'
import { ToastContainer, useToast } from './hooks/useToast.jsx'
import { getProjects, getEntries, createEntry, getPapers, getProtocols, getPlanned } from './utils/api.js'

// The backend scopes id lookups to this user (ids restart at 1 in every user DB); a cookie also covers <a href>/<img> requests.
const setUserCookie = name => {
  document.cookie = name ? `lb_user=${encodeURIComponent(name)}; path=/; SameSite=Lax` : 'lb_user=; path=/; max-age=0'
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const u = JSON.parse(sessionStorage.getItem('labook_user'))
      if (u && u.name && typeof u.name === 'string' && isNaN(Number(u.name))) { setUserCookie(u.name); return u }
      sessionStorage.removeItem('labook_user')
      return null
    } catch { return null }
  })

  const [dataDir, setDataDir] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('labook_user'))?.data_dir || '' } catch { return '' }
  })
  const [showVault, setShowVault] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showTutorial, setShowTutorial] = useState(false)
  const [showTour, setShowTour] = useState(false)
  const [showHub, setShowHub] = useState(false)
  const [tourKey, setTourKey] = useState('start')
  const [mobileDrawer, setMobileDrawer] = useState(null) // null | 'sidebar' | 'entries'

  const [projects, setProjects] = useState([])
  const [activeProject, setActiveProject] = useState(null)
  const [activeTab, setActiveTab] = useState('experiments')  // experiments | protocols

  const [entries, setEntries] = useState([])
  const [papers, setPapers] = useState([])
  const [protocols, setProtocols] = useState([])
  const [planned, setPlanned] = useState([])
  const [activeEntry, setActiveEntry] = useState(null)
  const [showNew, setShowNew] = useState(false)
  const [pendingActivity, setPendingActivity] = useState(null)
  const { toasts, toast } = useToast()

  // Escape closes the topmost modal (every overlay closes on a backdrop click; dialogs with useDialog handle it themselves first).
  useEffect(() => {
    const h = e => { if (e.key !== 'Escape') return
      const top = [...document.querySelectorAll('.modal-overlay')].pop()
      // a stacked dialog sits inside the one below: its own close button keeps the click from reaching the outer overlay
      const x = top?.querySelector('.modal-header button, button[aria-label="Close"]')
      if (x) x.click(); else top?.click() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])
  // First start per user: show the short tour once.
  useEffect(() => {
    if (!user) return
    if (isPhone()) return // no tour on the phone
    try { if (!localStorage.getItem(`labook_tour_${user.name}`)) { setTourKey('start'); setShowTour(true) } } catch { /* storage blocked: skip */ }
  }, [user])
  const closeTour = () => {
    setShowTour(false)
    try { localStorage.setItem(`labook_tour_${user.name}`, '1') } catch { /* ignore */ }
  }

  const handleLogin = (u) => {
    sessionStorage.setItem('labook_user', JSON.stringify(u))
    setUserCookie(u.name)
    setUser(u)
    setDataDir(u.data_dir || '')
  }

  const handleLogout = () => {
    sessionStorage.removeItem('labook_user')
    setUserCookie(null)
    setUser(null); setProjects([]); setActiveProject(null)
    setEntries([]); setPapers([]); setProtocols([]); setPlanned([]); setActiveEntry(null)
  }

  const loadProjects = useCallback(async (newProject = null) => {
    if (!user) return
    try {
      const data = await getProjects(user.name)
      setProjects(data)
      if (newProject) {
        // Find the newly created project in the list and select it
        const found = data.find(p => p.name === newProject.name) || data[0]
        setActiveProject(found)
        setActiveEntry(null)
      } else if (data.length > 0) {
        setActiveProject(p => p || data[0])
      }
    } catch { toast('Failed to load projects', 'error') }
  }, [user])

  const loadProtocols = useCallback(async () => {
    if (!user) return
    try { setProtocols(await getProtocols(user.name)) }
    catch { /* silent */ }
  }, [user])

  const loadData = useCallback(async () => {
    if (!activeProject) return
    try {
      const [e, p, pl] = await Promise.all([
        getEntries(activeProject.id),
        getPapers(activeProject.id),
        getPlanned(activeProject.id)
      ])
      setEntries(e)
      setPapers(p)
      setPlanned(pl)
      if (e.length > 0 && !activeEntry) setActiveEntry(e[0])
    } catch { toast('Failed to load project data', 'error') }
  }, [activeProject])

  useEffect(() => {
    if (user) { loadProjects(); loadProtocols() }
  }, [user])

  useEffect(() => { loadData() }, [activeProject])

  // Shared by the sidebar's "+" flow (via NewEntryModal, closes showNew) and
  // any inline "create a new experiment" shortcut elsewhere (e.g. Analysis) —
  // both need entries/activeEntry updated the same way, so this is the one
  // place that does it.
  const addEntry = async (form) => {
    const e = await createEntry(activeProject.id, form)
    setEntries(prev => [e, ...prev])
    setActiveEntry(e)
    return e
  }

  const createNew = async (form) => {
    try {
      const e = await addEntry(form)
      setShowNew(false)
      if (e.activities?.length) toast(`Experiment created with ${e.activities.length} planned activities`)
      else { setPendingActivity(e.id); toast('Experiment created: now add its first activity') }
    } catch (e) { toast(e.message, 'error') }
  }

  if (!user) return <AuthGate onLogin={handleLogin} />

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {mobileDrawer && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileDrawer(null)} />
      )}
      <div className={`sidebar-slot${mobileDrawer === 'sidebar' ? ' open' : ''}`}>
        <Sidebar
          user={user}
          projects={projects}
          activeProject={activeProject}
          dataDir={dataDir}
          onSelect={p => { setActiveProject(p); setActiveEntry(null); setMobileDrawer(null) }}
          onProjectsChange={() => loadProjects(true)}
          onLogout={handleLogout}
          onOpenHelp={() => setShowHelp(true)}
          onOpenTutorial={() => setShowHub(true)}
          toast={toast}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
        {/* Mobile strip: hamburger + project switcher */}
        <div className="mobile-topbar">
          <button className="mobile-topbar-btn" onClick={() => setMobileDrawer('sidebar')}>
            <Menu size={18} />
          </button>
          <button className="mobile-topbar-project" onClick={() => setMobileDrawer('entries')} disabled={!activeProject}>
            {activeProject ? activeProject.name : 'No project'}
            {activeProject && <ChevronDown size={14} />}
          </button>
        </div>

        {/* Topbar (desktop only — mobile gets Sign out/Help from the sidebar drawer instead) */}
        <div className="desktop-topbar" style={{
          height: 44, background: 'var(--surface)', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap',
          padding: '0 16px', gap: 10, flexShrink: 0
        }}>
          <button onClick={() => setShowVault(true)} title="Storage & files — where is everything saved?"
            disabled={!activeProject}
            style={{ background: 'none', border: 'none', cursor: activeProject ? 'pointer' : 'default',
              fontSize: 16, padding: '4px 6px', borderRadius: 5,
              color: activeProject ? 'var(--text4)' : 'var(--border)', display: 'flex' }}>
            <Folder size={16} />
          </button>
          <button onClick={() => setShowHub(true)}
            style={{ background: 'none', border: '1px solid var(--blue)', cursor: 'pointer',
              fontSize: 12, padding: '4px 10px', borderRadius: 5, color: 'var(--blue)',
              fontFamily: 'var(--font)', fontWeight: 500 }}>
            Tutorial
          </button>
          <button onClick={() => setShowHelp(true)}
            style={{ background: 'none', border: '1px solid var(--border)', cursor: 'pointer',
              fontSize: 12, padding: '4px 10px', borderRadius: 5, color: 'var(--text3)',
              fontFamily: 'var(--font)' }}>
            ? Help
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--blue)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 600, color: '#fff' }}>
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text2)' }}>{user.name}</span>
          </div>
          <button onClick={handleLogout}
            style={{ background: 'none', border: '1px solid var(--border)', cursor: 'pointer',
              fontSize: 12, padding: '4px 10px', borderRadius: 5, color: 'var(--text3)',
              fontFamily: 'var(--font)' }}>
            Sign out
          </button>
        </div>

        {/* Main content */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          <div className={`entries-slot${mobileDrawer === 'entries' ? ' open' : ''}`}>
            <EntryPanel
              project={activeProject}
              entries={entries}
              activeEntry={activeEntry}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onSelect={e => { setActiveEntry(e); setMobileDrawer(null) }}
              onNew={() => setShowNew(true)}
            />
          </div>
          <EditorMain
            user={user}
            entry={activeEntry}
            entries={entries}
            planned={planned}
            activeTab={activeTab}
            papers={papers}
            protocols={protocols}
            projectId={activeProject?.id}
            onEntryChange={u => {
              setActiveEntry(u)
              setEntries(prev => prev.map(e => e.id === u.id ? u : e))
            }}
            pendingActivity={pendingActivity}
            onPendingActivityHandled={() => setPendingActivity(null)}
            onEntryListUpdate={u => setEntries(prev => prev.map(e => e.id === u.id ? u : e))}
            onEntryDelete={id => {
              const r = entries.filter(e => e.id !== id)
              setEntries(r); setActiveEntry(r[0] || null)
            }}
            onPapersChange={loadData}
            onProtocolsChange={loadProtocols}
            onPlannedChange={loadData}
            onSelectEntry={setActiveEntry}
            onCreateEntry={addEntry}
            onNewExperiment={() => setShowNew(true)}
            onDuplicated={e => { setEntries(prev => [e, ...prev]); setActiveEntry(e) }}
            onOpenVault={() => setShowVault(true)}
            toast={toast}
          />
        </div>
      </div>

      {showNew && (
        <EntryEditorModal
          initial={null} papers={papers}
          onSave={createNew} onClose={() => setShowNew(false)}
        />
      )}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      {showTour && <TourOverlay key={tourKey} tour={tourKey} onClose={closeTour} onAllTours={() => setShowHub(true)} />}
      {showHub && <TourHub onClose={() => setShowHub(false)} onStart={k => { setShowHub(false); setTourKey(k); setShowTour(true) }} onFullTutorial={() => { setShowHub(false); setShowTutorial(true) }} />}
      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} onStartTour={k => { setShowTutorial(false); setTourKey(k); setShowTour(true) }} />}
      {showVault && activeProject && <VaultBrowser project={activeProject} entries={entries} dataDir={dataDir} toast={toast} onClose={() => setShowVault(false)} />}
      <ToastContainer toasts={toasts} />
    </div>
  )
}