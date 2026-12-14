// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import { useState, useEffect } from 'react'
import { Plus, Trash2, CheckCircle2, Circle } from 'lucide-react'
import {
  getEntries, getChromRun, getPurifWorkflows, createPurifWorkflow, getPurifWorkflow, deletePurifWorkflow,
  addPurifStep, deletePurifStep, getPurifTable,
} from '../utils/api.js'

const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d))
const num = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v))
const errMsg = e => { try { return JSON.parse(e.message).detail } catch { return e.message } }
const EMPTY_STEP = { strategy_step: '', column_name: '', buffer: '', run: '', pool: '', volume: '', mg: '', act: '', purity: '', note: '' }
const td = { padding: '6px 10px', whiteSpace: 'nowrap' }

function Field({ label, hint, children }) {
  return <div className="form-group" style={{ minWidth: 0 }}><label>{label}</label>{children}{hint && <span style={{ fontSize: 11, color: 'var(--text4)' }}>{hint}</span>}</div>
}

// Purification workflow for one entry: strategy checklist, steps linked to runs/pools, purification table
export function PurificationWorkflow({ toast, projectId, runs }) {
  const [entries, setEntries] = useState([])
  const [list, setList] = useState([])
  const [wf, setWf] = useState(null)
  const [table, setTable] = useState(null)
  const [nw, setNw] = useState({ entry: '', name: '', seq: '' })
  const [st, setSt] = useState(EMPTY_STEP)
  const [pools, setPools] = useState([])
  const [busy, setBusy] = useState(false)
  const fail = e => toast?.(errMsg(e), 'error')

  const loadList = () => getPurifWorkflows(projectId).then(setList).catch(fail)
  useEffect(() => {
    setWf(null); setTable(null)
    getEntries(projectId).then(setEntries).catch(fail)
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
      const w = await createPurifWorkflow(projectId, { entry_id: Number(nw.entry), name: nw.name.trim(), protein_seq: nw.seq.trim() })
      setNw({ entry: '', name: '', seq: '' }); show(w); loadList()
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
  const entryName = id => entries.find(e => e.id === id)?.title || `Entry ${id}`

  return (
    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 13 }}>Purification workflow</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <select aria-label="Open workflow" value={wf?.id || ''} onChange={e => open(e.target.value)}>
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
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>Entry: {entryName(wf.entry_id)}</div>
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

          <div className="chrom-form" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <strong style={{ fontSize: 12 }}>Add step</strong>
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
                {['Step', 'Run · pool', 'Volume (ml)', 'Protein (mg)', 'Yield %', 'Spec. act. (U/mg)', 'SDS-PAGE purity %', 'Enrichment', 'UV share % (not purity)', 'Notes', ''].map(h => <th key={h} style={td}>{h}</th>)}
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
                    <td style={{ ...td, whiteSpace: 'normal', minWidth: 160, color: 'var(--text3)' }}>{r.notes.join('; ')}</td>
                    <td style={td}>
                      <button className="btn btn-danger btn-xs" aria-label={`Delete step ${r.step}`} onClick={() => removeStep(wf.steps.find(x => x.id === r.step_id))}><Trash2 size={11} /></button>
                    </td>
                  </tr>
                ))}
                {table && table.rows.length === 0 && <tr><td colSpan={11} style={{ padding: 12, color: 'var(--text3)' }}>No steps yet. Add the first step (usually the capture) above; yield is relative to it.</td></tr>}
                {!table && <tr><td colSpan={11} style={{ padding: 12, color: 'var(--text3)' }}>Loading…</td></tr>}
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
