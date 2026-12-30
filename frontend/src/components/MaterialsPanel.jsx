import { useState, useEffect, useRef, useCallback } from 'react'
import { X, ClipboardList, Package, Check, Trash2, Download, Upload, FlaskConical } from 'lucide-react'
import {
  getOrderList, getInventory, createInventoryItem, updateInventoryItem,
  deleteInventoryItem, importInventory, orderListExportUrl, inventoryExportUrl, scanInventoryBarcode,
} from '../utils/api.js'
import { BarcodeScanButton } from './BarcodeScanButton.jsx'
import { StocksPanel } from './StocksPanel.jsx'

function InventoryFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    vendor: initial?.vendor || '',
    cat_number: initial?.cat_number || '',
    quantity: initial?.quantity ?? 0,
    unit: initial?.unit || '',
    notes: initial?.notes || '',
    barcode: initial?.barcode || '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    await onSave({ ...form, quantity: Number(form.quantity) || 0 })
    setSaving(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial?.id ? 'Edit inventory item' : 'Add inventory item'}</span>
          <button aria-label="Close" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label>Name *</label>
            <input autoFocus value={form.name} onChange={e => set('name', e.target.value)} />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Vendor</label>
              <input value={form.vendor} onChange={e => set('vendor', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Cat #</label>
              <input className="input-mono" value={form.cat_number} onChange={e => set('cat_number', e.target.value)} />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Quantity</label>
              <input type="number" step="any" value={form.quantity} onChange={e => set('quantity', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Unit</label>
              <input value={form.unit} onChange={e => set('unit', e.target.value)} placeholder="e.g. bottles, boxes" />
            </div>
          </div>
          <div className="form-group">
            <label>Barcode</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="input-mono" value={form.barcode} onChange={e => set('barcode', e.target.value)}
                placeholder="Scan, or a USB scanner types here" style={{ flex: 1 }} />
              <BarcodeScanButton onScan={code => set('barcode', code)} />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.name.trim()}>
            {saving ? <span className="spinner" /> : null}
            {initial?.id ? 'Save changes' : 'Add item'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function MaterialsPanel({ user, toast }) {
  const [subTab, setSubTab] = useState('orders')
  const [orderList, setOrderList] = useState([])
  const [inventory, setInventory] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef()

  const load = useCallback(async () => {
    setLoading(true)
    try { setOrderList(await getOrderList(user.name)) }
    catch { setOrderList([]) }
    try { setInventory(await getInventory()) }
    catch (e) { toast(e.message, 'error') }
    setLoading(false)
  }, [user.name])

  useEffect(() => { load() }, [load])

  const handleSaveItem = async (form) => {
    try {
      if (editing?.id) { await updateInventoryItem(editing.id, form); toast('Item updated') }
      else { await createInventoryItem(form); toast('Item added') }
      setShowForm(false); setEditing(null)
      load()
    } catch (e) { toast(e.message, 'error') }
  }

  const handleScan = async (code) => {
    try {
      const { match, barcode, suggestion } = await scanInventoryBarcode(code)
      if (match) {
        toast(`Found "${match.name}" — update its quantity`)
        setEditing(match)
      } else if (suggestion) {
        toast(`Not in your inventory. Found online (${suggestion.source}): "${suggestion.name}" — check the details`)
        setEditing({ barcode, name: suggestion.name, vendor: suggestion.vendor })
      } else {
        toast('New barcode — fill in the product details')
        setEditing({ barcode })
      }
      setShowForm(true)
    } catch (e) { toast(e.message, 'error') }
  }

  const handleDeleteItem = async (item) => {
    if (!confirm(`Remove "${item.name}" from inventory?`)) return
    try { await deleteInventoryItem(item.id); toast('Removed'); load() }
    catch (e) { toast(e.message, 'error') }
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const res = await importInventory(file)
      toast(`Imported ${res.imported} item(s)`)
      load()
    } catch (err) { toast(err.message, 'error') }
    setImporting(false)
  }

  const sortedOrders = [...orderList].sort((a, b) => (b.missing - a.missing))
  const missingCount = orderList.filter(o => o.missing).length

  return (
    <div className="ed-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <button data-tour="mat-orders" onClick={() => setSubTab('orders')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'orders' ? 600 : 400,
            border: subTab === 'orders' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'orders' ? 'var(--blue)' : 'transparent',
            color: subTab === 'orders' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <ClipboardList size={13} /> Order List {orderList.length > 0 ? `(${orderList.length})` : ''}
        </button>
        <button onClick={() => setSubTab('inventory')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'inventory' ? 600 : 400,
            border: subTab === 'inventory' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'inventory' ? 'var(--blue)' : 'transparent',
            color: subTab === 'inventory' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Package size={13} /> Inventory {inventory.length > 0 ? `(${inventory.length})` : ''}
        </button>
        <button data-tour="mat-stocks" onClick={() => setSubTab('stocks')}
          style={{ padding: '5px 12px', fontSize: 12, fontWeight: subTab === 'stocks' ? 600 : 400,
            border: subTab === 'stocks' ? 'none' : '1px solid var(--border)', borderRadius: 5, cursor: 'pointer',
            background: subTab === 'stocks' ? 'var(--blue)' : 'transparent',
            color: subTab === 'stocks' ? '#fff' : 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <FlaskConical size={13} /> Stocks
        </button>
      </div>

      {subTab === 'stocks' && <StocksPanel user={user} toast={toast} />}

      {subTab === 'orders' && (
        <div className="card">
          <div className="card-header">
            <div className="card-header-left">
              <div className="card-dot" style={{ background: missingCount > 0 ? 'var(--red)' : 'var(--green)' }} />
              Materials needed across experiments
              {missingCount > 0 && <span style={{ fontSize: 11, color: 'var(--red)', fontWeight: 600 }}>· {missingCount} missing</span>}
            </div>
            {missingCount > 0 && (
              <a href={orderListExportUrl(user.name)} style={{ fontSize: 11, color: 'var(--blue)', textDecoration: 'none' }}>
                <Download size={12} style={{verticalAlign:'-2px'}} /> Export .xlsx
              </a>
            )}
          </div>
          <div style={{ overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
            ) : sortedOrders.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No materials yet — link protocols to experiments to populate the order list.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Material', 'Vendor', 'Cat #', 'Size', 'Qty', 'Experiment', 'Protocol', ''].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                        color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedOrders.map((r, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)', background: r.missing ? 'var(--red-lt)' : 'transparent' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{r.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.vendor}</td>
                      <td style={{ padding: '6px 10px', fontFamily: 'var(--mono)', color: 'var(--text3)' }}>{r.cat_number}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.size}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.quantity}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{r.entry_title}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{r.protocol_title}</td>
                      <td style={{ padding: '6px 10px' }}>
                        {r.missing
                          ? <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--red)' }}>● missing</span>
                          : <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--green)', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Check size={10} /> in stock</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {subTab === 'inventory' && (
        <div className="card">
          <div className="card-header">
            <div className="card-header-left">
              <div className="card-dot" style={{ background: 'var(--blue)' }} />
              Lab inventory (shared)
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input ref={fileRef} type="file" accept=".xlsx,.csv" style={{ display: 'none' }} onChange={handleImport} />
              <BarcodeScanButton onScan={handleScan} />
              <a className="btn btn-sm hide-phone" href={inventoryExportUrl}>
                <Download size={13} /> Export .csv
              </a>
              <button className="btn btn-sm hide-phone" disabled={importing} onClick={() => fileRef.current?.click()}>
                {importing ? <span className="spinner" /> : <><Upload size={13} /> Import .csv/.xlsx</>}
              </button>
              <button className="btn btn-sm btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>+ Add item</button>
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)' }}>Loading…</div>
            ) : inventory.length === 0 ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--text4)', fontStyle: 'italic' }}>
                No inventory yet. Add items manually or import an .xlsx (columns: name, vendor, cat_number, quantity, unit).
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Name', 'Vendor', 'Cat #', 'Quantity', 'Unit', 'Notes', ''].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', fontSize: 10, fontWeight: 600,
                        color: 'var(--text4)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {inventory.map(item => (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{item.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{item.vendor}</td>
                      <td style={{ padding: '6px 10px', fontFamily: 'var(--mono)', color: 'var(--text3)' }}>{item.cat_number}</td>
                      <td style={{ padding: '6px 10px', fontWeight: 600, color: item.quantity > 0 ? 'var(--green)' : 'var(--red)' }}>{item.quantity}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text3)' }}>{item.unit}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text4)' }}>{item.notes}</td>
                      <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                        <button className="btn btn-xs" onClick={() => { setEditing(item); setShowForm(true) }}>Edit</button>
                        {' '}
                        <button className="btn btn-xs btn-danger" onClick={() => handleDeleteItem(item)} aria-label="Delete"><Trash2 size={12} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <InventoryFormModal initial={editing} onSave={handleSaveItem} onClose={() => { setShowForm(false); setEditing(null) }} />
      )}
    </div>
  )
}
