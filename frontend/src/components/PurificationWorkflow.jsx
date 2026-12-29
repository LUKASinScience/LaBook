// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import { useState, useEffect, isValidElement, cloneElement } from 'react'
import { LYSIS_METHODS } from '../disciplines/lysis.js'
import { Plus, Trash2, CheckCircle2, Circle, BadgeCheck, AlertTriangle, Paperclip, Ban } from 'lucide-react'
import {
  getEntries, getChromRun, getChromRuns, getPurifWorkflows, createPurifWorkflow, getPurifWorkflow, updatePurifWorkflow, deletePurifWorkflow,
  addPurifStep, deletePurifStep, getPurifTable, setPurifReference, purifToProtocol, addPurifCheck, updatePurifCheck, deletePurifCheck,
  skipPurifCheck, getPurifReferenceProtocols, uploadPurifCheckFile, purifCheckFileUrl,
} from '../utils/api.js'

const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d))
const num = v => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); return v === '' || v == null || Number.isNaN(n) ? null : n }  // 90,5 counts as 90.5
const errMsg = e => { try { return JSON.parse(e.message).detail } catch { return e.message } }
const EMPTY_STEP = { strategy_step: '', column_name: '', buffer: '', run: '', pool: '', volume: '', mg: '', act: '', purity: '', note: '' }
const td = { padding: '6px 10px', whiteSpace: 'nowrap' }
const EMPTY_CHECK = { kind: 'SDS-PAGE', value: '', unit: '', min: '', max: '', note: '' }
const STATUS = { open: ['badge-pcr', 'open'], pass: ['badge-prot', 'passed'], fail: ['badge-cell', 'failed'], skipped: ['badge-default', 'skipped'] }
const pill = { fontSize: 11, fontWeight: 500, padding: '1px 6px', borderRadius: 4 }
const limitText = c => (c.limit_min != null && c.limit_max != null ? `${c.limit_min} to ${c.limit_max}` : c.limit_min != null ? `at least ${c.limit_min}` : c.limit_max != null ? `at most ${c.limit_max}` : '')

// One test line: result entry, file, skip with reason, delete
function CheckRow({ c, run }) {
  const [val, setVal] = useState(c.value ?? '')
  const [st, setSt] = useState(c.status === 'pass' || c.status === 'fail' ? c.status : 'open')
  const hasLimits = c.limit_min != null || c.limit_max != null
  const [cls, label] = STATUS[c.status] || STATUS.open
  return (
    <li style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12, padding: '4px 0', borderTop: '1px solid var(--border)' }}>
      <b style={{ minWidth: 90 }}>{c.kind}</b>
      <span className={`badge ${cls}`} style={pill}>{label}</span>
      {c.required && c.status === 'open' && <span className="badge badge-cell" style={pill}>required</span>}
      {limitText(c) && <span style={{ color: 'var(--text3)' }}>limit: {limitText(c)} {c.unit}</span>}
      {c.trigger && <span style={{ color: 'var(--amber)', overflowWrap: 'anywhere' }}>Opened by deviation: {c.trigger}</span>}
      {c.status === 'skipped' && <span style={{ color: 'var(--text3)', overflowWrap: 'anywhere' }}>Skipped by {c.skipped_by}: {c.skip_reason}</span>}
      {c.note && <span style={{ color: 'var(--text3)', overflowWrap: 'anywhere' }}>{c.note}</span>}
      {c.file_name && (
        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <Paperclip size={11} aria-hidden="true" />
          <a href={purifCheckFileUrl(c.id)} style={{ overflowWrap: 'anywhere' }}>{c.file_name}</a>
          {c.file_intact === false && <span style={{ color: 'var(--red)' }}><AlertTriangle size={11} aria-hidden="true" /> file changed since upload</span>}
        </span>
      )}
      {c.status !== 'skipped' && (
        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="number" step="any" aria-label={`Result for ${c.kind}`} style={{ width: 90 }} value={val} onChange={e => setVal(e.target.value)} />
          {!hasLimits && (
            <select aria-label={`Verdict for ${c.kind}`} value={st} onChange={e => setSt(e.target.value)}>
              <option value="open">open</option><option value="pass">passed</option><option value="fail">failed</option>
            </select>
          )}
          <button className="btn btn-xs" onClick={() => run(() => updatePurifCheck(c.id, {
            kind: c.kind, status: st, value: val === '' ? null : Number(val), unit: c.unit, limit_min: c.limit_min, limit_max: c.limit_max, note: c.note,
          }))}>Save result</button>
        </span>
      )}
      <label className="btn btn-xs" style={{ cursor: 'pointer', position: 'relative' }}>
        {c.file_name ? 'Replace file' : 'Attach file'}
        <input type="file" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) run(() => uploadPurifCheckFile(c.id, f)) }} />
      </label>
      {c.status !== 'skipped' && (
        <button className="btn btn-xs" onClick={() => {
          const reason = prompt(`Why is "${c.kind}" not done? (kept with your name and the time)`)
          if (reason === null) return
          if (reason.trim()) run(() => skipPurifCheck(c.id, reason))
          else alert('A reason is needed to skip a test.')
        }}><Ban size={11} aria-hidden="true" /> Skip…</button>
      )}
      <button className="btn btn-danger btn-xs" aria-label={`Delete test ${c.kind}`} onClick={() => confirm(`Delete test "${c.kind}"?`) && run(() => deletePurifCheck(c.id))}><Trash2 size={11} /></button>
    </li>
  )
}

function AddCheck({ kinds, onAdd }) {
  const [f, setF] = useState(EMPTY_CHECK)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const n = v => (v === '' ? null : Number(v))
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-end', paddingTop: 6 }}>
      <Field label="Test">
        <select value={f.kind} onChange={e => set('kind', e.target.value)}>{kinds.map(k => <option key={k}>{k}</option>)}</select>
      </Field>
      <Field label="Unit"><input style={{ width: 70 }} value={f.unit} onChange={e => set('unit', e.target.value)} placeholder="% / EU/mL" /></Field>
      <Field label="Lower limit"><input type="number" step="any" style={{ width: 90 }} value={f.min} onChange={e => set('min', e.target.value)} /></Field>
      <Field label="Upper limit"><input type="number" step="any" style={{ width: 90 }} value={f.max} onChange={e => set('max', e.target.value)} /></Field>
      <button className="btn btn-sm" onClick={() => onAdd({ kind: f.kind, unit: f.unit, limit_min: n(f.min), limit_max: n(f.max) }).then(() => setF(EMPTY_CHECK))}>
        <Plus size={12} /> Add test
      </button>
    </div>
  )
}

function Field({ label, hint, children }) {
  // the visible label also names the control for screen readers
  const kid = isValidElement(children) && !children.props['aria-label'] ? cloneElement(children, { 'aria-label': label }) : children
  return <div className="form-group" style={{ minWidth: 0 }}><label>{label}</label>{kid}{hint && <span style={{ fontSize: 11, color: 'var(--text4)' }}>{hint}</span>}</div>
}

// Purification workflow for one entry: strategy checklist, steps linked to runs/pools, purification table
export function PurificationWorkflow({ toast, projectId, onProtocolsChange }) {
  const [runs, setRuns] = useState([])
  const [entries, setEntries] = useState([])
  const [list, setList] = useState([])
  const [refProtos, setRefProtos] = useState([])
  const [wf, setWf] = useState(null)
  const [table, setTable] = useState(null)
  const [nw, setNw] = useState({ entry: '', name: '', seq: '', ref: '' })
  const [st, setSt] = useState(EMPTY_STEP)
  const [pools, setPools] = useState([])
  const [busy, setBusy] = useState(false)
  const [lys, setLys] = useState({ method: '', note: '' })
  useEffect(() => { setLys({ method: wf?.lysis_method || '', note: wf?.lysis_note || '' }) }, [wf?.id, wf?.lysis_method, wf?.lysis_note])
  const fail = e => toast?.(errMsg(e), 'error')

  const loadList = () => { getPurifWorkflows(projectId).then(setList).catch(fail); getPurifReferenceProtocols(projectId).then(setRefProtos).catch(fail) }
  useEffect(() => {
    setWf(null); setTable(null)
    getEntries(projectId).then(setEntries).catch(fail)
    getChromRuns(projectId).then(setRuns).catch(fail)
    loadList()
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  const show = w => { setWf(w); getPurifTable(w.id).then(setTable).catch(fail) }
  const open = id => (id ? getPurifWorkflow(Number(id)).then(show).catch(fail) : (setWf(null), setTable(null)))

  useEffect(() => {
    setPools([])
    if (st.run) getChromRun(Number(st.run)).then(r => setPools(r.pools || [])).catch(fail)
  }, [st.run]) // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    setBusy(true)
    try {
      const w = await createPurifWorkflow(projectId, { entry_id: Number(nw.entry), name: nw.name.trim(), protein_seq: nw.seq.trim(), reference_id: nw.ref.startsWith('w') ? Number(nw.ref.slice(1)) : null, reference_protocol_id: nw.ref.startsWith('p') ? Number(nw.ref.slice(1)) : null })
      setNw({ entry: '', name: '', seq: '', ref: '' }); show(w); loadList()
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  const addStep = async () => {
    setBusy(true)
    try {
      const w = await addPurifStep(wf.id, {
        strategy_step: st.strategy_step, column_name: st.column_name.trim(), buffer: st.buffer.trim(), note: st.note.trim(),
        chrom_run_id: num(st.run), pool_id: st.pool === '' ? null : Number(st.pool), volume_ml: num(st.volume),
        protein_mg: num(st.mg), specific_activity: num(st.act), sds_purity_pct: num(st.purity),
      })
      setSt(EMPTY_STEP); show(w)
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  const removeStep = async s => {
    if (!confirm(`Delete step "${s.strategy_step || s.column_name || s.position}"?`)) return
    try { show(await deletePurifStep(s.id)) } catch (e) { fail(e) }
  }
  const removeWf = async () => {
    if (!confirm(`Delete workflow "${wf.name}" and its steps?`)) return
    try { await deletePurifWorkflow(wf.id); setWf(null); setTable(null); loadList() } catch (e) { fail(e) }
  }
  const set = (k, v) => setSt(s => ({ ...s, [k]: v }))
  const act = async fn => { try { show(await fn()) } catch (e) { fail(e) } }
  const refs = list.filter(w => w.is_reference)
  const lastId = wf?.steps.length ? wf.steps[wf.steps.length - 1].id : null
  const isRel = c => wf.release_kinds.includes(c.kind)
  const entryName = id => entries.find(e => e.id === id)?.title || `Entry ${id}`

  return (
    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 13 }}>Purification workflow</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>
          <select className="lb-select" aria-label="Open workflow" style={{ maxWidth: '100%', minWidth: 0 }} value={wf?.id || ''} onChange={e => open(e.target.value)}>
            <option value="">{list.length ? 'Open workflow…' : 'No workflows yet'}</option>
            {list.map(w => <option key={w.id} value={w.id}>{w.name} · {entryName(w.entry_id)}</option>)}
          </select>
          {wf && <button className="btn btn-danger btn-sm" aria-label={`Delete workflow ${wf.name}`} onClick={removeWf}><Trash2 size={12} /></button>}
        </div>
      </div>

      {!wf && (entries.length === 0
        ? <div style={{ fontSize: 13, color: 'var(--text3)' }}>A workflow belongs to an entry. Create an entry in this project first.</div>
        : (
          <div className="chrom-form" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
            <div style={{ fontSize: 13, color: 'var(--text3)' }}>Track a purification step by step and get the purification table (volume, protein, yield, enrichment).</div>
            <div className="form-grid">
              <Field label="Entry">
                <select value={nw.entry} onChange={e => setNw({ ...nw, entry: e.target.value })}>
                  <option value="">Pick an entry…</option>
                  {entries.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
                </select>
              </Field>
              <Field label="Name"><input value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} placeholder="e.g. HisTrap + SEC" /></Field>
            </div>
            <Field label="Start from reference (optional)" hint={refs.length || refProtos.length ? 'copies the steps and tests, and compares each new run with the reference' : 'mark a finished workflow as reference, or save one as a protocol, first'}>
              <select value={nw.ref} disabled={refs.length + refProtos.length === 0} onChange={e => setNw({ ...nw, ref: e.target.value })}>
                <option value="">No reference</option>
                {refs.map(w => <option key={'w' + w.id} value={'w' + w.id}>Workflow: {w.name} · {entryName(w.entry_id)}</option>)}
                {refProtos.map(p => <option key={'p' + p.id} value={'p' + p.id}>Protocol: {p.title}</option>)}
              </select>
            </Field>
            <Field label="Target protein sequence (optional)" hint="gives the strategy checklist">
              <textarea className="input-mono" rows={2} value={nw.seq} onChange={e => setNw({ ...nw, seq: e.target.value })} />
            </Field>
            <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} disabled={!nw.entry || busy} onClick={create}>
              {busy ? <span className="spinner" /> : <Plus size={12} />} New workflow
            </button>
          </div>
        ))}

      {wf && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text3)' }}>
            <span>Entry: {entryName(wf.entry_id)}</span>
            {wf.is_reference && <span className="badge badge-prot" style={pill}><BadgeCheck size={11} aria-hidden="true" /> Reference purification</span>}
            <button className="btn btn-xs" onClick={() => act(() => setPurifReference(wf.id, !wf.is_reference))}>
              {wf.is_reference ? 'Remove reference mark' : 'Use as reference'}
            </button>
            <button className="btn btn-xs" onClick={async () => {
              try { const p = await purifToProtocol(wf.id); onProtocolsChange?.(); toast?.(`Saved as protocol "${p.title}" (Wet lab → Protocols, with PDF and Markdown export)`) } catch (e) { fail(e) }
            }}>Save as protocol</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
            <Field label="Lysis method">
              <select value={lys.method} onChange={e => setLys({ ...lys, method: e.target.value })}>
                <option value="">Not recorded</option>
                {lys.method && !LYSIS_METHODS.includes(lys.method) && <option>{lys.method}</option>}
                {LYSIS_METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Lysis details" hint="pressure and passes, sonication time, additives …">
              <input style={{ minWidth: 240 }} value={lys.note} onChange={e => setLys({ ...lys, note: e.target.value })} />
            </Field>
            <button className="btn btn-sm" disabled={lys.method === (wf.lysis_method || '') && lys.note === (wf.lysis_note || '')}
              onClick={() => act(() => updatePurifWorkflow(wf.id, { lysis_method: lys.method, lysis_note: lys.note }))}>Save lysis</button>
          </div>
          {wf.lysis_differs && (
            <div style={{ fontSize: 12, color: 'var(--amber)', display: 'flex', gap: 6, alignItems: 'center' }}>
              <AlertTriangle size={12} aria-hidden="true" />
              Lysis differs from the reference ({wf.lysis_differs.reference || 'not recorded'} vs {wf.lysis_differs.this || 'not recorded'}). It changes DNA/RNA, aggregates and yield before the first column, so read deviations with that in mind.
            </div>
          )}
          {wf.checklist.length === 0
            ? <div style={{ fontSize: 12, color: 'var(--text3)' }}>No target sequence on this workflow, so there is no strategy checklist. Steps can still be added.</div>
            : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {wf.checklist.map(c => (
                  <li key={c.stage} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13 }}>
                    {c.done ? <CheckCircle2 size={14} color="var(--green)" aria-label="done" /> : <Circle size={14} color="var(--text4)" aria-label="open" />}
                    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{c.stage}:</b> {c.title}</span>
                    <button className="btn btn-xs" onClick={() => set('strategy_step', c.stage)}>Add run to this step…</button>
                  </li>
                ))}
              </ul>
            )}

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 12 }}>Steps and tests</strong>
            {wf.steps.length === 0 && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Add a step first. Each step can carry tests such as SDS-PAGE, Western blot or DLS.</div>}
            {wf.steps.map(s => {
              const cmp = s.comparison
              const verdictCls = cmp?.verdict === 'fail' ? 'badge-cell' : cmp?.verdict === 'warn' ? 'badge-pcr' : 'badge-prot'
              return (
                <div key={s.id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13 }}>
                    <b>{s.strategy_step || s.column_name || `Step ${s.position}`}</b>
                    {cmp?.verdict && <span className={`badge ${verdictCls}`} style={pill}>vs reference: {cmp.verdict === 'pass' ? 'as expected' : cmp.verdict === 'warn' ? 'deviation' : 'significant deviation'}</span>}
                    {cmp && !cmp.verdict && <span style={{ fontSize: 12, color: 'var(--text3)' }}>{cmp.alerts[0]}</span>}
                    {!cmp && (wf.reference_id || wf.reference_protocol_id) && <span style={{ fontSize: 12, color: 'var(--text3)' }}>no comparison: link a run to this step</span>}
                  </div>
                  {cmp?.alerts?.length > 0 && cmp.verdict && (
                    <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12, color: cmp.verdict === 'fail' ? 'var(--red)' : 'var(--amber)' }}>
                      {cmp.alerts.map((a, i) => <li key={i} style={{ overflowWrap: 'anywhere' }}>{a}</li>)}
                    </ul>
                  )}
                  <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0 }}>
                    {s.checks.filter(c => s.id !== lastId || !isRel(c)).map(c => <CheckRow key={c.id} c={c} run={act} />)}
                    {s.checks.every(c => s.id === lastId && isRel(c)) && <li style={{ fontSize: 12, color: 'var(--text3)' }}>No tests on this step yet.</li>}
                  </ul>
                  <AddCheck kinds={wf.check_kinds.filter(k => s.id !== lastId || !wf.release_kinds.includes(k))}
                    onAdd={b => act(() => addPurifCheck(s.id, b))} />
                </div>
              )
            })}
            {lastId && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: 10 }}>
                <b style={{ fontSize: 13 }}>Release tests (final material)</b>
                <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0 }}>
                  {wf.steps[wf.steps.length - 1].checks.filter(isRel).map(c => <CheckRow key={c.id} c={c} run={act} />)}
                  {!wf.steps[wf.steps.length - 1].checks.some(isRel) && <li style={{ fontSize: 12, color: 'var(--text3)' }}>Activity, sterility and endotoxin tests of the last step appear here.</li>}
                </ul>
                <AddCheck kinds={wf.release_kinds} onAdd={b => act(() => addPurifCheck(lastId, b))} />
              </div>
            )}
          </div>

          <div className="chrom-form" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <strong style={{ fontSize: 12 }}>New step</strong>
            <div className="form-grid">
              <Field label="Strategy step">
                <select value={st.strategy_step} onChange={e => set('strategy_step', e.target.value)}>
                  <option value="">Other</option>
                  {wf.checklist.map(c => <option key={c.stage} value={c.stage}>{c.stage}</option>)}
                </select>
              </Field>
              <Field label="Column"><input value={st.column_name} onChange={e => set('column_name', e.target.value)} /></Field>
              <Field label="Buffer"><input value={st.buffer} onChange={e => set('buffer', e.target.value)} /></Field>
              <Field label="Run">
                <select value={st.run} onChange={e => setSt(s => ({ ...s, run: e.target.value, pool: '' }))}>
                  <option value="">No run</option>
                  {runs.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
              <Field label="Pool" hint={st.run && pools.length === 0 ? 'this run has no saved pools' : ''}>
                <select value={st.pool} disabled={!st.run || pools.length === 0} onChange={e => set('pool', e.target.value)}>
                  <option value="">No pool</option>
                  {pools.map((p, i) => <option key={i} value={i}>{p.name}{p.stats?.mass_mg != null ? ` · ${fmt(p.stats.mass_mg, 2)} mg` : ''}</option>)}
                </select>
              </Field>
              <Field label="Volume (ml)" hint="empty: from pool"><input type="number" step="any" value={st.volume} onChange={e => set('volume', e.target.value)} /></Field>
              <Field label="Protein (mg)" hint="empty: from pool A280"><input type="number" step="any" value={st.mg} onChange={e => set('mg', e.target.value)} /></Field>
              <Field label="Specific activity (U/mg)" hint="measured, optional"><input type="number" step="any" value={st.act} onChange={e => set('act', e.target.value)} /></Field>
              <Field label="SDS-PAGE purity (%)" hint="estimated from the gel, optional"><input type="number" step="any" value={st.purity} onChange={e => set('purity', e.target.value)} /></Field>
            </div>
            <Field label="Note"><input value={st.note} onChange={e => set('note', e.target.value)} /></Field>
            <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={addStep}>
              {busy ? <span className="spinner" /> : <Plus size={12} />} Add step
            </button>
          </div>

          <div style={{ overflowX: 'auto', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <strong style={{ fontSize: 12 }}>Purification table</strong>
            <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', marginTop: 6 }}>
              <thead><tr style={{ textAlign: 'left', color: 'var(--text3)' }}>
                {['Step', 'Run · pool', 'Volume (ml)', 'Protein (mg)', 'Yield %', 'Spec. act. (U/mg)', 'SDS-PAGE purity %', 'Enrichment', 'UV share % (not purity)', 'Tests', 'Notes', ''].map(h => <th key={h} style={td}>{h}</th>)}
              </tr></thead>
              <tbody>
                {(table?.rows || []).map(r => (
                  <tr key={r.step_id} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={td}>{r.step}</td>
                    <td style={td}>{r.run ? `${r.run}${r.pool ? ` · ${r.pool}` : ''}` : '–'}</td>
                    <td style={td}>{fmt(r.volume_ml)}{r.volume_source && <span style={{ color: 'var(--text4)' }}> ({r.volume_source})</span>}</td>
                    <td style={td}>{fmt(r.protein_mg, 2)}{r.protein_source && <span style={{ color: 'var(--text4)' }}> ({r.protein_source})</span>}</td>
                    <td style={td}>{fmt(r.yield_pct)}</td>
                    <td style={td}>{fmt(r.specific_activity, 2)}</td>
                    <td style={td}>{fmt(r.sds_purity_pct)}</td>
                    <td style={td}>{r.enrichment_fold != null ? `${fmt(r.enrichment_fold, 2)}× (${r.enrichment_basis})` : '–'}</td>
                    <td style={{ ...td, color: 'var(--text3)' }}>{fmt(r.uv_share_not_purity_pct)}</td>
                    <td style={{ ...td, color: r.failed_checks ? 'var(--red)' : r.open_checks ? 'var(--amber)' : 'var(--text3)' }}>
                      {r.failed_checks ? `${r.failed_checks} failed` : r.open_checks ? `${r.open_checks} open` : '–'}
                    </td>
                    <td style={{ ...td, whiteSpace: 'normal', minWidth: 160, color: 'var(--text3)' }}>{r.notes.join('; ')}</td>
                    <td style={td}>
                      <button className="btn btn-danger btn-xs" aria-label={`Delete step ${r.step}`} onClick={() => removeStep(wf.steps.find(x => x.id === r.step_id))}><Trash2 size={11} /></button>
                    </td>
                  </tr>
                ))}
                {table && table.rows.length === 0 && <tr><td colSpan={12} style={{ padding: 12, color: 'var(--text3)' }}>No steps yet. Add the first step (usually the capture) above; yield is relative to it.</td></tr>}
                {!table && <tr><td colSpan={12} style={{ padding: 12, color: 'var(--text3)' }}>Loading…</td></tr>}
              </tbody>
            </table>
            {table?.assumptions?.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 11, color: 'var(--text3)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                {table.assumptions.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
