import { useState } from 'react'
import { bedVolumeMl, linearVelocity, flowFromLinear, runTimeMin, mwFromMass } from '../utils/columnCalc'

// ── Lab calculators ─────────────────────────────────────────────────────────
const CONC_TO_MOLAR = { mM: 1e-3, 'µM': 1e-6, nM: 1e-9 }
const VOL_TO_L = { L: 1, mL: 1e-3, 'µL': 1e-6 }
const MASS_TO_G = { g: 1, mg: 1e-3, 'µg': 1e-6 }

function formatNum(n) {
  if (n === null || n === undefined || !isFinite(n)) return null
  if (Math.abs(n) !== 0 && (Math.abs(n) >= 1e7 || Math.abs(n) < 0.001)) return n.toExponential(3)
  return parseFloat(n.toFixed(n >= 1000 ? 1 : 4)).toString()
}

const calcLabel = { fontSize:11, fontWeight:600, color:'var(--text4)', marginBottom:3, display:'block' }
const calcInput = { width:'100%', padding:'6px 8px', fontSize:13, border:'1px solid var(--border)', borderRadius:'var(--r)' }
const calcRow = { display:'flex', gap:8, marginBottom:10 }

function CalcResult({ value, unit }) {
  const n = formatNum(value)
  return (
    <div style={{ marginTop:6, padding:'10px 12px', background:'var(--green-lt)', border:'1px solid var(--green)', borderRadius:'var(--r)' }}>
      <span style={{ fontSize:10, color:'var(--green)', fontWeight:600, textTransform:'uppercase', letterSpacing:'.4px' }}>Result</span>
      <div style={{ fontSize:20, fontWeight:700, color:'var(--green)', lineHeight:1.3, fontVariantNumeric:'tabular-nums' }}>
        {n === null ? '—' : n} <span style={{ fontSize:12, fontWeight:500 }}>{n === null ? '' : unit}</span>
      </div>
    </div>
  )
}

export function ProteinCalculator() {
  const [mwValue, setMwValue] = useState('50')
  const [mwUnit, setMwUnit] = useState('kDa')
  const [mode, setMode] = useState('toMolarity')
  const [amount, setAmount] = useState('1')
  const [molarity, setMolarity] = useState('')
  const [volume, setVolume] = useState('100')

  const mw = parseFloat(mwValue)
  const mwKda = mwUnit === 'kDa' ? mw : mw / 1000
  const vol = parseFloat(volume)

  let result = null
  if (mode === 'toMolarity') {
    const amt = parseFloat(amount)
    if (amt > 0 && mwKda > 0 && vol > 0) result = (amt / mwKda) / vol * 1000
  } else {
    const mol = parseFloat(molarity)
    if (mol > 0 && mwKda > 0 && vol > 0) result = mol * vol * mwKda / 1000
  }

  return (
    <div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Molecular weight</span>
          <input aria-label="Molecular weight" type="number" inputMode="decimal" value={mwValue} onChange={e => setMwValue(e.target.value)} className="calc-input" style={calcInput} />
        </div>
        <div style={{ width:64 }}>
          <span style={calcLabel}>Unit</span>
          <select aria-label="Unit" value={mwUnit} onChange={e => setMwUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="Da">Da</option>
            <option value="kDa">kDa</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Mode</span>
          <select aria-label="Mode" value={mode} onChange={e => setMode(e.target.value)} className="calc-input" style={calcInput}>
            <option value="toMolarity">Amount → Molarity</option>
            <option value="toAmount">Molarity → Amount</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        {mode === 'toMolarity' ? (
          <div style={{ flex:1 }}>
            <span style={calcLabel}>Amount (µg)</span>
            <input aria-label="Amount (µg)" type="number" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} className="calc-input" style={calcInput} />
          </div>
        ) : (
          <div style={{ flex:1 }}>
            <span style={calcLabel}>Molarity (µM)</span>
            <input aria-label="Molarity (µM)" type="number" inputMode="decimal" value={molarity} onChange={e => setMolarity(e.target.value)} className="calc-input" style={calcInput} />
          </div>
        )}
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Volume (µl)</span>
          <input aria-label="Volume (µl)" type="number" inputMode="decimal" value={volume} onChange={e => setVolume(e.target.value)} className="calc-input" style={calcInput} />
        </div>
      </div>
      <CalcResult value={result} unit={mode === 'toMolarity' ? 'µM' : 'µg'} />
    </div>
  )
}

export function MolarityMassVolumeCalculator() {
  const [mw, setMw] = useState('342.3')
  const [solveFor, setSolveFor] = useState('mass')
  const [concValue, setConcValue] = useState('100')
  const [concUnit, setConcUnit] = useState('mM')
  const [volValue, setVolValue] = useState('10')
  const [volUnit, setVolUnit] = useState('mL')
  const [massValue, setMassValue] = useState('')
  const [massUnit, setMassUnit] = useState('g')

  const mwNum = parseFloat(mw)
  const concMolar = parseFloat(concValue) * (CONC_TO_MOLAR[concUnit] || 0)
  const volL = parseFloat(volValue) * (VOL_TO_L[volUnit] || 0)
  const massG = parseFloat(massValue) * (MASS_TO_G[massUnit] || 0)

  let result = null, resultUnit = ''
  if (solveFor === 'mass' && mwNum > 0) {
    result = (concMolar * volL * mwNum) / (MASS_TO_G[massUnit] || 1)
    resultUnit = massUnit
  } else if (solveFor === 'volume' && mwNum > 0 && concMolar > 0) {
    result = (massG / (concMolar * mwNum)) / (VOL_TO_L[volUnit] || 1)
    resultUnit = volUnit
  } else if (solveFor === 'mw' && concMolar > 0 && volL > 0 && massG > 0) {
    result = mwFromMass(massG, concMolar, volL)
    resultUnit = 'Da (g/mol)'
  } else if (solveFor === 'concentration' && mwNum > 0 && volL > 0) {
    result = (massG / (mwNum * volL)) / (CONC_TO_MOLAR[concUnit] || 1)
    resultUnit = concUnit
  }

  return (
    <div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Molecular weight (g/mol)</span>
          {solveFor === 'mw'
            ? <div style={{ ...calcInput, background:'var(--surface2)', color:'var(--text4)' }}>—</div>
            : <input aria-label="Molecular weight" type="number" inputMode="decimal" value={mw} onChange={e => setMw(e.target.value)} className="calc-input" style={calcInput} />}
        </div>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Solve for</span>
          <select aria-label="Solve for" value={solveFor} onChange={e => setSolveFor(e.target.value)} className="calc-input" style={calcInput}>
            <option value="concentration">Concentration</option>
            <option value="volume">Volume</option>
            <option value="mass">Mass</option>
            <option value="mw">Molecular weight (Da)</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Concentration</span>
          {solveFor === 'concentration'
            ? <div style={{ ...calcInput, background:'var(--surface2)', color:'var(--text4)' }}>—</div>
            : <input aria-label="Concentration" type="number" inputMode="decimal" value={concValue} onChange={e => setConcValue(e.target.value)} className="calc-input" style={calcInput} />}
        </div>
        <div style={{ width:56 }}>
          <span style={calcLabel}>&nbsp;</span>
          <select aria-label="&nbsp;" value={concUnit} onChange={e => setConcUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="mM">mM</option>
            <option value="µM">µM</option>
            <option value="nM">nM</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Volume</span>
          {solveFor === 'volume'
            ? <div style={{ ...calcInput, background:'var(--surface2)', color:'var(--text4)' }}>—</div>
            : <input aria-label="Volume" type="number" inputMode="decimal" value={volValue} onChange={e => setVolValue(e.target.value)} className="calc-input" style={calcInput} />}
        </div>
        <div style={{ width:56 }}>
          <span style={calcLabel}>&nbsp;</span>
          <select aria-label="&nbsp;" value={volUnit} onChange={e => setVolUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="L">L</option>
            <option value="mL">mL</option>
            <option value="µL">µL</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Mass</span>
          {solveFor === 'mass'
            ? <div style={{ ...calcInput, background:'var(--surface2)', color:'var(--text4)' }}>—</div>
            : <input aria-label="Mass" type="number" inputMode="decimal" value={massValue} onChange={e => setMassValue(e.target.value)} className="calc-input" style={calcInput} />}
        </div>
        <div style={{ width:56 }}>
          <span style={calcLabel}>&nbsp;</span>
          <select aria-label="&nbsp;" value={massUnit} onChange={e => setMassUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="g">g</option>
            <option value="mg">mg</option>
            <option value="µg">µg</option>
          </select>
        </div>
      </div>
      <CalcResult value={result} unit={resultUnit} />
    </div>
  )
}

export function DilutionCalculator() {
  const [solveFor, setSolveFor] = useState('V1')
  const [c1, setC1] = useState('10')
  const [v1, setV1] = useState('')
  const [c2, setC2] = useState('0.1')
  const [v2, setV2] = useState('1000')
  const [concUnit, setConcUnit] = useState('mM')
  const [volUnit, setVolUnit] = useState('µL')

  const nc1 = parseFloat(c1), nv1 = parseFloat(v1), nc2 = parseFloat(c2), nv2 = parseFloat(v2)

  let result = null
  if (solveFor === 'V1' && nc1 > 0) result = (nc2 * nv2) / nc1
  else if (solveFor === 'C1' && nv1 > 0) result = (nc2 * nv2) / nv1
  else if (solveFor === 'C2' && nv2 > 0) result = (nc1 * nv1) / nv2
  else if (solveFor === 'V2' && nc2 > 0) result = (nc1 * nv1) / nc2

  const resultUnit = (solveFor === 'C1' || solveFor === 'C2') ? concUnit : volUnit

  const field = (key, label, value, setValue) => (
    <div style={{ flex:1 }}>
      <span style={calcLabel}>{label}</span>
      {solveFor === key
        ? <div style={{ ...calcInput, background:'var(--surface2)', color:'var(--text4)' }}>—</div>
        : <input aria-label="Value" type="number" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} className="calc-input" style={calcInput} />}
    </div>
  )

  return (
    <div>
      <div style={calcRow}>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Conc. unit</span>
          <select aria-label="Conc. unit" value={concUnit} onChange={e => setConcUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="M">M</option><option value="mM">mM</option>
            <option value="µM">µM</option><option value="nM">nM</option>
          </select>
        </div>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Volume unit</span>
          <select aria-label="Volume unit" value={volUnit} onChange={e => setVolUnit(e.target.value)} className="calc-input" style={calcInput}>
            <option value="L">L</option><option value="mL">mL</option><option value="µL">µL</option>
          </select>
        </div>
        <div style={{ flex:1 }}>
          <span style={calcLabel}>Solve for</span>
          <select aria-label="Solve for" value={solveFor} onChange={e => setSolveFor(e.target.value)} className="calc-input" style={calcInput}>
            <option value="C1">C1</option><option value="V1">V1</option>
            <option value="C2">C2</option><option value="V2">V2</option>
          </select>
        </div>
      </div>
      <div style={calcRow}>
        {field('C1', `C1 (${concUnit})`, c1, setC1)}
        {field('V1', `V1 (${volUnit})`, v1, setV1)}
      </div>
      <div style={calcRow}>
        {field('C2', `C2 (${concUnit})`, c2, setC2)}
        {field('V2', `V2 (${volUnit})`, v2, setV2)}
      </div>
      <CalcResult value={result} unit={resultUnit} />
    </div>
  )
}

export function ColumnCalculator() {
  const [d, setD] = useState('1.6')
  const [h, setH] = useState('10')
  const [flow, setFlow] = useState('1')
  const [lv, setLv] = useState('')
  const [cv, setCv] = useState('5')
  const nd = parseFloat(d), nh = parseFloat(h), ncv = parseFloat(cv)
  // a typed cm/h value wins and defines the flow; otherwise flow (mL/min) defines cm/h
  const nf = lv !== '' ? flowFromLinear(parseFloat(lv), nd) : parseFloat(flow)
  const bed = bedVolumeMl(nd, nh)
  const lin = linearVelocity(nf, nd)
  const vol = bed !== null && ncv > 0 ? bed * ncv : null
  const time = runTimeMin(ncv, bed, nf)
  const inp = (label, v, set) => (
    <div style={{ flex:1 }}>
      <span style={calcLabel}>{label}</span>
      <input aria-label="Value" type="number" inputMode="decimal" value={v} onChange={e => set(e.target.value)} className="calc-input" style={calcInput} />
    </div>
  )
  const out = (label, v, unit) => (
    <div style={{ flex:1, minWidth:110 }}>
      <span style={calcLabel}>{label}</span>
      <div style={{ fontSize:16, fontWeight:700, color:'var(--green)', fontVariantNumeric:'tabular-nums' }}>{formatNum(v) ?? '—'} <span style={{ fontSize:11, fontWeight:500 }}>{formatNum(v) === null ? '' : unit}</span></div>
    </div>
  )
  return (
    <div>
      <div style={calcRow}>{inp('Diameter (cm)', d, setD)}{inp('Bed height (cm)', h, setH)}</div>
      <div style={calcRow}>{inp('Flow (mL/min)', lv !== '' ? (formatNum(nf) ?? '') : flow, v => { setLv(''); setFlow(v) })}{inp('Linear velocity (cm/h, optional)', lv, setLv)}</div>
      <div style={calcRow}>{inp('Column volumes (CV)', cv, setCv)}</div>
      <div style={{ marginTop:6, padding:'10px 12px', background:'var(--green-lt)', border:'1px solid var(--green)', borderRadius:'var(--r)', display:'flex', flexWrap:'wrap', gap:12 }}>
        {out('Bed volume', bed, 'mL')}{out('Linear velocity', lin, 'cm/h')}{out(`${ncv > 0 ? ncv : ''} CV`, vol, 'mL')}{out('Run time', time, 'min')}
      </div>
      <div style={{ fontSize:11, color:'var(--text4)', marginTop:6 }}>Cylindrical bed: V = π·(d/2)²·h; cm/h = (mL/min · 60) / area; run time = CV · bed volume / flow. Typing cm/h overrides the flow.</div>
    </div>
  )
}

export const CALCULATORS = [
  { id: 'protein', label: 'Protein Amount ↔ Molarity', Component: ProteinCalculator },
  { id: 'molarity', label: 'Molarity / Mass / Volume', Component: MolarityMassVolumeCalculator },
  { id: 'dilution', label: 'Dilution (C1V1=C2V2)', Component: DilutionCalculator },
  { id: 'column', label: 'Column: volume / flow / run time', Component: ColumnCalculator },
]
