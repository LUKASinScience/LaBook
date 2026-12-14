import { localDate } from '../utils/constants.js'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { Search, CalendarClock, TestTube, PackageX, Terminal, FileText, FlaskConical, ClipboardList, BookOpen, ExternalLink, Bot, Send, DatabaseBackup } from 'lucide-react'
import { getSamples, getOrderList, getInventory, getAiStatus, sendAiChat, getBackupStatus, saveBackup } from '../utils/api.js'
import { PendingActions } from './PendingActions.jsx'

const todayKey = () => localDate()

const GUIDES = [
  { name: 'ChopChopMF', url: 'https://lukasinscience.github.io/ChopChopMF/' },
  { name: 'ChimeraX-FigureStyle', url: 'https://lukasinscience.github.io/ChimeraX-FigureStyle/' },
  { name: 'AlphaFold-Guide', url: 'https://lukasinscience.github.io/AlphaFold-Guide/' },
  { name: 'RELION-Tree', url: 'https://lukasinscience.github.io/reliontree/' },
]

function Section({ icon, title, color, children, empty }) {
  return (
    <div className="card">
      <div className="card-header">
        <div className="card-header-left">
          <span style={{ display: 'flex', color }}>{icon}</span>
          {title}
        </div>
      </div>
      <div style={{ padding: empty ? 16 : '4px 0' }}>
        {empty ? <span style={{ fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>{empty}</span> : children}
      </div>
    </div>
  )
}

function Row({ onClick, children }) {
  return (
    <div onClick={onClick} style={{ padding: '7px 14px', fontSize: 12, cursor: onClick ? 'pointer' : 'default',
      borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}
      onMouseEnter={e => onClick && (e.currentTarget.style.background = 'var(--surface2)')}
      onMouseLeave={e => onClick && (e.currentTarget.style.background = 'transparent')}>
      {children}
    </div>
  )
}

function AskAssistantCard({ toast, onSwitchTab }) {
  const [status, setStatus] = useState(null)
  const [input, setInput] = useState('')
  const [reply, setReply] = useState('')
  const [asking, setAsking] = useState(false)
  const [pending, setPending] = useState([])

  useEffect(() => { getAiStatus().then(setStatus).catch(() => setStatus(null)) }, [])

  const ask = async () => {
    const text = input.trim()
    if (!text || asking) return
    setAsking(true)
    setReply('')
    setPending([])
    try {
      const result = await sendAiChat(text, [])
      setReply(result.reply)
      setPending(result.pending)
    } catch (e) { toast?.(e.message, 'error') }
    finally { setAsking(false) }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-header-left"><Bot size={15} color="var(--blue)" /> Ask the assistant</div>
      </div>
      <div style={{ padding: 14 }}>
        {status === null ? (
          <span style={{ fontSize: 12, color: 'var(--text4)' }}>Loading…</span>
        ) : !status.configured ? (
          <div style={{ fontSize: 12, color: 'var(--text4)' }}>
            Not set up yet. <a href="#" onClick={e => { e.preventDefault(); onSwitchTab?.('tools') }}
              style={{ color: 'var(--blue)' }}>Set it up under Tools → Assistant</a>.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') ask() }}
                placeholder="Ask about this project…" disabled={asking}
                style={{ flex: 1, padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 6 }} />
              <button className="btn btn-primary btn-sm" disabled={asking || !input.trim()} onClick={ask}>
                <Send size={13} />
              </button>
            </div>
            {reply && (
              <div style={{ marginTop: 10, fontSize: 13, color: 'var(--text2)', whiteSpace: 'pre-wrap' }}>{reply}</div>
            )}
            <PendingActions actions={pending} toast={toast} />
            <div style={{ marginTop: 8 }}>
              <a href="#" onClick={e => { e.preventDefault(); onSwitchTab?.('tools') }} style={{ fontSize: 11, color: 'var(--text4)' }}>
                Open full chat in Tools →
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const STEPS = ['Create an experiment', 'Add an activity (what you did)', 'Link a protocol']

function BackupRow({ toast }) {
  const [days, setDays] = useState(undefined) // undefined = loading, null = never
  const refresh = () => getBackupStatus().then(s => setDays(s.days_ago)).catch(() => setDays(undefined))
  useEffect(() => { refresh() }, [])
  const run = async () => {
    try { const { path } = await saveBackup(); toast?.(`Backup saved: ${path}`); refresh() }
    catch (e) { toast?.(e.message, 'error') }
  }
  const text = days === undefined ? 'Loading…' : days === null ? 'No backup yet' : days === 0 ? 'Last backup today' : `Last backup ${days} day${days === 1 ? '' : 's'} ago`
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: days > 7 || days === null ? 'var(--amber)' : 'var(--text3)' }}>
      <DatabaseBackup size={15} /> {text}
      <button className="btn btn-sm" onClick={run}>Back up now</button>
    </div>
  )
}

export function DashboardPanel({ entries, planned, protocols, projectId, user, toast, onSelectEntry, onSwitchTab, onNewExperiment }) {
  const [samples, setSamples] = useState([])
  const [orderList, setOrderList] = useState([])
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    if (!projectId) return
    try { setSamples(await getSamples(projectId)) } catch { /* silent */ }
    if (user?.name) {
      try { setOrderList(await getOrderList(user.name)) } catch { /* silent */ }
    }
  }, [projectId, user?.name])

  useEffect(() => { load() }, [load])

  const today = todayKey()
  const todaysPlanned = (planned || []).filter(p => p.planned_date === today && p.status !== 'done')
  const todaysPlannedActs = (entries || []).flatMap(e => (e.activities || [])
    .filter(a => a.status === 'planned' && (a.date || e.entry_date) === today)
    .map((a, i) => ({ key: `${e.id}-${i}`, type: a.type, entry: e })))
  const expiringSamples = samples.filter(s => {
    if (!s.expiry_date) return false
    const days = (new Date(s.expiry_date) - new Date()) / 86400000
    return days >= 0 && days <= 7
  })
  const missingMaterials = orderList.filter(o => o.missing && o.project_id === projectId)
  const recentJobs = (entries || [])
    .flatMap(e => (e.activities || [])
      .filter(a => a.type === 'Compute Job' || a.details?.Command)
      .map(a => ({ ...a, entry_id: e.id, entry_title: e.title })))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 5)

  const results = useMemo(() => {
    if (!search.trim()) return null
    const s = search.toLowerCase()
    return {
      entries: (entries || []).filter(e => e.title.toLowerCase().includes(s)).slice(0, 8),
      protocols: (protocols || []).filter(p => p.title.toLowerCase().includes(s)).slice(0, 8),
      samples: samples.filter(sm => sm.name.toLowerCase().includes(s) || (sm.storage_location || '').toLowerCase().includes(s)).slice(0, 8),
    }
  }, [search, entries, protocols, samples])

  const jumpToEntry = (entry) => { onSelectEntry?.(entry); onSwitchTab?.('experiment') }

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ position: 'relative' }}>
        <Search size={15} style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text4)' }} />
        <input value={search} onChange={e => setSearch(e.target.value)}
          aria-label="Search experiments, protocols, samples" placeholder="Search experiments, protocols, samples…"
          style={{ width: '100%', padding: '8px 10px 8px 32px', fontSize: 13, border: '1px solid var(--border)',
            borderRadius: 7, background: 'var(--surface)', outline: 'none' }} />
        {results && (
          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, marginTop: 4,
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
            boxShadow: '0 4px 16px rgba(0,0,0,.12)', maxHeight: 320, overflowY: 'auto' }}>
            {results.entries.length === 0 && results.protocols.length === 0 && results.samples.length === 0 && (
              <div style={{ padding: 14, fontSize: 12, color: 'var(--text4)' }}>No matches.</div>
            )}
            {results.entries.length > 0 && (
              <>
                <div style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>Experiments</div>
                {results.entries.map(e => (
                  <Row key={e.id} onClick={() => { jumpToEntry(e); setSearch('') }}>
                    <FlaskConical size={13} color="var(--blue)" /> {e.title}
                  </Row>
                ))}
              </>
            )}
            {results.protocols.length > 0 && (
              <>
                <div style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>Protocols</div>
                {results.protocols.map(p => (
                  <Row key={p.id} onClick={() => { onSwitchTab?.('protocols'); setSearch('') }}>
                    <FileText size={13} color="#7c3aed" /> {p.title}
                  </Row>
                ))}
              </>
            )}
            {results.samples.length > 0 && (
              <>
                <div style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>Samples</div>
                {results.samples.map(s => (
                  <Row key={s.id} onClick={() => { onSwitchTab?.('samples'); setSearch('') }}>
                    <TestTube size={13} color="#0369a1" /> {s.name}
                    {s.storage_location && <span style={{ color: 'var(--text4)', fontSize: 11 }}>· {s.storage_location}</span>}
                  </Row>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <BackupRow toast={toast} />

      {(entries || []).length === 0 ? (
        <div className="card">
          <div className="card-header"><div className="card-header-left"><FlaskConical size={15} color="var(--blue)" /> Get started</div></div>
          <ol style={{ margin: 0, padding: '14px 14px 14px 34px', fontSize: 13, color: 'var(--text2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {STEPS.map(t => <li key={t}>{t}</li>)}
          </ol>
          {onNewExperiment && <div style={{ padding: '0 14px 14px' }}><button className="btn btn-primary" onClick={onNewExperiment}>New experiment</button></div>}
        </div>
      ) : (<>
      <AskAssistantCard toast={toast} onSwitchTab={onSwitchTab} />

      <Section icon={<CalendarClock size={15} />} title="Today's planned experiments" color="var(--amber)"
        empty={todaysPlanned.length + todaysPlannedActs.length === 0 ? 'Nothing planned for today.' : null}>
        {todaysPlannedActs.map(a => (
          <Row key={a.key} onClick={() => jumpToEntry(a.entry)}>
            {a.type} <span style={{ color: 'var(--text4)', fontSize: 11 }}>· {a.entry.title}</span>
          </Row>
        ))}
        {todaysPlanned.map(p => (
          <Row key={p.id} onClick={() => onSwitchTab?.('calendar')}>{p.title}</Row>
        ))}
      </Section>

      <Section icon={<TestTube size={15} />} title="Samples expiring within 7 days" color="var(--red)"
        empty={expiringSamples.length === 0 ? 'No samples expiring soon.' : null}>
        {expiringSamples.map(s => (
          <Row key={s.id} onClick={() => onSwitchTab?.('samples')}>
            {s.name} <span style={{ color: 'var(--text4)', fontSize: 11 }}>· expires {s.expiry_date}</span>
          </Row>
        ))}
      </Section>

      <Section icon={<PackageX size={15} />} title="Missing materials" color="var(--red)"
        empty={missingMaterials.length === 0 ? 'Nothing missing.' : null}>
        {missingMaterials.slice(0, 5).map((m, i) => (
          <Row key={i} onClick={() => onSwitchTab?.('materials')}>
            {m.name} <span style={{ color: 'var(--text4)', fontSize: 11 }}>· for {m.entry_title}</span>
          </Row>
        ))}
        {missingMaterials.length > 5 && (
          <Row onClick={() => onSwitchTab?.('materials')}>
            <span style={{ color: 'var(--blue)' }}>+{missingMaterials.length - 5} more…</span>
          </Row>
        )}
      </Section>

      <Section icon={<Terminal size={15} />} title="Recent compute jobs" color="#0369a1"
        empty={recentJobs.length === 0 ? 'No compute jobs logged yet.' : null}>
        {recentJobs.map((j, i) => (
          <Row key={i} onClick={() => onSwitchTab?.('analysis')}>
            {j.details?.['Job Name'] || j.type} <span style={{ color: 'var(--text4)', fontSize: 11 }}>· {j.entry_title} · {j.date}</span>
          </Row>
        ))}
      </Section>

      </>)}

      <Section icon={<BookOpen size={15} />} title="Guides" color="#7c3aed">
        {GUIDES.map(g => (
          <a key={g.url} href={g.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
            <Row>
              <ExternalLink size={13} color="#7c3aed" /> {g.name}
            </Row>
          </a>
        ))}
      </Section>
    </div>
  )
}
