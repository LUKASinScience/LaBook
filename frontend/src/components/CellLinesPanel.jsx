import { localDate } from '../utils/constants.js'
import { useState, useEffect, useCallback } from 'react'
import { Dna, Plus, Pencil, Trash2, X, ChevronLeft, ShieldCheck, ShieldAlert, ShieldQuestion } from 'lucide-react'
import {
  getCellLines, createCellLine, updateCellLine, deleteCellLine,
  getCellLineEvents, createCellLineEvent, deleteCellLineEvent,
  getMycoplasmaTests, createMycoplasmaTest,
  getMediaStocks, createMediaStock,
} from '../utils/api.js'
import { SmartField } from './ActivityModal.jsx'
import { VESSELS, COMMON_CELL_LINES, calcSeeding, calcSplitting } from '../utils/cellCultureCalc.js'

const STATUSES = ['active', 'frozen', 'discarded']
const MYCOPLASMA_INTERVAL_DAYS = 90 // common core-facility default: retest every ~3 months
const COUNTER_METHODS = ['Bio-Rad TC20/TC10', 'Thermo Countess', 'Beckman Coulter Vi-CELL', 'ChemoMetec NucleoCounter', 'Nexcelom Cellometer', 'Logos LUNA', 'Manual (Neubauer chamber)', 'Other']
const FREEZING_METHODS = ['Mr. Frosty (isopropanol)', 'CoolCell (alcohol-free)', 'Other']
const FREEZING_MEDIA = ['10% DMSO + 90% FBS', '10% DMSO + 90% complete growth medium', '10% DMSO + growth medium + serum (custom %)', 'CryoStor CS10 (commercial, serum-free)', 'Custom']
const EMPTY_LINE = { name: '', parent_cell_line_id: null, source: '', species: '', vector_construct: '', cellosaurus_id: '', storage_location: '', current_passage: 0, status: 'active', notes: '' }
const EMPTY_MEDIA = { name: '', base_media: '', storage_location: '', prepared_date: '', expiry_date: '', volume_total_ml: 0, volume_remaining_ml: 0, status: 'available', notes: '', additives: [] }

function daysSince(dateStr) {
  if (!dateStr) return null
  return Math.floor((new Date() - new Date(dateStr)) / 86400000)
}

function MycoplasmaBadge({ tests }) {
  const last = tests?.[0]
  if (!last) return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text4)' }}><ShieldQuestion size={13} /> Never tested</span>
  const days = daysSince(last.date)
  if (last.result === 'positive') return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--red)', fontWeight: 600 }}><ShieldAlert size={13} /> Positive ({last.date})</span>
  const overdue = days !== null && days > MYCOPLASMA_INTERVAL_DAYS
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: overdue ? 'var(--amber)' : 'var(--green)', fontWeight: overdue ? 600 : 400 }}>
      {overdue ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
      {overdue ? `Overdue — last negative ${days}d ago` : `Negative — ${days}d ago`}
    </span>
  )
}

function CellLineFormModal({ initial, cellLines, onSave, onClose }) {
  const [form, setForm] = useState(initial ? { ...initial } : { ...EMPTY_LINE })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = async () => { if (!form.name.trim()) return; setSaving(true); await onSave(form); setSaving(false) }
  const pickCommon = (name) => {
    set('name', name)
    if (COMMON_CELL_LINES[name] && !form.species.trim()) set('species', COMMON_CELL_LINES[name])
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial ? 'Edit cell line' : 'New cell line'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Name *</label>
            <input autoFocus value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. HEK293T clone 4"
              list="common-cell-lines" />
            <datalist id="common-cell-lines">
              {Object.keys(COMMON_CELL_LINES).map(n => <option key={n} value={n} />)}
            </datalist>
            {!initial && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                {Object.keys(COMMON_CELL_LINES).slice(0, 6).map(n => (
                  <button key={n} type="button" className="btn btn-xs" onClick={() => pickCommon(n)}>{n}</button>
                ))}
              </div>
            )}
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Species</label>
              <input value={form.species} onChange={e => set('species', e.target.value)} placeholder="e.g. Homo sapiens" />
            </div>
            <div className="form-group">
              <label>Source</label>
              <input value={form.source} onChange={e => set('source', e.target.value)} placeholder="e.g. ATCC CRL-3216" />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Cellosaurus ID</label>
              <input value={form.cellosaurus_id} onChange={e => set('cellosaurus_id', e.target.value)} placeholder="e.g. CVCL_0063" />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={form.status} onChange={e => set('status', e.target.value)}>
                {STATUSES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Derived from (parent line)</label>
            <select value={form.parent_cell_line_id || ''} onChange={e => set('parent_cell_line_id', e.target.value ? Number(e.target.value) : null)}>
              <option value="">— none —</option>
              {(cellLines || []).filter(c => !initial || c.id !== initial.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Construct / vector (if transfected)</label>
            <input value={form.vector_construct} onChange={e => set('vector_construct', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Storage location</label>
            <SmartField fieldKey="Storage Location" value={form.storage_location} onChange={v => set('storage_location', v)} />
          </div>
          <div className="form-group">
            <label>Current passage</label>
            <input type="number" min={0} value={form.current_passage} onChange={e => set('current_passage', Number(e.target.value))} style={{ width: 100 }} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.name.trim()}>
            {saving ? <span className="spinner" /> : null}{initial ? 'Save changes' : 'Add cell line'}
          </button>
        </div>
      </div>
    </div>
  )
}

function MediaPicker({ mediaStocks, value, onChange, onCreated, projectId, toast }) {
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_MEDIA })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const m = await createMediaStock(projectId, form)
      onCreated(m)
      onChange(m.id)
      setCreating(false); setForm({ ...EMPTY_MEDIA })
    } catch (e) { toast?.(e.message, 'error') }
    setSaving(false)
  }

  if (creating) {
    return (
      <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginTop: 4 }}>
        <input autoFocus value={form.name} onChange={e => set('name', e.target.value)} placeholder="Media name, e.g. DMEM + 10% FBS batch 3"
          style={{ width: '100%', marginBottom: 6 }} />
        <div className="form-grid">
          <input value={form.base_media} onChange={e => set('base_media', e.target.value)} placeholder="Base media (e.g. DMEM)" />
          <input value={form.storage_location} onChange={e => set('storage_location', e.target.value)} placeholder="Storage location" />
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          <button className="btn btn-xs btn-primary" disabled={saving || !form.name.trim()} onClick={save}>Save media</button>
          <button className="btn btn-xs" onClick={() => setCreating(false)}>Cancel</button>
        </div>
      </div>
    )
  }

  return (
    <select value={value || ''} onChange={e => e.target.value === '__new__' ? setCreating(true) : onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">— none —</option>
      {(mediaStocks || []).map(m => <option key={m.id} value={m.id}>{m.name}{m.storage_location ? ` (${m.storage_location})` : ''}</option>)}
      <option value="__new__">+ New media…</option>
    </select>
  )
}

function EventFormModal({ cellLine, mediaStocks, protocols, onSave, onClose, onMediaCreated, projectId, toast }) {
  const [form, setForm] = useState({
    event_type: 'seeding', date: localDate(), vessel_type: '',
    passage_from: cellLine.current_passage, passage_to: cellLine.current_passage + 1,
    splitting_ratio: '', seeding_density_target: '', viability_pct: '',
    media_id: null, volume_ml: '', protocol_id: null,
    counter_method: '', total_conc_cells_ml: '', live_conc_cells_ml: '', dead_conc_cells_ml: '',
    avg_diameter_um: '', cell_count_notes: '',
    freezing_method: '', freezing_media: '', cryovial_count: '', cells_per_vial: '', volume_per_vial_ml: '',
    storage_location: '', notes: '',
  })
  const [targetVessel, setTargetVessel] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const isSeedSplit = form.event_type === 'seeding' || form.event_type === 'splitting'
  const isFreezeThaw = form.event_type === 'freeze' || form.event_type === 'thaw'
  const cellCultureProtocols = (protocols || []).filter(p => !p.activity_type || p.activity_type === 'Cell Culture' || p.activity_type === 'Custom')

  const seedCalc = form.event_type === 'seeding' && form.vessel_type && form.live_conc_cells_ml
    ? calcSeeding({ vessel: form.vessel_type, viableCellsPerMl: Number(form.live_conc_cells_ml) }) : null
  const splitCalc = form.event_type === 'splitting' && form.volume_ml && form.splitting_ratio
    ? calcSplitting({ currentVolumeMl: Number(form.volume_ml), ratio: form.splitting_ratio, targetVessel }) : null

  const num = (v) => v === '' ? null : Number(v)

  const save = async () => {
    setSaving(true)
    try {
      await onSave({
        ...form,
        passage_from: num(form.passage_from),
        passage_to: num(form.passage_to),
        viability_pct: num(form.viability_pct),
        volume_ml: num(form.volume_ml),
        total_conc_cells_ml: num(form.total_conc_cells_ml),
        live_conc_cells_ml: num(form.live_conc_cells_ml),
        dead_conc_cells_ml: num(form.dead_conc_cells_ml),
        avg_diameter_um: num(form.avg_diameter_um),
        cryovial_count: num(form.cryovial_count),
        cells_per_vial: num(form.cells_per_vial),
        volume_per_vial_ml: num(form.volume_per_vial_ml),
        media_id: form.media_id || null,
        protocol_id: form.protocol_id || null,
      })
    } finally { setSaving(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ width: 480 }}>
        <div className="modal-header">
          <span className="modal-title">New event — {cellLine.name}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            <div className="form-group">
              <label>Type</label>
              <select value={form.event_type} onChange={e => set('event_type', e.target.value)}>
                <option value="seeding">Seeding</option>
                <option value="splitting">Splitting</option>
                <option value="freeze">Freeze</option>
                <option value="thaw">Thaw</option>
              </select>
            </div>
            <div className="form-group">
              <label>Date</label>
              <input type="date" value={form.date} onChange={e => set('date', e.target.value)} />
            </div>
          </div>

          {isSeedSplit && (
            <div className="form-group">
              <label>Vessel type</label>
              <select value={form.vessel_type} onChange={e => set('vessel_type', e.target.value)}>
                <option value="">— select —</option>
                {Object.keys(VESSELS).map(v => <option key={v}>{v}</option>)}
              </select>
              {form.vessel_type && (
                <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 4 }}>
                  Recommended: {VESSELS[form.vessel_type].cells.toLocaleString()} cells in {VESSELS[form.vessel_type].mediumMl} mL media
                </div>
              )}
            </div>
          )}

          {form.event_type === 'seeding' && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>Seeding calculator</div>
              <div style={{ fontSize: 11, color: 'var(--text4)' }}>Uses the live cell concentration entered in the cell counter section below.</div>
              {seedCalc && (
                <div style={{ fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>
                  Add <strong>{seedCalc.stockVolumeMl.toFixed(3)} mL</strong> of stock + <strong>{seedCalc.mediaTopUpMl.toFixed(3)} mL</strong> fresh media
                  → {seedCalc.targetCells.toLocaleString()} cells in {seedCalc.vesselMediumMl} mL total.
                  {seedCalc.tooDilute && <div role="alert" style={{ color: 'var(--amber)' }}>Stock too dilute: that volume is more than the vessel holds. Spin down and resuspend in less medium.</div>}
                </div>
              )}
            </div>
          )}
          {form.event_type === 'splitting' && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>Splitting calculator</div>
              <div className="form-grid">
                <div>
                  <label style={{ fontSize: 11 }}>Current volume (mL)</label>
                  <input type="number" value={form.volume_ml} onChange={e => set('volume_ml', e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 11 }}>Splitting ratio (e.g. 1:5)</label>
                  <input value={form.splitting_ratio} onChange={e => set('splitting_ratio', e.target.value)} placeholder="1:5" />
                </div>
              </div>
              <label style={{ fontSize: 11 }}>Target vessel (optional, defaults to same volume)</label>
              <select value={targetVessel} onChange={e => setTargetVessel(e.target.value)}>
                <option value="">— same as current —</option>
                {Object.keys(VESSELS).map(v => <option key={v}>{v}</option>)}
              </select>
              {splitCalc && (
                <div style={{ fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>
                  Transfer <strong>{splitCalc.transferVolumeMl.toFixed(3)} mL</strong> of culture + <strong>{splitCalc.mediaTopUpMl.toFixed(3)} mL</strong> fresh media
                  → {splitCalc.targetMediumMl.toFixed(2)} mL total.
                </div>
              )}
            </div>
          )}

          {isSeedSplit && (
            <div className="form-grid">
              <div className="form-group">
                <label>Passage from</label>
                <input type="number" value={form.passage_from} onChange={e => set('passage_from', e.target.value)} />
              </div>
              <div className="form-group">
                <label>Passage to</label>
                <input type="number" value={form.passage_to} onChange={e => set('passage_to', e.target.value)} />
              </div>
            </div>
          )}

          <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>Cell counter</div>
            <label style={{ fontSize: 11 }}>Instrument</label>
            <select value={form.counter_method} onChange={e => set('counter_method', e.target.value)}>
              <option value="">— select —</option>
              {COUNTER_METHODS.map(m => <option key={m}>{m}</option>)}
            </select>
            <div className="form-grid" style={{ marginTop: 6 }}>
              <div>
                <label style={{ fontSize: 11 }}>Total conc. (cells/mL)</label>
                <input type="number" value={form.total_conc_cells_ml} onChange={e => set('total_conc_cells_ml', e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 11 }}>Live conc. (cells/mL)</label>
                <input type="number" value={form.live_conc_cells_ml} onChange={e => set('live_conc_cells_ml', e.target.value)} />
              </div>
            </div>
            <div className="form-grid" style={{ marginTop: 6 }}>
              <div>
                <label style={{ fontSize: 11 }}>Dead conc. (cells/mL)</label>
                <input type="number" value={form.dead_conc_cells_ml} onChange={e => set('dead_conc_cells_ml', e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 11 }}>Avg. diameter (µm)</label>
                <input type="number" value={form.avg_diameter_um} onChange={e => set('avg_diameter_um', e.target.value)} />
              </div>
            </div>
            <label style={{ fontSize: 11, marginTop: 6, display: 'block' }}>Viability (%)</label>
            <input type="number" min={0} max={100} value={form.viability_pct} onChange={e => set('viability_pct', e.target.value)} />
            <label style={{ fontSize: 11, marginTop: 6, display: 'block' }}>Count notes (freeform, e.g. manual count squares)</label>
            <textarea value={form.cell_count_notes} onChange={e => set('cell_count_notes', e.target.value)} rows={2} />
          </div>

          {isFreezeThaw && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>{form.event_type === 'freeze' ? 'Freezing' : 'Thaw'} details</div>
              {form.event_type === 'freeze' && (
                <>
                  <label style={{ fontSize: 11 }}>Freezing method</label>
                  <select value={form.freezing_method} onChange={e => set('freezing_method', e.target.value)}>
                    <option value="">— select —</option>
                    {FREEZING_METHODS.map(m => <option key={m}>{m}</option>)}
                  </select>
                  {form.freezing_method === 'Mr. Frosty (isopropanol)' && (
                    <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 4 }}>
                      ~-1°C/min cooling; ~250 mL isopropanol per fill (replace after 5 uses); ≥4h (commonly overnight) at -80°C before LN2/vapor-phase transfer.
                    </div>
                  )}
                  {form.freezing_method === 'CoolCell (alcohol-free)' && (
                    <div style={{ fontSize: 11, color: 'var(--text4)', marginTop: 4 }}>
                      Alcohol-free, ~-1°C/min, reusable indefinitely, ~2h room-temp equilibration between uses, same overnight-at-80°C step before transfer.
                    </div>
                  )}
                  <label style={{ fontSize: 11, marginTop: 6, display: 'block' }}>Freezing media</label>
                  <select value={form.freezing_media} onChange={e => set('freezing_media', e.target.value)}>
                    <option value="">— select —</option>
                    {FREEZING_MEDIA.map(m => <option key={m}>{m}</option>)}
                  </select>
                  <div className="form-grid" style={{ marginTop: 6 }}>
                    <div>
                      <label style={{ fontSize: 11 }}>Cryovial count</label>
                      <input type="number" value={form.cryovial_count} onChange={e => set('cryovial_count', e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: 11 }}>Cells per vial</label>
                      <input type="number" value={form.cells_per_vial} onChange={e => set('cells_per_vial', e.target.value)}
                        placeholder="e.g. 1000000–5000000 typical" />
                    </div>
                  </div>
                  <label style={{ fontSize: 11, marginTop: 6, display: 'block' }}>Volume per vial (mL)</label>
                  <input type="number" value={form.volume_per_vial_ml} onChange={e => set('volume_per_vial_ml', e.target.value)}
                    placeholder="typical 1–1.5 mL in a 1.8–2 mL cryovial" />
                </>
              )}
              <label style={{ fontSize: 11, marginTop: 6, display: 'block' }}>Storage location</label>
              <SmartField fieldKey="Storage Location" value={form.storage_location} onChange={v => set('storage_location', v)} />
            </div>
          )}

          {cellCultureProtocols.length > 0 && (
            <div className="form-group">
              <label>Protocol followed</label>
              <select value={form.protocol_id || ''} onChange={e => set('protocol_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">— none —</option>
                {cellCultureProtocols.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Media used</label>
            <MediaPicker mediaStocks={mediaStocks} value={form.media_id} onChange={v => set('media_id', v)}
              onCreated={onMediaCreated} projectId={projectId} toast={toast} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? <span className="spinner" /> : null}Log event
          </button>
        </div>
      </div>
    </div>
  )
}

function MycoplasmaFormModal({ onSave, onClose }) {
  const [form, setForm] = useState({ date: localDate(), result: 'negative', method: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = async () => { setSaving(true); await onSave(form); setSaving(false) }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Log mycoplasma test</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            <div className="form-group">
              <label>Date</label>
              <input type="date" value={form.date} onChange={e => set('date', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Result</label>
              <select value={form.result} onChange={e => set('result', e.target.value)}>
                <option value="negative">Negative</option>
                <option value="positive">Positive</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Method</label>
            <input value={form.method} onChange={e => set('method', e.target.value)} placeholder="e.g. PCR kit" />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? <span className="spinner" /> : null}Save
          </button>
        </div>
      </div>
    </div>
  )
}

function CellLineDetail({ cellLine, cellLines, mediaStocks, protocols, onBack, onMediaCreated, projectId, toast, onChanged }) {
  const [events, setEvents] = useState([])
  const [tests, setTests] = useState([])
  const [showEvent, setShowEvent] = useState(false)
  const [showTest, setShowTest] = useState(false)

  const load = useCallback(async () => {
    try {
      const [ev, t] = await Promise.all([getCellLineEvents(cellLine.id), getMycoplasmaTests(cellLine.id)])
      setEvents(ev); setTests(t)
    } catch (e) { toast(e.message, 'error') }
  }, [cellLine.id])

  useEffect(() => { load() }, [load])

  const saveEvent = async (form) => {
    try {
      await createCellLineEvent(cellLine.id, form)
      toast('Event logged'); setShowEvent(false); load(); onChanged()
    } catch (e) { toast(e.message, 'error') }
  }

  const saveTest = async (form) => {
    try {
      await createMycoplasmaTest(cellLine.id, form)
      toast('Test logged'); setShowTest(false); load()
    } catch (e) { toast(e.message, 'error') }
  }

  const removeEvent = async (id) => {
    if (!confirm('Delete this event?')) return
    try { await deleteCellLineEvent(id); load(); onChanged() } catch (e) { toast(e.message, 'error') }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <button className="btn btn-sm" onClick={onBack} style={{ alignSelf: 'flex-start' }}><ChevronLeft size={13} /> Back</button>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left"><div className="card-dot" style={{ background: 'var(--blue)' }} />{cellLine.name}</div>
        </div>
        <div style={{ padding: 12, fontSize: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div><strong>Species:</strong> {cellLine.species || '—'}</div>
          <div><strong>Source:</strong> {cellLine.source || '—'}</div>
          <div><strong>Cellosaurus:</strong> {cellLine.cellosaurus_id
            ? <a href={`https://www.cellosaurus.org/${cellLine.cellosaurus_id}`} target="_blank" rel="noreferrer">{cellLine.cellosaurus_id}</a>
            : '—'}</div>
          <div><strong>Storage:</strong> {cellLine.storage_location || '—'}</div>
          <div><strong>Current passage:</strong> {cellLine.current_passage}</div>
          {cellLine.parent_cell_line_id && (
            <div><strong>Derived from:</strong> {cellLines?.find(c => c.id === cellLine.parent_cell_line_id)?.name || `#${cellLine.parent_cell_line_id}`}</div>
          )}
          <div><strong>Mycoplasma:</strong> <MycoplasmaBadge tests={tests} /></div>
        </div>
        <div style={{ padding: '0 12px 12px' }}>
          <button className="btn btn-xs" onClick={() => setShowTest(true)}>Log mycoplasma test</button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-header-left">Event history</div>
          <button className="btn btn-sm btn-primary" onClick={() => setShowEvent(true)}><Plus size={13} /> New event</button>
        </div>
        {events.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text4)', fontSize: 12 }}>No seeding/splitting events logged yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Date', 'Type', 'Vessel / Vial', 'Passage', 'Live conc.', 'Media', 'Notes', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {events.map(e => (
                  <tr key={e.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 10px' }}>{e.date}</td>
                    <td style={{ padding: '6px 10px', textTransform: 'capitalize' }}>{e.event_type}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>
                      {e.event_type === 'freeze' || e.event_type === 'thaw'
                        ? (e.cryovial_count ? `${e.cryovial_count} vial(s)` : e.storage_location)
                        : e.vessel_type}
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{e.passage_from ?? '?'} → {e.passage_to ?? '?'}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)', fontVariantNumeric: 'tabular-nums' }}>
                      {e.live_conc_cells_ml ? e.live_conc_cells_ml.toLocaleString() : ''}
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{mediaStocks.find(m => m.id === e.media_id)?.name || ''}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{e.notes}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <button className="btn btn-xs btn-danger" onClick={() => removeEvent(e.id)} aria-label="Delete"><Trash2 size={12} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showEvent && (
        <EventFormModal cellLine={cellLine} mediaStocks={mediaStocks} protocols={protocols} onSave={saveEvent} onClose={() => setShowEvent(false)}
          onMediaCreated={onMediaCreated} projectId={projectId} toast={toast} />
      )}
      {showTest && <MycoplasmaFormModal onSave={saveTest} onClose={() => setShowTest(false)} />}
    </div>
  )
}

export function CellLinesPanel({ projectId, protocols, toast }) {
  const [cellLines, setCellLines] = useState([])
  const [mediaStocks, setMediaStocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const [cl, ms] = await Promise.all([getCellLines(projectId), getMediaStocks(projectId)])
      setCellLines(cl); setMediaStocks(ms)
    } catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [projectId])

  useEffect(() => { load() }, [load])

  const handleSave = async (form) => {
    try {
      if (editing) { await updateCellLine(editing.id, form); toast('Cell line updated') }
      else { await createCellLine(projectId, form); toast('Cell line added') }
      setShowForm(false); setEditing(null); load()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDelete = async (c) => {
    if (!confirm(`Delete cell line "${c.name}"? This removes its event and test history.`)) return
    try { await deleteCellLine(c.id); toast('Deleted'); load() } catch (e) { toast(e.message, 'error') }
  }

  const onMediaCreated = (m) => setMediaStocks(prev => [m, ...prev])

  if (selected) {
    const current = cellLines.find(c => c.id === selected.id) || selected
    return (
      <div className="ed-body">
        <CellLineDetail cellLine={current} cellLines={cellLines} mediaStocks={mediaStocks} protocols={protocols} onBack={() => setSelected(null)}
          onMediaCreated={onMediaCreated} projectId={projectId} toast={toast} onChanged={load} />
      </div>
    )
  }

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-header-left">
            <div className="card-dot" style={{ background: 'var(--blue)' }} />
            Cell lines in this project
          </div>
          <button className="btn btn-sm btn-primary" data-tour="cl-new" onClick={() => { setEditing(null); setShowForm(true) }}>
            <Plus size={13} /> New cell line
          </button>
        </div>
        {loading ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
        ) : cellLines.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text4)' }}>
            <Dna size={28} style={{ marginBottom: 8, opacity: .5 }} />
            <div style={{ fontSize: 13 }}>No cell lines yet — register a line to track its passage history and mycoplasma status.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Name', 'Species', 'Passage', 'Storage', 'Status', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600, color: 'var(--text4)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cellLines.map(c => (
                  <tr key={c.id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => setSelected(c)}>
                    <td style={{ padding: '6px 10px', fontWeight: 500 }}>{c.name}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{c.species}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{c.current_passage}</td>
                    <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{c.storage_location}</td>
                    <td style={{ padding: '6px 10px' }}>{c.status ? c.status[0].toUpperCase() + c.status.slice(1) : ''}</td>
                    <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-xs" onClick={() => { setEditing(c); setShowForm(true) }}><Pencil size={12} /> Edit</button>
                      {' '}
                      <button className="btn btn-xs btn-danger" onClick={() => handleDelete(c)} aria-label="Delete"><Trash2 size={12} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <CellLineFormModal initial={editing} cellLines={cellLines} onSave={handleSave} onClose={() => { setShowForm(false); setEditing(null) }} />
      )}
    </div>
  )
}
