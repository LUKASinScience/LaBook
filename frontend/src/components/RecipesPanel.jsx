import { localDate } from '../utils/constants.js'
// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import { useState, useEffect, useMemo } from 'react'
import { Save } from 'lucide-react'
import { getChromRecipes, scaleChromRecipe, getChromColumns, getEntries, importActivities } from '../utils/api.js'

const th = { textAlign: 'left', padding: '6px 8px', fontSize: 12, color: 'var(--text3)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td = { padding: '6px 8px', fontSize: 13, borderBottom: '1px solid var(--border)', verticalAlign: 'top' }
const fmtNum = v => (v == null ? '–' : String(v))

function RecipeBrowser({ toast, projectId }) {
  const [recipes, setRecipes] = useState(null)
  const [rid, setRid] = useState('')
  const [vid, setVid] = useState('')
  const [vol, setVol] = useState('100')
  const [imid, setImid] = useState('')
  const [stocks, setStocks] = useState(false)
  const [res, setRes] = useState(null)
  const [entries, setEntries] = useState([])
  const [eid, setEid] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getChromRecipes().then(r => { setRecipes(r); setRid(r[0]?.id || '') }).catch(e => toast(e.message, 'error'))
  }, [])
  useEffect(() => {
    if (!projectId) return
    getEntries(projectId).then(e => { setEntries(e); setEid(e[0]?.id ?? '') }).catch(() => setEntries([]))
  }, [projectId])

  const recipe = recipes?.find(r => r.id === rid)
  const variant = recipe?.variants.find(v => v.id === vid)
  useEffect(() => { setVid(recipe?.variants[0]?.id || '') }, [rid, recipes])
  useEffect(() => { setImid(variant?.imidazoleOptions ? String(variant.defaultImidazole) : '') }, [vid])

  // Recompute on every input change; invalid volume just clears the table.
  useEffect(() => {
    const v = Number(vol)
    const imidOk = !variant?.imidazoleOptions || variant.imidazoleOptions.includes(Number(imid)) // skip while imid lags a variant switch
    if (!recipe || !variant || !(v > 0) || !imidOk) { setRes(null); return }
    scaleChromRecipe(rid, { variant: vid, volume_ml: v, imidazole_mm: imid === '' ? null : Number(imid), use_stocks: stocks })
      .then(setRes).catch(e => { setRes(null); toast(e.message, 'error') })
  }, [rid, vid, vol, imid, stocks, recipes])

  const lines = useMemo(() => res?.components.map(c =>
    `${c.name}: ${c.conc_mM} mM = ${c.stock_ml != null ? `${c.stock_ml} mL of ${c.stock_M} M stock` : `${c.mass_g} g`}`) || [], [res])

  const save = async () => {
    const composition = [...lines, res.water_ml != null ? `Water to ${res.volume_ml} mL (${res.water_ml} mL)` : `Water to ${res.volume_ml} mL`,
      res.titration].filter(Boolean).join('\n')
    setSaving(true)
    try {
      await importActivities(Number(eid), [{
        type: 'Buffer Preparation', date: localDate(),
        details: {
          'Buffer Name': `${res.recipe} - ${res.variant}`, Composition: composition,
          'Volume (L)': String(res.volume_ml / 1000), pH: res.ph != null ? String(res.ph) : '', 'Storage Location': '',
          Notes: `Source: ${res.source}`,
        },
      }])
      toast('Saved as activity', 'success')
    } catch (e) { toast(e.message, 'error') }
    setSaving(false)
  }

  if (!recipes) return <div style={{ fontSize: 13, color: 'var(--text4)' }}>Loading…</div>
  return (
    <div style={{ marginBottom: 28 }}>
      <h3 style={{ fontSize: 15, margin: '0 0 10px' }}>Recipes</h3>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-group"><label>Recipe</label>
          <select aria-label="Recipe" style={{ maxWidth: "100%" }} value={rid} onChange={e => setRid(e.target.value)}>{recipes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="form-group"><label>Buffer</label>
          <select aria-label="Variant" style={{ maxWidth: "100%" }} value={vid} onChange={e => setVid(e.target.value)}>{recipe?.variants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div className="form-group"><label>Target volume (mL)</label>
          <input aria-label="Volume" type="number" min="0" value={vol} onChange={e => setVol(e.target.value)} style={{ width: 110 }} /></div>
        {variant?.imidazoleOptions && (
          <div className="form-group"><label>Imidazole (mM)</label>
            <select aria-label="Imidazole" style={{ maxWidth: "100%" }} value={imid} onChange={e => setImid(e.target.value)}>{variant.imidazoleOptions.map(o => <option key={o} value={o}>{o}</option>)}</select></div>)}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, paddingBottom: 8 }}>
          <input type="checkbox" checked={stocks} onChange={e => setStocks(e.target.checked)} /> Use stock solutions
        </label>
      </div>
      {variant?.note && <div style={{ fontSize: 12, color: 'var(--text4)', margin: '4px 0' }}>{variant.note}</div>}
      {!res ? <div style={{ fontSize: 13, color: 'var(--text4)', padding: '12px 0' }}>Enter a target volume above 0 mL to see the amounts.</div> : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={th}>Component</th><th style={th}>Final (mM)</th><th style={th}>MW</th><th style={th}>Amount</th></tr></thead>
              <tbody>
                {res.components.map(c => (
                  <tr key={c.name}>
                    <td style={td}>{c.name}</td>
                    <td style={{ ...td, fontFamily: 'var(--mono)' }}>{c.conc_mM}</td>
                    <td style={{ ...td, fontFamily: 'var(--mono)' }}>{c.mw}</td>
                    <td style={{ ...td, fontFamily: 'var(--mono)' }}>{c.stock_ml != null ? `${c.stock_ml} mL of ${c.stock_M} M stock` : `${c.mass_g} g`}</td>
                  </tr>))}
                {res.water_ml != null && <tr><td style={td} colSpan={3}>Water</td><td style={{ ...td, fontFamily: 'var(--mono)' }}>{res.water_ml} mL</td></tr>}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text4)', marginTop: 6 }}>
            {res.titration || 'Adjust pH as required.'} pH {fmtNum(res.ph)}. Assumes volumes add up and the listed MW (hydrate forms as named); fill to {res.volume_ml} mL after dissolving. Source: {res.source}.
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {entries.length === 0 ? <span style={{ fontSize: 12, color: 'var(--text4)' }}>Open a project with at least one entry to save this as an activity.</span> : (
              <>
                <div className="form-group" style={{ margin: 0 }}><label>Entry</label>
                  <select aria-label="Entry" style={{ maxWidth: "100%" }} value={eid} onChange={e => setEid(e.target.value)}>{entries.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></div>
                <button className="btn btn-primary btn-sm" disabled={saving || eid === ''} onClick={save}>
                  {saving ? <span className="spinner" /> : <Save size={13} />} Save as activity
                </button>
              </>)}
          </div>
        </>)}
    </div>
  )
}

function ColumnTable({ toast }) {
  const [data, setData] = useState(null)
  const [tech, setTech] = useState('')
  const [vendor, setVendor] = useState('')

  useEffect(() => { getChromColumns().then(setData).catch(e => toast(e.message, 'error')) }, [])
  if (!data) return <div style={{ fontSize: 13, color: 'var(--text4)' }}>Loading…</div>

  const vendors = [...new Set(data.columns.map(c => c.vendor).filter(Boolean))].sort()
  const rows = data.columns.filter(c => (!tech || c.technique === tech) && (!vendor || c.vendor === vendor))
  const flow = c => c.formats.map(f => f.flow_rec != null || f.flow_max != null ? `${f.label}: ${fmtNum(f.flow_rec)} / ${fmtNum(f.flow_max)}` : null).filter(Boolean).join('; ') || '–'
  const press = c => c.max_pressure || [...new Set(c.formats.map(f => f.max_pressure).filter(p => p != null))].map(p => `${p} MPa`).join(', ') || '–'

  return (
    <div>
      <h3 style={{ fontSize: 15, margin: '0 0 10px' }}>Columns</h3>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <div className="form-group"><label>Technique</label>
          <select aria-label="Technique" value={tech} onChange={e => setTech(e.target.value)}>
            <option value="">All</option>{Object.entries(data.techniques).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="form-group"><label>Manufacturer</label>
          <select aria-label="Vendor" value={vendor} onChange={e => setVendor(e.target.value)}>
            <option value="">All</option>{vendors.map(v => <option key={v} value={v}>{v}</option>)}</select></div>
      </div>
      {rows.length === 0 ? <div style={{ fontSize: 13, color: 'var(--text4)', padding: '12px 0' }}>No columns match this filter. Set Technique or Manufacturer back to All.</div> : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr>{['Column', 'Manufacturer', 'Technique', 'Volumes', 'Max pressure', 'pH range', 'Flow rec. / max (mL/min)'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(c => (
                <tr key={c.id}>
                  <td style={td}>{c.name}{c.confidence === 'unverified' ? ' *' : ''}</td>
                  <td style={td}>{c.vendor || '–'}</td>
                  <td style={td}>{c.technique}</td>
                  <td style={{ ...td, fontFamily: 'var(--mono)' }}>{c.formats.map(f => f.label).join(', ') || '–'}</td>
                  <td style={{ ...td, fontFamily: 'var(--mono)' }}>{press(c)}</td>
                  <td style={{ ...td, fontFamily: 'var(--mono)' }}>{c.ph_range || '–'}</td>
                  <td style={{ ...td, fontFamily: 'var(--mono)' }}>{flow(c)}</td>
                </tr>))}
            </tbody>
          </table>
        </div>)}
      <div style={{ fontSize: 12, color: 'var(--text4)', marginTop: 6 }}>
        * Catalog values are not verified: check against the datasheet. A dash means no value is listed. Pressure and flow limits depend on the column format; check the datasheet before a run.
      </div>
    </div>
  )
}

export function RecipesColumnsTool({ toast, projectId }) {
  return <div><RecipeBrowser toast={toast} projectId={projectId} /><ColumnTable toast={toast} /></div>
}
