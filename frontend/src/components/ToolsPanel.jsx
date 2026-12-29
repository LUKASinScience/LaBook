import { useState, useRef, useEffect } from 'react'
import { SeqViz } from 'seqviz'
import * as $3DmolNS from '3dmol'
import { Calculator, Upload, Dna, ScanLine, Copy, Check, Atom, Zap, Share2, RefreshCw } from 'lucide-react'
import { CALCULATORS } from './Calculators.jsx'
import { BarcodeScanButton } from './BarcodeScanButton.jsx'
import {
  getVaults, uploadVaultFile, getAiStatus, setAiProvider, sendAiChat,
  getLabShareStatus, enableLabShareHost, disableLabShareHost,
  connectLabShareClient, disconnectLabShareClient, chromProtein,
} from '../utils/api.js'
import { PendingActions } from './PendingActions.jsx'
import { Bot, Send, Wrench, Activity, FlaskConical } from 'lucide-react'
import { ChromatographyTool } from './ChromatographyPanel.jsx'
import { RecipesColumnsTool } from './RecipesPanel.jsx'

const $3Dmol = $3DmolNS.default || $3DmolNS

function CalculatorsTool() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      {CALCULATORS.map(c => (
        <div key={c.id} className="card" style={{ flex: '1 1 340px', minWidth: 300, maxWidth: 420 }}>
          <div className="card-header">
            <div className="card-header-left">{c.label}</div>
          </div>
          <div style={{ padding: 14 }}>
            <c.Component />
          </div>
        </div>
      ))}
    </div>
  )
}

function PlasmidViewerTool({ toast }) {
  const [file, setFile] = useState(null)
  const [viewer, setViewer] = useState('circular')

  const onFile = e => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
  }

  return (
    <div className="card">
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14, flexWrap:'wrap' }}>
        <label className="btn btn-sm" style={{ cursor:'pointer' }}>
          <Upload size={13} /> {file ? file.name : 'Upload plasmid file'}
          <input type="file" accept=".gb,.gbk,.genbank,.fa,.fasta,.dna,.seq" onChange={onFile} style={{ display:'none' }} />
        </label>
        {file && (
          <select aria-label="Viewer" value={viewer} onChange={e => setViewer(e.target.value)}
            style={{ padding:'6px 8px', fontSize:12, border:'1px solid var(--border)', borderRadius:5 }}>
            <option value="circular">Circular</option>
            <option value="linear">Linear</option>
            <option value="both">Both</option>
          </select>
        )}
      </div>
      {!file ? (
        <div style={{ textAlign:'center', padding:'40px 12px', color:'var(--text4)' }}>
          <Dna size={32} style={{ opacity:.5, marginBottom:8 }} />
          <div style={{ fontSize:13 }}>GenBank (.gb/.gbk), FASTA, or SnapGene (.dna) — view-only, nothing is saved.</div>
        </div>
      ) : (
        <div style={{ height:480, border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
          <SeqViz file={file} viewer={viewer} disableExternalFonts style={{ height:'100%', width:'100%' }}
            onSelection={() => {}}
            onError={() => toast?.('Could not read that file — check the format.', 'error')} />
        </div>
      )}
    </div>
  )
}

function proteinFormat(filename) {
  const ext = filename.split('.').pop().toLowerCase()
  if (['cif', 'mmcif'].includes(ext)) return 'cif'
  return 'pdb' // .pdb, .ent and anything else fall back to pdb parsing
}

function SharingTool({ toast }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showConnectForm, setShowConnectForm] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [tokenInput, setTokenInput] = useState('')

  const loadStatus = () => getLabShareStatus().then(setStatus).catch(() => setStatus(null))
  useEffect(() => { loadStatus() }, [])

  const host = async () => {
    setBusy(true)
    try { await enableLabShareHost(); await loadStatus() }
    catch (e) { toast?.(e.message, 'error') }
    finally { setBusy(false) }
  }
  const stopHosting = async () => {
    setBusy(true)
    try { await disableLabShareHost(); await loadStatus() }
    catch (e) { toast?.(e.message, 'error') }
    finally { setBusy(false) }
  }
  const connect = async () => {
    if (!urlInput.trim() || !tokenInput.trim()) return
    setBusy(true)
    try {
      await connectLabShareClient(urlInput.trim(), tokenInput.trim())
      setShowConnectForm(false); setUrlInput(''); setTokenInput('')
      await loadStatus()
      toast?.('Connected to shared inventory')
    } catch (e) { toast?.(e.message, 'error') }
    finally { setBusy(false) }
  }
  const disconnect = async () => {
    setBusy(true)
    try { await disconnectLabShareClient(); await loadStatus() }
    catch (e) { toast?.(e.message, 'error') }
    finally { setBusy(false) }
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <div className="card-header">
        <div className="card-header-left"><Share2 size={15} color="var(--blue)" /> Shared Inventory</div>
        <button className="btn btn-xs" onClick={loadStatus}><RefreshCw size={11} /></button>
      </div>
      <div style={{ padding: 14 }}>
        <div style={{ fontSize: 11, color: 'var(--text4)', marginBottom: 12 }}>
          Host this lab's Materials/Inventory so labmates on the same network see the same stock —
          or connect to another install that's already hosting.
        </div>

        {status === null ? (
          <div style={{ fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : status.role === 'none' ? (
          showConnectForm ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input aria-label="Backend URL" value={urlInput} onChange={e => setUrlInput(e.target.value)}
                placeholder="http://192.168.1.23:8080"
                style={{ padding: '6px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 6 }} />
              <input aria-label="Token" value={tokenInput} onChange={e => setTokenInput(e.target.value)}
                placeholder="token from the host" style={{ padding: '6px 10px', fontSize: 13,
                  border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'var(--mono)' }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={connect}>Connect</button>
                <button className="btn btn-sm" onClick={() => setShowConnectForm(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm" disabled={busy} onClick={host}>Host this lab's inventory</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => setShowConnectForm(true)}>Connect to a host</button>
            </div>
          )
        ) : status.role === 'host' ? (
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            <div style={{ marginBottom: 6 }}>Hosting — give labmates this address and token:</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <code style={{ background: 'var(--surface2)', padding: '3px 6px', borderRadius: 4, fontSize: 12, flex: 1, wordBreak: 'break-all' }}>
                http://{status.ip}:8080
              </code>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <code style={{ background: 'var(--surface2)', padding: '3px 6px', borderRadius: 4, fontSize: 12, flex: 1, wordBreak: 'break-all' }}>
                {status.token}
              </code>
              <button className="btn btn-xs" onClick={() => navigator.clipboard?.writeText(status.token)} title="Copy token"><Copy size={11} /></button>
            </div>
            <button className="btn btn-sm" disabled={busy} onClick={stopHosting}>Stop hosting</button>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            <div style={{ marginBottom: 10 }}>Connected to {status.remote?.url}</div>
            <button className="btn btn-sm" disabled={busy} onClick={disconnect}>Disconnect</button>
          </div>
        )}
      </div>
    </div>
  )
}

function BarcodeScanTool() {
  const [scanned, setScanned] = useState('')
  const [copied, setCopied] = useState(false)

  const copy = () => {
    navigator.clipboard?.writeText(scanned)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
        <BarcodeScanButton onScan={setScanned} />
      </div>
      {scanned ? (
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 12px',
          background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:6 }}>
          <code style={{ flex:1, fontSize:14, wordBreak:'break-all' }}>{scanned}</code>
          <button className="btn btn-xs" onClick={copy}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      ) : (
        <div style={{ fontSize:13, color:'var(--text4)' }}>
          <ScanLine size={28} style={{ opacity:.5, display:'block', marginBottom:8 }} />
          Tap Scan and point your camera at a barcode.
        </div>
      )}
    </div>
  )
}

function StructureTool({ toast, projectId }) {
  const [structFile, setStructFile] = useState(null)
  const containerRef = useRef(null)
  const viewerRef = useRef(null)

  const [vaults, setVaults] = useState([])
  const [vaultId, setVaultId] = useState('')
  const [csvFile, setCsvFile] = useState(null)
  const [jsonFile, setJsonFile] = useState(null)
  const [uploading, setUploading] = useState(false)

  const [uniprotId, setUniprotId] = useState('')
  const [chemResult, setChemResult] = useState(null)
  const [chemLoading, setChemLoading] = useState(false)

  const onStructFile = e => {
    const f = e.target.files?.[0]
    if (!f) return
    setStructFile(f)
  }

  useEffect(() => {
    if (!structFile || !containerRef.current) return
    let cancelled = false
    structFile.text().then(text => {
      if (cancelled) return
      containerRef.current.innerHTML = ''
      const viewer = $3Dmol.createViewer(containerRef.current, { backgroundColor: 'white' })
      viewerRef.current = viewer
      try {
        viewer.addModel(text, proteinFormat(structFile.name))
        viewer.setStyle({}, { cartoon: { color: 'spectrum' } })
        viewer.zoomTo()
        viewer.render()
      } catch {
        toast?.('Could not read that structure file — check the format.', 'error')
      }
    })
    return () => { cancelled = true; viewerRef.current = null }
  }, [structFile])

  const loadVaults = () => { if (projectId) getVaults(projectId).then(setVaults).catch(() => setVaults([])) }
  useEffect(() => { loadVaults() }, [projectId])
  useEffect(() => { if (!vaultId && vaults.length > 0) setVaultId(vaults[0].id) }, [vaults])

  const doImport = async () => {
    if (!vaultId || (!csvFile && !jsonFile)) return
    setUploading(true)
    try {
      if (csvFile) await uploadVaultFile(vaultId, csvFile)
      if (jsonFile) await uploadVaultFile(vaultId, jsonFile)
      toast?.('Report saved to the vault')
      setCsvFile(null)
      setJsonFile(null)
    } catch (e) { toast?.(e.message, 'error') }
    finally { setUploading(false) }
  }

  const runChem = async () => {
    if (!uniprotId.trim()) return
    setChemLoading(true)
    setChemResult(null)
    try {
      const res = await fetch(`https://rest.uniprot.org/uniprotkb/${encodeURIComponent(uniprotId.trim())}.json`)
      if (!res.ok) throw new Error('UniProt entry not found')
      const data = await res.json()
      const seq = data.sequence?.value
      if (!seq) throw new Error('No sequence in that entry')
      const info = await chromProtein(seq)  // same MW/pI as the Chromatography tab
      setChemResult({
        name: data.proteinDescription?.recommendedName?.fullName?.value || uniprotId,
        organism: data.organism?.scientificName,
        length: info.length,
        mw: info.mw_da,
        pi: info.pi,
      })
    } catch (e) { toast?.(e.message, 'error') }
    finally { setChemLoading(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div style={{ display:'flex', alignItems:'center', gap:10, padding:'14px 14px 0', flexWrap:'wrap' }}>
          <label className="btn btn-sm" style={{ cursor:'pointer' }}>
            <Upload size={13} /> {structFile ? structFile.name : 'Upload structure file'}
            <input type="file" accept=".pdb,.cif,.mmcif,.ent" onChange={onStructFile} style={{ display:'none' }} />
          </label>
        </div>
        <div style={{ padding: 14 }}>
          {!structFile ? (
            <div style={{ textAlign:'center', padding:'40px 12px', color:'var(--text4)' }}>
              <Atom size={32} style={{ opacity:.5, marginBottom:8 }} />
              <div style={{ fontSize:13 }}>PDB or mmCIF (ChimeraX/AlphaFold output etc.) — view-only, nothing is saved.</div>
            </div>
          ) : (
            <div ref={containerRef} style={{ height:480, border:'1px solid var(--border)', borderRadius:8, position:'relative' }} />
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><div className="card-dot" style={{ background: 'var(--blue)' }} /> Import a ChopChopMF report</div>
        </div>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--text4)' }}>
            Run the analysis in ChimeraX's own Investigate tab, export its Chart as CSV and/or its
            annotations as JSON, then save both here — they're stored in this project's vault.
          </div>
          {vaults.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text4)' }}>This project has no vault yet — create one under Storage &amp; Files first.</div>
          ) : (
            <>
              <select aria-label="Vault" value={vaultId} onChange={e => setVaultId(e.target.value)}
                style={{ padding: '6px 8px', fontSize: 12, border: '1px solid var(--border)', borderRadius: 6, alignSelf: 'flex-start' }}>
                {vaults.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={13} /> {csvFile ? csvFile.name : 'Chart CSV'}
                  <input type="file" accept=".csv" onChange={e => setCsvFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
                </label>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={13} /> {jsonFile ? jsonFile.name : 'Annotations JSON'}
                  <input type="file" accept=".json" onChange={e => setJsonFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
                </label>
              </div>
              <button className="btn btn-primary" disabled={uploading || !vaultId || (!csvFile && !jsonFile)}
                onClick={doImport} style={{ alignSelf: 'flex-start' }}>
                {uploading ? 'Saving…' : 'Save to vault'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><div className="card-dot" style={{ background: 'var(--green)' }} /> pI / Molecular weight (calculated by LaBook)</div>
        </div>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={uniprotId} onChange={e => setUniprotId(e.target.value)} placeholder="UniProt ID (e.g. P69905)"
              style={{ flex: 1, maxWidth: 220, padding: '6px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 6 }} />
            <button className="btn btn-sm" disabled={chemLoading || !uniprotId.trim()} onClick={runChem}>
              <Zap size={13} /> {chemLoading ? 'Fetching…' : 'Calculate'}
            </button>
          </div>
          {chemResult && (
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>
              <div style={{ fontWeight: 600 }}>{chemResult.name}{chemResult.organism ? ` (${chemResult.organism})` : ''}</div>
              <div style={{ marginTop: 4, display: 'flex', gap: 16 }}>
                <span>Length: {chemResult.length} aa</span>
                <span>MW: {(chemResult.mw / 1000).toFixed(2)} kDa</span>
                <span>pI: {chemResult.pi !== null ? chemResult.pi.toFixed(2) : 'n/a'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const PROVIDERS = [
  { id: 'anthropic', label: 'Claude (Anthropic)' },
  // Gemini and OpenAI are not implemented in the backend (ai_assistant.py raises); add them here when they are.
]

function AssistantTool({ toast }) {
  const [status, setStatus] = useState(null)
  const [provider, setProvider] = useState('anthropic')
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)

  const [messages, setMessages] = useState([]) // display list: {role, text, toolCalls}
  const [history, setHistory] = useState([]) // raw provider-format history, sent back each turn
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => { getAiStatus().then(setStatus).catch(() => setStatus(null)) }, [])

  const saveProvider = async () => {
    if (!apiKey.trim()) return
    setSaving(true)
    try {
      await setAiProvider(provider, apiKey.trim())
      setApiKey('')
      setStatus({ provider, configured: true })
      toast?.('Provider saved')
    } catch (e) { toast?.(e.message, 'error') }
    finally { setSaving(false) }
  }

  const send = async () => {
    const text = input.trim()
    if (!text || sending) return
    setInput('')
    setMessages(m => [...m, { role: 'user', text }])
    setSending(true)
    try {
      const result = await sendAiChat(text, history)
      setHistory(result.history)
      setMessages(m => [...m, { role: 'assistant', text: result.reply, toolCalls: result.tool_calls, pending: result.pending }])
    } catch (e) {
      toast?.(e.message, 'error')
      setMessages(m => [...m, { role: 'assistant', text: `Could not get a reply. ${e.message}` }])
    } finally { setSending(false) }
  }

  if (status === null) return <div style={{ fontSize: 12, color: 'var(--text4)' }}>Loading…</div>

  if (!status.configured) {
    return (
      <div className="card" style={{ maxWidth: 420, padding: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Bot size={15} /> Set up the assistant
        </div>
        <div className="form-group">
          <label>Provider</label>
          <select aria-label="Provider" value={provider} onChange={e => setProvider(e.target.value)}>
            {PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>API key</label>
          <input aria-label="API key" type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-..." />
        </div>
        <button className="btn btn-primary" disabled={saving || !apiKey.trim()} onClick={saveProvider}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        {provider !== 'anthropic' && (
          <div style={{ fontSize: 11, color: 'var(--amber)', marginTop: 10 }}>
            This provider isn't wired up on the backend yet — Claude is the only one that works right now.
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', height: 520 }}>
      <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', fontSize: 12, color: 'var(--text3)',
        display: 'flex', alignItems: 'center', gap: 6 }}>
        <Bot size={13} /> {PROVIDERS.find(p => p.id === status.provider)?.label || status.provider}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
            Ask it to look up entries, papers, samples or the inventory, explain a chromatography or purification deviation, write a methods section, or draft a protocol from a method text you paste in. It only proposes changes; you confirm each one.
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
            <div style={{ padding: '7px 11px', borderRadius: 8, fontSize: 13, whiteSpace: 'pre-wrap',
              background: m.role === 'user' ? 'var(--blue)' : 'var(--surface2)',
              color: m.role === 'user' ? '#fff' : 'var(--text2)' }}>{m.text}</div>
            {m.toolCalls?.length > 0 && (
              <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
                {m.toolCalls.map((tc, ti) => (
                  <details key={ti} style={{ fontSize: 10, color: 'var(--text4)' }}>
                    <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><Wrench size={10} /> {tc.name}</summary>
                    <div style={{ overflowWrap: 'anywhere', paddingLeft: 14 }}>({Object.values(tc.input || {}).join(', ')})</div>
                  </details>
                ))}
              </div>
            )}
            <PendingActions actions={m.pending} toast={toast} />
          </div>
        ))}
      </div>
      <div style={{ fontSize: 10, color: 'var(--text4)', padding: '4px 10px', borderTop: '1px solid var(--border)' }}>
        Your messages and whatever the assistant looks up are sent to Anthropic. Changes run only after you click Allow.
      </div>
      <div style={{ display: 'flex', gap: 6, padding: 10, borderTop: '1px solid var(--border)' }}>
        <input aria-label="Message" value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') send() }}
          placeholder="Message the assistant…" disabled={sending}
          style={{ flex: 1, padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 6 }} />
        <button className="btn btn-primary btn-sm" disabled={sending || !input.trim()} onClick={send}>
          <Send size={13} />
        </button>
      </div>
    </div>
  )
}

const TOOLS = [
  { id:'assistant', label:'Assistant', icon:Bot, Component:AssistantTool },
  { id:'calculators', label:'Calculators', icon:Calculator, Component:CalculatorsTool },
  { id:'structure', label:'Structure', icon:Atom, Component:StructureTool },
  { id:'plasmid', label:'Plasmid viewer', icon:Dna, Component:PlasmidViewerTool },
  { id:'sharing', label:'Sharing & Hosting', icon:Share2, Component:SharingTool },
  { id:'chromatography', label:'Chromatography', icon:Activity, Component:ChromatographyTool },
  { id:'recipes', label:'Recipes & Columns', icon:FlaskConical, Component:RecipesColumnsTool },
  { id:'barcode', label:'Barcode scanner', icon:ScanLine, Component:BarcodeScanTool },
]

export function ToolsPanel({ toast, projectId }) {
  const [active, setActive] = useState('calculators')
  const Active = TOOLS.find(t => t.id === active)?.Component

  return (
    <div style={{ padding:'16px 0' }}>
      <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
        {TOOLS.map(t => (
          <button key={t.id} className="tools-tab-btn" onClick={() => setActive(t.id)}
            style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 14px',
              fontSize:13, fontWeight: active===t.id ? 600 : 400,
              border: active===t.id ? 'none' : '1px solid var(--border)',
              borderRadius:6, cursor:'pointer',
              background: active===t.id ? 'var(--blue)' : 'transparent',
              color: active===t.id ? '#fff' : 'var(--text3)' }}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>
      {Active && <Active toast={toast} projectId={projectId} />}
    </div>
  )
}
