// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import { useState, useEffect, useMemo, useRef } from 'react'
import { Upload, Trash2, FileText, Save, ZoomIn } from 'lucide-react'
import {
  uploadPeakTable, deletePeakTable, chromWindow, previewTable, getChromRuns, getChromRun, uploadChromRun, reanalyzeChromRun, compareChromRun, deleteChromRun,
  getChromProtocols, createChromProtocol, deleteChromProtocol, chromProtein, getChromColumns,
  saveChromPools, previewChromPool,
} from '../utils/api.js'

const VERDICT = { pass: 'var(--green)', warn: 'var(--amber)', fail: 'var(--red)' }
const OVERLAY_COLORS = ['var(--amber)', 'var(--green)', 'var(--purple)']
const fmt = (v, d = 2) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d))
const num = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v))
const label = k => k.replaceAll('_', ' ')
const errMsg = e => { try { return JSON.parse(e.message).detail } catch { return e.message } }
const fracRange = n => (!n || n.length === 0 ? '–' : n.length === 1 ? n[0] : `${n[0]}–${n[n.length - 1]}`)

const POOL_COLORS = ['var(--green)', 'var(--purple)', 'var(--amber)', 'var(--red)']
const EMPTY = { technique: '', columnId: '', cv: '', vo: '', vt: '', path: '', ph: '', slope: '', intercept: '', smooth: '', smoothMethod: 'savgol', baseline: 'linear' }
const fromSettings = s => ({
  technique: s.technique || '', columnId: s.column_id || '', cv: s.column_cv_ml ?? '', vo: s.vo_ml ?? '',
  vt: s.vt_ml ?? '', path: s.path_cm ?? '', ph: s.buffer_ph ?? '', slope: s.calibration?.slope ?? '', intercept: s.calibration?.intercept ?? '',
  smooth: s.params?.smooth_window ?? '', smoothMethod: s.params?.smooth_method || 'savgol', baseline: s.params?.baseline || 'linear', _p: s.params || {},
})
const toSettings = v => ({
  technique: v.technique || null, column_id: v.columnId || null, column_cv_ml: num(v.cv), vo_ml: num(v.vo),
  vt_ml: num(v.vt), path_cm: num(v.path), buffer_ph: num(v.ph),
  params: { ...(v._p || {}), smooth_window: num(v.smooth), smooth_method: v.smoothMethod || 'savgol', baseline: v.baseline || 'linear' },
  calibration: v.technique === 'SEC' && num(v.slope) != null && num(v.intercept) != null
    ? { slope: num(v.slope), intercept: num(v.intercept) } : null,
})

function Field({ label: l, hint, children }) {
  return <div className="form-group" style={{ minWidth: 0 }}><label>{l}</label>{children}{hint && <span style={{ fontSize: 11, color: 'var(--text4)' }}>{hint}</span>}</div>
}

// Column type, column (from the Protein-Purification table), volume, Vo/Vt and calibration
function MethodFields({ v, set, cols }) {
  const techs = cols?.techniques || {}
  const list = (cols?.columns || []).filter(c => !v.technique || c.technique === v.technique)
  const col = (cols?.columns || []).find(c => c.id === v.columnId)
  const patch = p => set({ ...v, ...p })
  return (
    <>
      <Field label="Column type">
        <select value={v.technique} onChange={e => patch({ technique: e.target.value, columnId: '' })}>
          <option value="">Not specified</option>
          {Object.entries(techs).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </Field>
      <Field label="Column">
        <select value={v.columnId} onChange={e => {
          const c = (cols?.columns || []).find(x => x.id === e.target.value)
          const vol = c?.formats?.length === 1 ? c.formats[0].volume_ml : null
          patch({ columnId: e.target.value, technique: c ? c.technique : v.technique, ...(vol ? { cv: vol, vt: v.technique === 'SEC' || c?.technique === 'SEC' ? vol : v.vt } : {}) })
        }}>
          <option value="">Other / not listed</option>
          {[...new Set(list.map(c => c.family || c.vendor))].map(fam => (
            <optgroup key={fam} label={fam}>
              {list.filter(c => (c.family || c.vendor) === fam).map(c => <option key={c.id} value={c.id}>{c.name}{c.confidence === 'unverified' ? ' *' : ''}</option>)}
            </optgroup>
          ))}
        </select>
        {col?.confidence === 'unverified' && <span style={{ fontSize: 11, color: 'var(--amber)' }}>* Catalog values are not verified: check volume and limits against the datasheet.</span>}
      </Field>
      {col && col.formats.length > 1 && (
        <Field label="Size">
          <select value="" onChange={e => e.target.value && patch({ cv: e.target.value })}>
            <option value="">Pick a size…</option>
            {col.formats.filter(f => f.volume_ml).map(f => <option key={f.label} value={f.volume_ml}>{f.label}</option>)}
          </select>
        </Field>
      )}
      <div className="form-grid">
        <Field label="Column volume (ml)"><input type="number" step="any" value={v.cv} onChange={e => patch({ cv: e.target.value })} /></Field>
        <Field label="UV path (cm)" hint="needed for yield"><input type="number" step="any" value={v.path} onChange={e => patch({ path: e.target.value })} /></Field>
        <Field label="Vo (ml)"><input type="number" step="any" value={v.vo} onChange={e => patch({ vo: e.target.value })} /></Field>
        <Field label="Vt (ml)" hint={v.technique === 'SEC' ? 'usually ≈ column volume' : ''}><input type="number" step="any" value={v.vt} onChange={e => patch({ vt: e.target.value })} /></Field>
      </div>
      {v._p && (  // only when editing a loaded run: both settings change the peak detection
        <div className="form-grid">
          <Field label="Smoothing" hint="Savitzky-Golay keeps peak heights; median removes spikes"><select value={v.smoothMethod} onChange={e => patch({ smoothMethod: e.target.value })}>
            <option value="savgol">Savitzky-Golay</option><option value="mean">Moving average</option><option value="median">Median</option><option value="gauss">Gaussian</option></select></Field>
          <Field label="Smoothing window (points)" hint="odd, 5 or more; empty = automatic. Used for peak detection, the drawn curve stays raw."><input type="number" step="2" min="5" value={v.smooth} onChange={e => patch({ smooth: e.target.value })} /></Field>
          <Field label="Baseline" hint="straight line from the run edges, or following the lowest values"><select value={v.baseline} onChange={e => patch({ baseline: e.target.value })}>
            <option value="linear">Straight line</option><option value="min">Lowest values</option></select></Field>
        </div>
      )}
      <Field label="Buffer pH" hint="with the sequence: net charge and ion-exchange binding check"><input type="number" step="any" value={v.ph} onChange={e => patch({ ph: e.target.value })} /></Field>
      {v.technique === 'SEC' && (
        <div className="form-grid">
          <Field label="Calibration slope" hint="Kav = slope·log10(MW) + intercept"><input type="number" step="any" value={v.slope} onChange={e => patch({ slope: e.target.value })} /></Field>
          <Field label="Intercept"><input type="number" step="any" value={v.intercept} onChange={e => patch({ intercept: e.target.value })} /></Field>
        </div>
      )}
    </>
  )
}

function ChargeCurve({ curve, pi, ph }) {
  const W = 320, H = 130, L = 32, R = 8, T = 8, B = 22
  const xs = curve.map(c => c[0]), ys = curve.map(c => c[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs)
  const m = Math.max(1, ...ys.map(Math.abs)), y0 = -m, y1 = m
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R)
  const Y = v => T + (y1 - v) / (y1 - y0) * (H - T - B)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 420 }} role="img" aria-label="Net charge versus pH">
      <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke="var(--border2)" />
      <polyline fill="none" stroke="var(--blue)" strokeWidth="2" points={curve.map(([a, c]) => `${X(a)},${Y(c)}`).join(' ')} />
      {pi >= x0 && pi <= x1 && <><line x1={X(pi)} x2={X(pi)} y1={T} y2={H - B} stroke="var(--amber)" strokeDasharray="3 3" /><text x={X(pi)} y={T + 9} fontSize="9" fill="var(--amber)" textAnchor="middle">pI {fmt(pi, 1)}</text></>}
      {ph != null && ph >= x0 && ph <= x1 && <line x1={X(ph)} x2={X(ph)} y1={T} y2={H - B} stroke="var(--green)" />}
      {xs.filter((_, i) => i % 2 === 0).map(v => <text key={v} x={X(v)} y={H - 8} fontSize="9" fill="var(--text3)" textAnchor="middle">{v}</text>)}
      <text x={4} y={Y(m) + 3} fontSize="9" fill="var(--text3)">+{fmt(m, 0)}</text>
      <text x={4} y={Y(-m) + 3} fontSize="9" fill="var(--text3)">-{fmt(m, 0)}</text>
      <text x={W - R} y={H - 8} fontSize="9" fill="var(--text3)" textAnchor="end">pH</text>
    </svg>
  )
}

// Say which column is the volume axis, which are curves and which holds fraction names, for tables the automatic reader cannot place
function ColumnMapper({ file, onMapping, toast }) {
  const [pv, setPv] = useState(null)
  const [first, setFirst] = useState(2)  // first data row, 1-based
  const [cols, setCols] = useState({})   // index -> { role: 'ignore'|'axis'|'curve'|'fraction', name, unit }
  const [xunit, setXunit] = useState('ml')
  useEffect(() => {
    setPv(null)
    previewTable(file).then(d => {
      setPv(d)
      const hdr = d.rows.find((r, i) => i < d.rows.length - 1 && r.filter(Boolean).length === d.n_cols) || []
      const below = d.rows[d.rows.indexOf(hdr) + 1] || [], isNum = v => /^-?\d+([.,]\d+)?(e[+-]?\d+)?$/i.test((v || '').trim())
      let fracTaken = false  // a column whose first value is text holds fraction names (the first one) or is ignored
      setCols(Object.fromEntries(hdr.map((h, i) => {
        const text = i > 0 && below[i] && !isNum(below[i])
        const role = i === 0 ? 'axis' : text ? (fracTaken ? 'ignore' : (fracTaken = true, 'fraction')) : 'curve'
        return [i, { role, name: h || `Curve ${i}`, unit: '' }]
      })))
      setFirst(Math.max(d.rows.indexOf(hdr) + 2, 1))
    }).catch(e => toast?.(errMsg(e), 'error'))
  }, [file])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ids = Object.keys(cols)
    const ax = ids.filter(i => cols[i].role === 'axis'), fr = ids.filter(i => cols[i].role === 'fraction')
    const curves = ids.filter(i => cols[i].role === 'curve').map(i => ({ col: Number(i), name: cols[i].name, unit: cols[i].unit }))
    onMapping(ax.length === 1 && curves.length ? { first_row: first - 1, x_col: Number(ax[0]), x_unit: xunit, fraction_col: fr.length ? Number(fr[0]) : null, curves } : null)
  }, [cols, first, xunit])  // eslint-disable-line react-hooks/exhaustive-deps
  if (!pv) return <div style={{ fontSize: 12, color: 'var(--text3)' }}>Reading the table…</div>
  const set = (i, p) => setCols(c => ({ ...c, [i]: { ...c[i], ...p } }))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
      <div style={{ color: 'var(--text3)' }}>Choose what each column is. One volume or time axis, at least one curve.</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}>
          <thead><tr>{Array.from({ length: pv.n_cols }, (_, i) => (
            <th key={i} style={{ padding: 4, verticalAlign: 'top', textAlign: 'left', minWidth: 110 }}>
              <select className="lb-select" aria-label={`Role of column ${i + 1}`} value={cols[i]?.role || 'ignore'} onChange={e => set(i, { role: e.target.value, name: cols[i]?.name || `Curve ${i}`, unit: cols[i]?.unit || '' })}>
                <option value="ignore">Ignore</option><option value="axis">Volume / time axis</option><option value="curve">Curve</option><option value="fraction">Fraction names</option>
              </select>
              {cols[i]?.role === 'curve' && (<>
                <input className="lb-select" aria-label={`Name of column ${i + 1}`} style={{ width: '100%' }} value={cols[i].name} onChange={e => set(i, { name: e.target.value })} />
                <input className="lb-select" aria-label={`Unit of column ${i + 1}`} style={{ width: '100%' }} placeholder="unit, e.g. mAU" value={cols[i].unit} onChange={e => set(i, { unit: e.target.value })} />
              </>)}
              {cols[i]?.role === 'axis' && (
                <select className="lb-select" aria-label="Unit of the axis" value={xunit} onChange={e => setXunit(e.target.value)}><option value="ml">ml</option><option value="min">min</option></select>
              )}
            </th>))}</tr></thead>
          <tbody>{pv.rows.slice(0, 8).map((r, ri) => (
            <tr key={ri} style={{ color: ri + 1 < first ? 'var(--text4)' : 'var(--text)' }}>{r.map((c, ci) => <td key={ci} style={{ padding: '2px 6px', borderTop: '1px solid var(--border)', whiteSpace: 'nowrap', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>{c}</td>)}</tr>))}</tbody>
        </table>
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>First data row
        <input className="lb-select" type="number" min="1" style={{ width: 70 }} value={first} onChange={e => setFirst(Math.max(1, Number(e.target.value) || 1))} />
        <span style={{ color: 'var(--text3)' }}>of {pv.n_rows}, grey rows are skipped</span>
      </label>
    </div>
  )
}

// A260/A280 over the volume as an extra curve, from the two UV channels when the run has both
function withRatio(run, runB, shift = 0, channel = '') {
  if (runB) {  // second run on the main curve's scale, shifted along x
    const c = runB.channels[Object.keys(runB.channels).find(n => n === channel) || Object.keys(runB.channels).find(n => /uv/i.test(n)) || Object.keys(runB.channels)[0]]
    run = { ...run, channels: { ...run.channels, 'Run B': { ...c, x_ml: c.x_ml.map(x => x + shift) } } }
  }
  const find = k => Object.entries(run.channels).find(([n, c]) => n.includes(k) && /uv/i.test(n) && c.x_ml.length > 1)
  const a = find('260'), b = find('280')
  if (!a || !b || run.channels['A260/A280']) return run
  const at = (c, x) => {  // linear interpolation on a sorted x grid
    let lo = 0, hi = c.x_ml.length - 1
    if (x < c.x_ml[0] || x > c.x_ml[hi]) return null
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c.x_ml[m] <= x) lo = m; else hi = m }
    const t = (x - c.x_ml[lo]) / ((c.x_ml[hi] - c.x_ml[lo]) || 1)
    return c.y[lo] + t * (c.y[hi] - c.y[lo])
  }
  const x_ml = [], y = []
  b[1].x_ml.forEach((x, i) => { const v = at(a[1], x); if (v != null && b[1].y[i] >= 5) { x_ml.push(x); y.push(v / b[1].y[i]) } })  // below 5 mAU the ratio is noise
  return x_ml.length > 1 ? { ...run, channels: { ...run.channels, 'A260/A280': { unit: '', x_ml, x_min: null, y } } } : run
}

// Export the chart as SVG/PNG (colours resolved, white background) or the curves as CSV
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}
function chartSvgText() {
  const svg = document.querySelector('svg[aria-label$="chromatogram"]')
  if (!svg) return null
  const cs = getComputedStyle(document.documentElement)
  const txt = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || '#333')
  return txt.replace('<svg ', '<svg style="background:#fff;font-family:sans-serif" ')
}
function exportChart(kind, name) {
  const txt = chartSvgText(); if (!txt) return
  if (kind === 'svg') return download(`${name}.svg`, new Blob([txt], { type: 'image/svg+xml' }))
  const img = new Image(), vb = txt.match(/viewBox="0 0 (\d+) (\d+)"/), w = Number(vb[1]) * 2, h = Number(vb[2]) * 2
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h)
    cv.toBlob(b => download(`${name}.png`, b))
  }
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt)
}
function exportCsv(run, name) {
  // shortcut: the curves as shown (at most 3000 points each), not the full-resolution raw data
  const rows = [['channel', 'unit', 'ml', 'value']]
  for (const [n, c] of Object.entries(run.channels)) c.x_ml.forEach((x, i) => rows.push([`"${n}"`, c.unit || '', x, c.y[i]]))
  download(`${name}.csv`, new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' }))
}

function Chart({ run, analysis, channel, overlays, view, onZoom, showFractions, sel, pools, onToggle }) {
  const W = 900, H = 320, L = 52, R = 16, T = 12, B = 46
  const svgRef = useRef(null)
  const [drag, setDrag] = useState(null)
  const ch = run.channels[channel]
  const { x0, x1, y0, y1 } = useMemo(() => {
    const ys = ch.y.length ? ch.y : [0, 1], xs = ch.x_ml.length ? ch.x_ml : [0, 1]
    let lo = ys[0], hi = ys[0]
    for (const y of ys) { if (y < lo) lo = y; if (y > hi) hi = y }
    for (const n of overlays) if (n.startsWith('Run B') && run.channels[n]) for (const y of run.channels[n].y) { if (y < lo) lo = y; if (y > hi) hi = y }  // Run B shares the scale, so it must fit
    const pad = (hi - lo) * 0.05 || 1
    let xmax = Math.max(...xs)
    for (const n of overlays) if (n.startsWith('Run B') && run.channels[n]) xmax = Math.max(xmax, ...run.channels[n].x_ml)  // Run B may run longer than run A
    return { x0: view ? view.x0 : Math.min(...xs), x1: view ? view.x1 : xmax, y0: lo - pad, y1: hi + pad }
  }, [ch, view, overlays, run])
  const pw = W - L - R
  const X = v => L + ((v - x0) / (x1 - x0 || 1)) * pw
  const Y = v => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B)
  const path = (c, ymin, ymax) => c.x_ml.map((x, i) =>
    `${i ? 'L' : 'M'}${X(x).toFixed(1)},${(T + (1 - (c.y[i] - ymin) / (ymax - ymin || 1)) * (H - T - B)).toFixed(1)}`).join('')
  const ticks = Array.from({ length: 6 }, (_, i) => x0 + ((x1 - x0) * i) / 5)
  const toSvgX = e => { const r = svgRef.current.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W }
  // every fraction with its original index and end volume (it runs until the next one starts)
  const bands = useMemo(() => {
    const all = (run.fractions || []).map((f, i) => ({ ...f, i })).sort((a, b) => a.ml - b.ml)
    const steps = all.slice(1).map((f, k) => f.ml - all[k].ml).filter(d => d > 0).sort((a, b) => a - b)
    const last = steps.length ? steps[Math.floor(steps.length / 2)] : 1
    return all.map((f, k) => ({ ...f, end: all[k + 1] ? all[k + 1].ml : f.ml + last }))
  }, [run.fractions])
  const fr = bands.filter(f => f.end >= x0 && f.ml <= x1)
  const labelEvery = Math.max(1, Math.ceil(fr.length / Math.max(1, pw / 44)))
  const poolOf = i => (pools || []).findIndex(p => p.fractions.includes(i))

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${channel} chromatogram`}
        style={{ width: '100%', minWidth: 520, height: 'auto', display: 'block', cursor: 'crosshair', touchAction: 'none', userSelect: 'none' }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const x = toSvgX(e); setDrag({ a: x, b: x }) }}
        onPointerMove={e => drag && setDrag({ ...drag, b: toSvgX(e) })}
        onPointerUp={() => {
          if (drag && Math.abs(drag.b - drag.a) <= 8 && showFractions && onToggle) {
            const ml = x0 + ((Math.min(Math.max(drag.b, L), W - R) - L) / pw) * (x1 - x0)
            const hit = bands.find(f => ml >= f.ml && ml < f.end)
            if (hit) onToggle(hit.i)
          }
          if (drag && Math.abs(drag.b - drag.a) > 8) {
            const ml = px => x0 + ((Math.min(Math.max(px, L), W - R) - L) / pw) * (x1 - x0)
            onZoom(Math.min(ml(drag.a), ml(drag.b)), Math.max(ml(drag.a), ml(drag.b)))
          }
          setDrag(null)
        }}
        onDoubleClick={() => onZoom(null)}>
        {(analysis.peaks || []).filter(p => p.end_ml >= x0 && p.start_ml <= x1).map(p => (
          <g key={p.idx}>
            <rect x={X(Math.max(p.start_ml, x0))} y={T} width={Math.max(1, X(Math.min(p.end_ml, x1)) - X(Math.max(p.start_ml, x0)))}
              height={H - T - B} fill="var(--blue)" opacity="0.08" />
            {p.apex_ml >= x0 && p.apex_ml <= x1 && <text x={X(p.apex_ml)} y={T + 10} fontSize="11" textAnchor="middle" fill="var(--text3)">{p.idx + 1}</text>}
          </g>
        ))}
        {overlays.map((n, i) => {
          const c = run.channels[n]
          let lo = Infinity, hi = -Infinity
          for (const y of c.y) { if (y < lo) lo = y; if (y > hi) hi = y }
          if (n.startsWith('Run B')) return <path key={n} d={path(c, y0, y1)} fill="none" stroke="var(--red)" strokeWidth="1.3" strokeDasharray="5 3" opacity="0.85" />  // same scale as the main curve
          return <path key={n} d={path(c, lo, hi)} fill="none" stroke={OVERLAY_COLORS[i % 3]} strokeWidth="1.2" opacity="0.75" />
        })}
        <path d={path(ch, y0, y1)} fill="none" stroke="var(--blue)" strokeWidth="1.5" />
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--border2)" />
        <line x1={L} y1={T} x2={L} y2={H - B} stroke="var(--border2)" />
        {ticks.map(t => <text key={t} x={X(t)} y={H - 4} fontSize="11" textAnchor="middle" fill="var(--text3)">{fmt(t, 0)}</text>)}
        <text x={W - R} y={H - 18} fontSize="11" textAnchor="end" fill="var(--text3)">ml</text>
        <text x={L - 6} y={T + 8} fontSize="11" textAnchor="end" fill="var(--text3)">{fmt(y1, 0)}</text>
        <text x={L - 6} y={H - B} fontSize="11" textAnchor="end" fill="var(--text3)">{fmt(y0, 0)}</text>
        <text x={L - 6} y={T + (H - T - B) / 2} fontSize="11" textAnchor="end" fill="var(--text3)">{ch.unit}</text>
        <g fontSize="11" fill="var(--text2)" aria-hidden="true">
          {[{ n: channel, c: 'var(--blue)', d: '', note: '' }, ...overlays.map((n, i) => n.startsWith('Run B')
            ? { n, c: 'var(--red)', d: '5 3', note: ' (same scale)' } : { n, c: OVERLAY_COLORS[i % 3], d: '', note: ' (own scale)' })].map((it, k) => (
            <g key={it.n} transform={`translate(${W - R - 190}, ${T + 6 + k * 14})`}>
              <line x1="0" x2="18" y1="0" y2="0" stroke={it.c} strokeWidth="2" strokeDasharray={it.d} />
              <text x="24" y="4">{it.n}{it.note}</text>
            </g>))}
        </g>
        {showFractions && fr.map((f, k) => {
          const xa = Math.max(L, X(f.ml)), xb = Math.min(W - R, X(f.end)), pi = poolOf(f.i), chosen = (sel || []).includes(f.i)
          return (
            <g key={f.i}>
              <rect x={xa} y={H - B} width={Math.max(1, xb - xa)} height="10" fill="var(--blue)" opacity={k % 2 ? 0.18 : 0.06} />
              {pi >= 0 && <rect x={xa} y={T} width={Math.max(1, xb - xa)} height={H - T - B} fill={POOL_COLORS[pi % 4]} opacity="0.16" />}
              {pi >= 0 && <rect x={xa} y={H - B - 5} width={Math.max(1, xb - xa)} height="5" fill={POOL_COLORS[pi % 4]} />}
              {chosen && <rect x={xa} y={T} width={Math.max(1, xb - xa)} height={H - T - B} fill="var(--text2)" fillOpacity="0.08" stroke="var(--text2)" strokeDasharray="3 2" />}
              {k % labelEvery === 0 && <text x={xa + 2} y={H - B + 20} fontSize="9" fill={chosen ? 'var(--text)' : 'var(--text3)'} fontWeight={chosen ? 700 : 400}>{f.name}</text>}
            </g>
          )
        })}
        {showFractions && (pools || []).map((pl, pi) => {
          const first = bands.filter(b => pl.fractions.includes(b.i) && b.end >= x0 && b.ml <= x1)[0]
          return first ? <text key={pi} x={Math.max(L, X(first.ml)) + 3} y={T + 22} fontSize="11" fontWeight="600" fill={POOL_COLORS[pi % 4]}>{pl.name}</text> : null
        })}
        {drag && <rect x={Math.min(drag.a, drag.b)} y={T} width={Math.abs(drag.b - drag.a)} height={H - T - B} fill="var(--blue)" opacity="0.15" />}
      </svg>
    </div>
  )
}

// Peak table exported from UNICORN (or any table with Retention and Area/Height) next to LaBook's own detection
function PeakTableCard({ run, onRun, toast }) {
  const pt = run.peak_table
  const go = fn => fn().then(r => { onRun(r); toast?.('Peak table updated') }).catch(e => toast?.(errMsg(e), 'error'))
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <div className="card-header" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 13 }}>Peak table from the instrument software</strong>
        <span style={{ display: 'flex', gap: 6 }}>
          <label className="btn btn-xs" style={{ cursor: 'pointer', position: 'relative' }}>
            <Upload size={11} aria-hidden="true" /> {pt ? 'Replace table…' : 'Add table…'}
            <input type="file" accept=".txt,.csv,.tsv,.xlsx" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) go(() => uploadPeakTable(run.id, f)) }} />
          </label>
          {pt && <button className="btn btn-danger btn-xs" aria-label="Remove peak table" onClick={() => go(() => deletePeakTable(run.id))}><Trash2 size={11} /></button>}
        </span>
      </div>
      {!pt && <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text3)' }}>
        Optional. Export the peak table as text or Excel (Retention, Area, Height) to check LaBook's own peaks against it. A different baseline or different peak limits show up as a difference.
      </div>}
      {pt && (
        <div style={{ padding: '8px 10px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ color: pt.ok ? 'var(--green)' : 'var(--amber)' }}>{pt.ok ? 'LaBook and the table agree.' : 'LaBook and the table differ:'}</div>
          {pt.rows.map((r, i) => (
            <div key={i} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {r.table.name || `Peak ${i + 1}`} at {fmt(r.table.retention)} ml{r.own ? `, LaBook ${fmt(r.own.apex_ml)} ml` : ''}
              {r.alerts.map((t, j) => <div key={j} style={{ color: 'var(--amber)', marginLeft: 12 }}>{t}</div>)}
            </div>
          ))}
          {pt.only_own.map((o, i) => <div key={i} style={{ color: 'var(--amber)' }}>Peak at {fmt(o.apex_ml)} ml: {o.alerts[0]}</div>)}
        </div>
      )}
    </div>
  )
}

// Hand-picked integration window; starts from the zoomed range
function WindowCard({ run, view, runB, shift, toast }) {
  const [x, setX] = useState({ a: '', b: '' })
  const [res, setRes] = useState(null)
  useEffect(() => { if (view) setX({ a: view.x0.toFixed(2), b: view.x1.toFixed(2) }) }, [view])
  useEffect(() => { setRes(null) }, [run.id])
  const go = () => Number(x.a) >= Number(x.b) ? toast?.('The window start must be smaller than its end', 'error') : Promise.all([chromWindow(run.id, Number(x.a), Number(x.b)),
    runB ? chromWindow(runB.id, Number(x.a) - shift, Number(x.b) - shift) : null])
    .then(([a, b]) => setRes({ ...a, b })).catch(e => { setRes(null); toast?.(errMsg(e), 'error') })
  return (
    <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <strong style={{ fontSize: 13 }}>Integration window</strong>
      <div style={{ fontSize: 12, color: 'var(--text3)' }}>Area above the straight line between the window ends. Drag on the chart to zoom, the range is taken over.</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
        <div className="form-group"><label>Start (ml)</label><input aria-label="Window start (ml)" type="number" step="any" style={{ width: 90 }} value={x.a} onChange={e => setX({ ...x, a: e.target.value })} /></div>
        <div className="form-group"><label>End (ml)</label><input aria-label="Window end (ml)" type="number" step="any" style={{ width: 90 }} value={x.b} onChange={e => setX({ ...x, b: e.target.value })} /></div>
        <button className="btn btn-sm btn-primary" disabled={x.a === '' || x.b === ''} onClick={go}>Integrate</button>
      </div>
      {res && (
        <div style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', display: 'flex', flexWrap: 'wrap', gap: '2px 16px' }}>
          <span>Area {fmt(res.area)} {res.unit}·ml</span><span>Apex {fmt(res.apex_ml)} ml</span><span>Height {fmt(res.height)} {res.unit}</span>
          <span>FWHM {fmt(res.fwhm_ml)} ml</span><span>Volume {fmt(res.volume_ml)} ml</span>
          {res.a260_a280 != null && <span>A260/A280 {fmt(res.a260_a280)}</span>}
          {res.mass_mg != null && <span>Protein {fmt(res.mass_mg)} mg ({fmt(res.conc_mg_ml)} mg/ml)</span>}
          {res.b && <span>Run B area {fmt(res.b.area)} ({res.area ? `B/A ${fmt(res.b.area / res.area)}` : '–'})</span>}
          {res.warnings.map((w, i) => <span key={i} style={{ color: 'var(--text3)', flexBasis: '100%' }}>{w}</span>)}
        </div>
      )}
    </div>
  )
}

function PoolStats({ st }) {
  if (!st) return <div style={{ fontSize: 12, color: 'var(--text3)' }}>No statistics for this pool.</div>
  const bits = [`${fmt(st.volume_ml, 1)} ml in ${st.fractions.length} fractions`]
  if (st.coverage_pct != null) bits.push(`covers ${fmt(st.coverage_pct, 0)}% of peak ${st.main_peak_idx + 1}`)
  if (st.uv_share_pct != null) bits.push(`UV share ${fmt(st.uv_share_pct, 0)}%`)
  if (st.conc_mg_ml != null) bits.push(`${fmt(st.conc_mg_ml, 2)} mg/ml, ${fmt(st.mass_mg, 2)} mg`)
  if (st.a260_a280 != null) bits.push(`A260/A280 ${fmt(st.a260_a280, 2)}`)
  if (st.cond_ms_cm != null) bits.push(`${fmt(st.cond_ms_cm, 1)} mS/cm`)
  return (
    <div style={{ fontSize: 12, color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>
      {bits.join(' · ')}
      {(st.warnings || []).map((w, i) => <div key={i} style={{ color: 'var(--text3)' }}>{w}</div>)}
    </div>
  )
}

function MethodReport({ report }) {
  const entries = Object.entries(report || {})
  const findings = Array.isArray(report?.findings) ? report.findings : []
  const facts = entries.filter(([k, v]) => k !== 'findings' && v != null && ['number', 'string', 'boolean'].includes(typeof v))
  const warnings = Array.isArray(report?.warnings) ? report.warnings : []
  if (!findings.length && !facts.length && !warnings.length) return null
  return (
    <div className="card" style={{ padding: 14, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <strong>Findings for this column type</strong>
      {findings.map((t, i) => <div key={i}>• {t}</div>)}
      {warnings.map((t, i) => <div key={i} style={{ color: 'var(--amber)' }}>{t}</div>)}
      {facts.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 12, color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>
          {facts.map(([k, v]) => <span key={k}>{label(k)}: <b>{typeof v === 'number' ? fmt(v, Math.abs(v) >= 100 ? 0 : 2) : String(v)}</b></span>)}
        </div>
      )}
    </div>
  )
}

export function ChromatographyTool({ toast, projectId }) {
  const [runs, setRuns] = useState([])
  const [protocols, setProtocols] = useState([])
  const [cols, setCols] = useState(null)
  const [run, setRun] = useState(null)
  const [view, setView] = useState(null)
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [form, setForm] = useState({ name: '', seq: '', protocol: '' })
  const [mf, setMf] = useState(EMPTY)
  const [ed, setEd] = useState(EMPTY)
  const [edSeq, setEdSeq] = useState('')
  const [protein, setProtein] = useState(null)
  const [overlays, setOverlays] = useState([])
  const [mapOpen, setMapOpen] = useState(false)
  const [mapping, setMapping] = useState(null)
  const [runB, setRunB] = useState(null)  // { id, name, data } second run drawn dashed on the same scale
  const [shift, setShift] = useState(0)
  const [showFractions, setShowFractions] = useState(true)
  const [protoName, setProtoName] = useState('')
  const [sel, setSel] = useState([])
  const [range, setRange] = useState('')
  const [poolName, setPoolName] = useState('')
  const [preview, setPreview] = useState(null)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const load = () => {
    if (!projectId) return
    getChromRuns(projectId).then(setRuns).catch(e => toast?.(errMsg(e), 'error'))
    getChromProtocols(projectId).then(setProtocols).catch(e => toast?.(errMsg(e), 'error'))
  }
  useEffect(() => { setRun(null); setView(null); setRunB(null); load() }, [projectId])
  useEffect(() => { getChromColumns().then(setCols).catch(() => setCols(null)) }, [])

  // Link to Protein-Purification: MW, pI, tags, strategy and suggested columns for the pasted sequence
  useEffect(() => {
    const s = form.seq.trim()
    if (!s) { setProtein(null); return }
    const t = setTimeout(() => chromProtein(s).then(setProtein).catch(() => setProtein(null)), 400)
    return () => clearTimeout(t)
  }, [form.seq])

  const show = r => { setRunB(null); setShift(0); setRun(r); setSel([]); setPreview(null); setView(null); setEd(fromSettings(r.settings)); setEdSeq(r.protein_seq || '') }
  const open = id => getChromRun(id).then(r => { show(r); setOverlays([]) }).catch(e => toast?.(errMsg(e), 'error'))

  // live statistics for the fractions currently selected on the chromatogram
  useEffect(() => {
    if (!run || sel.length === 0) { setPreview(null); return }
    const t = setTimeout(() => previewChromPool(run.id, sel).then(setPreview).catch(() => setPreview(null)), 250)
    return () => clearTimeout(t)
  }, [sel, run?.id])

  const toggle = i => setSel(s => s.includes(i) ? s.filter(x => x !== i) : [...s, i].sort((a, b) => a - b))
  const applyRange = () => {
    const ord = (run.run.fractions || []).map((f, i) => ({ n: String(f.name), i, ml: f.ml })).sort((a, b) => a.ml - b.ml)
    const pick = new Set()
    for (const t of range.split(/[,\s]+/).filter(Boolean)) {
      const m = t.match(/^(.+?)[-–](.+)$/)
      if (m) {
        const a = ord.findIndex(f => f.n === m[1]), b = ord.findIndex(f => f.n === m[2])
        if (a >= 0 && b >= 0) for (let k = Math.min(a, b); k <= Math.max(a, b); k++) pick.add(ord[k].i)
      } else { const f = ord.find(f => f.n === t); if (f) pick.add(f.i) }
    }
    if (pick.size === 0) toast?.('No fraction with that name in this run', 'error')
    setSel([...pick].sort((a, b) => a - b))
  }
  const writePools = async pools => {
    try {
      const out = await saveChromPools(run.id, pools)
      setRun(p => ({ ...p, pools: out, settings: { ...p.settings, pools } }))
    } catch (e) { toast?.(errMsg(e), 'error') }
  }
  const savePool = async () => {
    const pools = [...run.pools.map(p => ({ name: p.name, fractions: p.fractions })),
      { name: poolName.trim() || `Pool ${run.pools.length + 1}`, fractions: sel }]
    await writePools(pools); setSel([]); setPoolName('')
  }
  const removePool = i => writePools(run.pools.filter((_, k) => k !== i).map(p => ({ name: p.name, fractions: p.fractions })))
  const namesOf = idx => idx.map(i => run.run.fractions[i]?.name).filter(n => n != null)

  const zoomTo = async (x0, x1) => {
    if (x0 == null) { setView(null); return getChromRun(run.id).then(r => setRun(p => ({ ...p, run: r.run }))).catch(() => {}) }
    setView({ x0, x1 })
    getChromRun(run.id, x0, x1).then(r => setRun(p => ({ ...p, run: r.run }))).catch(e => toast?.(errMsg(e), 'error'))
  }

  const upload = async () => {
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    fd.append('name', form.name.trim())
    fd.append('protein_seq', form.seq.trim())
    if (mapOpen && mapping) fd.append('mapping', JSON.stringify(mapping))
    const s = toSettings(mf)
    for (const [k, v] of [['vo_ml', s.vo_ml], ['vt_ml', s.vt_ml], ['column_cv_ml', s.column_cv_ml], ['path_cm', s.path_cm], ['buffer_ph', s.buffer_ph],
      ['technique', s.technique], ['column_id', s.column_id], ['protocol_id', form.protocol]])
      if (v != null && v !== '') fd.append(k, v)
    setBusy(true)
    try {
      show(await uploadChromRun(projectId, fd)); setOverlays([]); setFile(null); setMapOpen(false); setMapping(null); setForm(f => ({ ...f, name: '' })); load()
      toast?.('Run analysed', 'success')
    } catch (e) { toast?.(errMsg(e), 'error') }
    setBusy(false)
  }

  const reanalyze = async patch => {
    try { show(await reanalyzeChromRun(run.id, { channel: run.settings.channel, params: run.settings.params || {}, ...toSettings(ed), protein_seq: edSeq.trim(), ...patch })); load(); toast?.('Analysis updated') }
    catch (e) { toast?.(errMsg(e), 'error') }
  }
  const compareWith = async pid => {
    try { await compareChromRun(run.id, Number(pid)); open(run.id); load() }
    catch (e) { toast?.(errMsg(e), 'error') }
  }
  const remove = async () => {
    if (!confirm('Delete this run?')) return
    await deleteChromRun(run.id).catch(e => toast?.(errMsg(e), 'error'))
    setRun(null); load()
  }
  const saveProtocol = async () => {
    const c = cols?.columns.find(x => x.id === run.settings.column_id)
    try {
      await createChromProtocol(projectId, { name: protoName.trim() || run.name, from_run_id: run.id, protein_seq: run.protein_seq || '', column_name: c?.name || cols?.techniques[run.settings.technique] || '' })
      setProtoName(''); load(); toast?.('Reference protocol saved', 'success')
    } catch (e) { toast?.(errMsg(e), 'error') }
  }
  const removeProtocol = async p => {
    if (!confirm(`Delete protocol "${p.name}"?`)) return
    await deleteChromProtocol(p.id).catch(e => toast?.(errMsg(e), 'error')); load()
  }
  const useColumn = c => {
    const vol = c.formats?.length === 1 ? c.formats[0].volume_ml : null
    setMf(m => ({ ...m, technique: c.technique, columnId: c.id, ...(vol ? { cv: vol, vt: c.technique === 'SEC' ? vol : m.vt } : {}) }))
  }

  if (!projectId) return <div className="card" style={{ padding: 16, color: 'var(--text3)' }}>Open a project to analyse chromatograms.</div>

  const a = run?.analysis, cmp = run?.comparison
  const rrun = run ? withRatio(run.run, runB?.data.run, shift, run.settings.channel) : null
  const others = run ? Object.keys(rrun.channels).filter(n => n !== run.settings.channel && n !== 'Run B') : []
  const has = k => a?.peaks?.some(p => p[k] != null)
  const steps = protein?.strategy?.steps || []

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 280px', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="card chrom-form" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 13 }}>New run</strong>
          <label className="btn" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> {file ? file.name : 'Choose .res, CSV or Excel file…'}
            <input type="file" accept=".res,.csv,.txt,.tsv,.xlsx" onChange={e => { setFile(e.target.files?.[0] || null); setMapOpen(false); setMapping(null) }} style={{ display: 'none' }} />
          </label>
          {file && !/\.res$/i.test(file.name) && (
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
              <input type="checkbox" checked={mapOpen} onChange={e => { setMapOpen(e.target.checked); if (!e.target.checked) setMapping(null) }} /> Assign the columns myself
            </label>
          )}
          {file && mapOpen && <ColumnMapper file={file} onMapping={setMapping} toast={toast} />}
          <Field label="Name"><input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. SEC pool 1" /></Field>
          <Field label="Target protein sequence (optional)">
            <textarea value={form.seq} onChange={e => set('seq', e.target.value)} className="input-mono" rows={3} placeholder="FASTA or plain sequence" />
          </Field>
          {protein && (
            <div style={{ fontSize: 12, color: 'var(--text2)' }} className="input-mono">
              {fmt(protein.mw_da / 1000, 1)} kDa · pI {fmt(protein.pi, 2)} · ε280 {protein.eps280_reduced}
              {protein.tags?.length ? ` · tags: ${protein.tags.map(t => `${t.tag.name.split(' (')[0]} (${t.terminus})`).join(', ')}` : ''}
            </div>
          )}
          {steps.length > 0 && (
            <details style={{ fontSize: 12 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Purification strategy for this protein</summary>
              <ol style={{ margin: '6px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {steps.map((s, i) => <li key={i}><b>{s.stage}:</b> {s.title}<div style={{ color: 'var(--text3)' }}>{(s.description || '').slice(0, 180)}{(s.description || '').length > 180 ? '…' : ''}</div></li>)}
              </ol>
              {protein.suggested_columns?.length > 0 && (
                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {protein.suggested_columns.map(c => <button key={c.id} type="button" className="btn btn-xs" onClick={() => useColumn(c)}>Use {c.name}</button>)}
                </div>
              )}
            </details>
          )}
          <MethodFields v={mf} set={setMf} cols={cols} />
          <Field label="Compare with protocol">
            <select value={form.protocol} onChange={e => set('protocol', e.target.value)}>
              <option value="">None</option>
              {protocols.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <button className="btn btn-primary btn-full" disabled={!file || busy || (mapOpen && !mapping)} onClick={upload}>
            {busy ? <span className="spinner" /> : <Upload size={14} />} Analyse…
          </button>
        </div>

        <div className="card">
          <div className="card-header"><strong style={{ fontSize: 13 }}>Runs</strong></div>
          {runs.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--text3)' }}>No runs yet. Upload a UNICORN .res file or CSV export.</div>}
          {runs.map(r => (
            <button key={r.id} onClick={() => open(r.id)} className="btn btn-ghost"
              style={{ width: '100%', justifyContent: 'space-between', borderRadius: 0, background: run?.id === r.id ? 'var(--surface2)' : undefined }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <FileText size={13} /> {r.name}
              </span>
              <span style={{ fontSize: 11, color: r.verdict ? VERDICT[r.verdict] : 'var(--text4)' }}>{r.verdict || `${r.n_peaks} ${r.n_peaks === 1 ? 'peak' : 'peaks'}`}</span>
            </button>
          ))}
        </div>

        <div className="card">
          <div className="card-header"><strong style={{ fontSize: 13 }}>Reference protocols</strong></div>
          {protocols.length === 0 && <div style={{ padding: 14, fontSize: 13, color: 'var(--text3)' }}>Open a good run and save it as a reference protocol to compare later runs.</div>}
          {protocols.map(p => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 14px', fontSize: 13 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}{p.column_name ? ` · ${p.column_name}` : ''}</span>
              <button className="btn btn-danger btn-xs" aria-label={`Delete protocol ${p.name}`} onClick={() => removeProtocol(p)}><Trash2 size={11} /></button>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex: '3 1 420px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        {!run && <div className="card" style={{ padding: 24, color: 'var(--text3)', fontSize: 13 }}>Select a run or upload a new one.</div>}
        {run && (
          <>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <strong style={{ fontSize: 14 }}>{run.name}{run.settings.technique && cols ? ` · ${cols.techniques[run.settings.technique] || ''}` : ''}</strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="lb-select" aria-label="Channel" value={run.settings.channel} onChange={e => reanalyze({ channel: e.target.value })}>
                    {Object.keys(run.run.channels).map(n => <option key={n}>{n}</option>)}
                  </select>
                  <button className="btn btn-danger btn-sm" onClick={remove}><Trash2 size={12} /> Delete…</button>
                </div>
              </div>
              <Chart run={rrun} analysis={a} channel={run.settings.channel} overlays={runB ? [...overlays, 'Run B'] : overlays} view={view}
                onZoom={zoomTo} showFractions={showFractions} sel={sel} pools={run.pools || []} onToggle={toggle} />
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, marginTop: 6, alignItems: 'center' }}>
                <span style={{ color: 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><ZoomIn size={12} /> Drag on the chart to zoom, double-click to reset</span>
                {view && <button className="btn btn-xs" onClick={() => zoomTo(null)}>Reset zoom</button>}
                <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>Compare with
                  <select className="lb-select" aria-label="Compare with another run" value={runB?.id || ''} onChange={e => {
                    setShift(0)
                    if (!e.target.value) return setRunB(null)
                    getChromRun(Number(e.target.value)).then(d => setRunB({ id: d.id, name: d.name, data: d })).catch(err => toast?.(errMsg(err), 'error'))
                  }}>
                    <option value="">no run</option>
                    {runs.filter(r => r.id !== run.id).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </label>
                {runB && (
                  <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                    <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>Shift B (ml)
                      <input type="number" step="0.1" aria-label="Shift run B along the volume (ml)" style={{ width: 70 }} value={shift} onChange={e => setShift(Number(e.target.value) || 0)} />
                    </label>
                    <button className="btn btn-xs" title="Move B so its tallest peak lies on the tallest peak of this run" onClick={() => {
                      const top = d => (d.analysis.peaks || []).reduce((m, p) => (!m || p.height > m.height ? p : m), null)
                      const a1 = top(run), b1 = top(runB.data)
                      if (a1 && b1) setShift(Number((a1.apex_ml - b1.apex_ml).toFixed(2)))
                    }}>Align tallest peaks</button>
                  </span>
                )}
                <span style={{ display: 'inline-flex', gap: 4 }}>
                  <button className="btn btn-xs" onClick={() => exportChart('png', run.name)}>PNG</button>
                  <button className="btn btn-xs" onClick={() => exportChart('svg', run.name)}>SVG</button>
                  <button className="btn btn-xs" onClick={() => exportCsv(rrun, run.name)}>CSV</button>
                </span>
                <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <input type="checkbox" checked={showFractions} onChange={e => setShowFractions(e.target.checked)} /> Fractions
                </label>
                {others.map(n => (
                  <label key={n} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input type="checkbox" checked={overlays.includes(n)}
                      onChange={e => setOverlays(o => e.target.checked ? [...o, n] : o.filter(x => x !== n))} />
                    <span aria-hidden="true" style={{ width: 12, height: 3, background: OVERLAY_COLORS[overlays.indexOf(n) % 3] || 'var(--text4)', opacity: overlays.includes(n) ? 1 : 0.3 }} /> {n}
                  </label>
                ))}
              </div>
            </div>

            {run.target && (
              <div className="card" style={{ padding: 14, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong>Target protein (from the sequence)</strong>
                <div className="input-mono" style={{ fontSize: 12 }}>
                  {run.target.length} aa · {fmt(run.target.mw_da / 1000, 1)} kDa · pI {fmt(run.target.pi, 2)} · ε280 {run.target.eps280}
                  {run.target.tags.length ? ` · ${run.target.tags.join(', ')}` : ''}
                </div>
                {run.target.charge_at_ph != null && (
                  <div>Net charge at pH {run.target.buffer_ph}: <b>{run.target.charge_at_ph > 0 ? '+' : ''}{fmt(run.target.charge_at_ph, 1)}</b></div>
                )}
                <ChargeCurve curve={run.target.charge_curve} pi={run.target.pi} ph={run.target.buffer_ph} />
                <div style={{ fontSize: 11, color: 'var(--text4)' }}>Net charge per pH by Henderson-Hasselbalch with Bjellqvist pKa values (free sequence, no folding or modifications). pH 3-11; dashed line = pI, green line = buffer pH.</div>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>Anion exchanger: works above the pI (negative charge). Cation exchanger: works below the pI (positive charge).</div>
              </div>
            )}

            {(run.run.fractions || []).length > 0 && (
              <div className="card chrom-form" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Pool fractions</strong>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>Click fractions in the chromatogram, or type names or ranges such as 12-18, 21.</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input aria-label="Fractions to select" placeholder="12-18, 21" value={range} onChange={e => setRange(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && applyRange()} style={{ maxWidth: 200 }} />
                  <button className="btn btn-sm" onClick={applyRange}>Select</button>
                  {sel.length > 0 && <button className="btn btn-sm btn-ghost" onClick={() => setSel([])}>Clear selection</button>}
                </div>
                {sel.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 13 }}>Selected: {namesOf(sel).join(', ')}</div>
                    <PoolStats st={preview} />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input aria-label="Pool name" placeholder="Pool name" value={poolName} onChange={e => setPoolName(e.target.value)} style={{ maxWidth: 200 }} />
                      <button className="btn btn-primary btn-sm" onClick={savePool}><Save size={12} /> Save pool…</button>
                    </div>
                  </div>
                )}
                {(run.pools || []).map((pl, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border)', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: POOL_COLORS[i % 4], marginRight: 6 }} />
                        {pl.name} <span style={{ fontWeight: 400, color: 'var(--text3)' }}>({fracRange(namesOf(pl.fractions))})</span>
                      </span>
                      <button className="btn btn-danger btn-xs" aria-label={`Delete pool ${pl.name}`} onClick={() => confirm(`Delete pool "${pl.name}"?`) && removePool(i)}><Trash2 size={11} /></button>
                    </div>
                    <PoolStats st={pl.stats} />
                  </div>
                ))}
              </div>
            )}

            <details className="card" style={{ padding: 14 }}>
              <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Column and analysis settings</summary>
              <div className="chrom-form" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10, maxWidth: 420 }}>
                <MethodFields v={ed} set={setEd} cols={cols} />
                <Field label="Target protein sequence">
                  <textarea value={edSeq} onChange={e => setEdSeq(e.target.value)} className="input-mono" rows={3} />
                </Field>
                <button className="btn btn-primary btn-sm" onClick={() => reanalyze({})}>Re-analyse…</button>
              </div>
            </details>

            {(a.summary?.warnings?.length > 0) && (
              <div className="card" style={{ padding: 12, fontSize: 13, color: 'var(--amber)' }}>
                {a.summary.warnings.map((w, i) => <div key={i}>{w}</div>)}
              </div>
            )}

            <MethodReport report={a.method_report} />

            <WindowCard run={run} view={view} runB={runB} shift={shift} toast={toast} />

            <PeakTableCard run={run} onRun={r => { setRun(r) }} toast={toast} />

            <div className="card" style={{ overflowX: 'auto' }}>
              <div className="card-header"><strong style={{ fontSize: 13 }}>Peaks</strong></div>
              <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}>
                <thead><tr style={{ textAlign: 'left', color: 'var(--text3)' }}>
                  {['#', 'Ve (ml)', 'Height', 'Area %', 'Tailing T', 'As', 'N', 'Kav', ...(has('segment') ? ['Segment'] : []), ...(has('b_pct') ? ['%B'] : []), ...(has('cond_ms_cm') ? ['mS/cm'] : []), ...(has('apparent_mw_da') ? ['App. MW (kDa)'] : []), 'Fractions', 'Flags'].map(h => <th key={h} style={{ padding: '6px 10px' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {(a.peaks || []).map(p => (
                    <tr key={p.idx} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 10px' }}>
                        <button className="btn btn-ghost btn-xs" title="Zoom to this peak" aria-label={`Zoom to peak ${p.idx + 1}`}
                          onClick={() => { const w = p.end_ml - p.start_ml; zoomTo(p.start_ml - w, p.end_ml + w) }}>{p.idx + 1}</button>
                      </td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.apex_ml)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.height, 1)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.pct_area, 1)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.tailing_usp)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.asymmetry_10)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.plates, 0)}</td>
                      <td style={{ padding: '6px 10px' }}>{fmt(p.kav)}</td>
                      {has('segment') && <td style={{ padding: '6px 10px' }}>{p.segment || '–'}</td>}
                      {has('b_pct') && <td style={{ padding: '6px 10px' }}>{fmt(p.b_pct, 0)}</td>}
                      {has('cond_ms_cm') && <td style={{ padding: '6px 10px' }}>{fmt(p.cond_ms_cm, 1)}</td>}
                      {has('apparent_mw_da') && <td style={{ padding: '6px 10px' }}>{p.apparent_mw_da != null ? fmt(p.apparent_mw_da / 1000, 1) : '–'}{p.mw_flag ? ` (${label(p.mw_flag)})` : ''}</td>}
                      <td style={{ padding: '6px 10px' }}>{fracRange(p.fractions)}</td>
                      <td style={{ padding: '6px 10px' }}>{(p.flags || []).join(', ').replaceAll('_', ' ')}</td>
                    </tr>
                  ))}
                  {(a.peaks || []).length === 0 && <tr><td colSpan={14} style={{ padding: 12, color: 'var(--text3)' }}>No peaks found in this channel.</td></tr>}
                </tbody>
              </table>
              {(a.pairs || []).length > 0 && (
                <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text2)' }}>
                  Resolution: {a.pairs.map(p => `${p.a + 1}/${p.b + 1} Rs ${fmt(p.resolution)}`).join(' · ')}
                </div>
              )}
            </div>

            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Protocol</strong>
              {cmp?.verdict && (
                <div style={{ fontSize: 13 }}>
                  <span style={{ color: VERDICT[cmp.verdict], fontWeight: 600 }}>{cmp.verdict.toUpperCase()}</span>
                  {(cmp.alerts || []).map((t, i) => <div key={i} style={{ color: 'var(--text2)' }}>{t}</div>)}
                  {(cmp.missing || []).length > 0 && <div style={{ color: 'var(--red)' }}>Missing peaks: {cmp.missing.length}</div>}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select className="lb-select" aria-label="Compare with protocol" value={run.protocol_id || ''} onChange={e => e.target.value && compareWith(e.target.value)}>
                  <option value="">Compare with…</option>
                  {protocols.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input aria-label="Protocol name" placeholder="Protocol name" value={protoName} onChange={e => setProtoName(e.target.value)} />
                <button className="btn btn-sm" onClick={saveProtocol}><Save size={12} /> Save as reference…</button>
              </div>
            </div>
          </>
        )}
      </div>
      <div style={{ flex: '1 1 100%', minWidth: 0, fontSize: 12, color: 'var(--text3)' }}>
        Purification steps, tests and the reference comparison are in Wet lab → Purification.
      </div>
    </div>
  )
}
