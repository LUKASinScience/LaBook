import { localDate } from './constants.js'
const API = '/api'
// Plain-language errors: a short cause plus a "what to do" sentence.
const hint = (msg, todo) => new Error(`${msg} ${todo}`)
const fetch = (...a) => window.fetch(...a).catch(() => {
  throw hint('LaBook server is not running.', 'Restart the app (start.sh), then reload this page.')
})
async function apiError(r) {
  const raw = await r.text()
  let d = raw
  try { const j = JSON.parse(raw); d = typeof j.detail === 'string' ? j.detail : (j.detail ? 'Some fields are invalid.' : raw) } catch { /* not JSON */ }
  if (/database is locked|address already in use|EADDRINUSE/i.test(d)) return hint('The database or port is busy.', 'Close other LaBook windows or copies and try again.')
  if (r.status === 413 || /too large/i.test(d)) return hint('That file is too large.', 'Use a smaller file or split it.')
  if (r.status === 409) return hint(d.length < 120 ? d : 'This conflicts with existing data.', 'Reload the page and check for a duplicate.')
  if (r.status === 422) return /^[A-Za-z]/.test(d) && d.length < 300 && !d.startsWith('Some fields') ? new Error(d) : hint('Some input is missing or invalid.', 'Check the highlighted fields and try again.')
  if (r.status >= 500) return hint('Something went wrong inside LaBook.', 'Try again; if it repeats, restart the app.')
  return new Error(d)
}
const req = (m, path, body) => fetch(`${API}${path}`, {
  method: m,
  headers: body ? { 'Content-Type': 'application/json' } : {},
  body: body ? JSON.stringify(body) : undefined
}).then(async r => {
  if (!r.ok) throw await apiError(r)
  return r.json()
})

// Auth
export const getSetupStatus  = ()              => req('GET',  '/setup/status')
export const initSetup        = (data_dir)      => req('POST', '/setup/init', { data_dir })
export const scanForDbs       = (path)          => req('GET',  `/setup/scan?path=${encodeURIComponent(path)}`)
export const getUsers         = ()              => req('GET',  '/users')
export const registerUser     = (name, pin, data_dir) => req('POST', '/auth/register', { name, pin, data_dir })
export const loginUser        = (name, pin)     => req('POST', '/auth/login', { name, pin })

// Projects
export const getProjects      = (username)      => req('GET',  `/users/${username}/projects`)
export const createProject    = (username, p)   => req('POST', `/users/${username}/projects`, p)
export const updateProject    = (id, p)         => req('PUT',  `/projects/${id}`, p)
export const deleteProject    = (id)            => req('DELETE', `/projects/${id}`)

// Entries
export const getEntries       = (pid)           => req('GET',  `/projects/${pid}/entries`)
export const createEntry      = (pid, e)        => req('POST', `/projects/${pid}/entries`, e)
export const updateEntry      = (id, e)         => req('PUT',  `/entries/${id}`, e)
export const deleteEntry      = (id)            => req('DELETE', `/entries/${id}`)

// Planned experiments
export const getPlanned       = (pid)           => req('GET',  `/projects/${pid}/planned`)
export const createPlanned    = (pid, p)        => req('POST', `/projects/${pid}/planned`, p)
export const plannedIcsUrl    = (pid)           => `${API}/projects/${pid}/planned/export.ics`
export const updatePlanned    = (id, p)         => req('PUT',  `/planned/${id}`, p)
export const deletePlanned    = (id)            => req('DELETE', `/planned/${id}`)
export const convertPlanned   = (id)            => req('POST', `/planned/${id}/convert`)

// Samples
export const getSamples       = (pid)           => req('GET',  `/projects/${pid}/samples`)
export const createSample     = (pid, s)        => req('POST', `/projects/${pid}/samples`, s)
export const updateSample     = (id, s)         => req('PUT',  `/samples/${id}`, s)
export const deleteSample     = (id)            => req('DELETE', `/samples/${id}`)

// Cell Lines
export const getCellLines        = (pid)        => req('GET',  `/projects/${pid}/cell-lines`)
export const createCellLine      = (pid, c)     => req('POST', `/projects/${pid}/cell-lines`, c)
export const updateCellLine      = (id, c)      => req('PUT',  `/cell-lines/${id}`, c)
export const deleteCellLine      = (id)         => req('DELETE', `/cell-lines/${id}`)
export const getCellLineEvents   = (id)         => req('GET',  `/cell-lines/${id}/events`)
export const createCellLineEvent = (id, e)      => req('POST', `/cell-lines/${id}/events`, e)
export const deleteCellLineEvent = (id)         => req('DELETE', `/cell-line-events/${id}`)
export const getMycoplasmaTests    = (id)       => req('GET',  `/cell-lines/${id}/mycoplasma-tests`)
export const createMycoplasmaTest  = (id, t)    => req('POST', `/cell-lines/${id}/mycoplasma-tests`, t)

// Media Stocks
export const getMediaStocks   = (pid)           => req('GET',  `/projects/${pid}/media-stocks`)
export const createMediaStock = (pid, m)        => req('POST', `/projects/${pid}/media-stocks`, m)
export const updateMediaStock = (id, m)         => req('PUT',  `/media-stocks/${id}`, m)
export const deleteMediaStock = (id)            => req('DELETE', `/media-stocks/${id}`)

// Cluster Log
export const getClusterNodes   = (pid)          => req('GET',  `/projects/${pid}/cluster-nodes`)
export const createClusterNode = (pid, n)       => req('POST', `/projects/${pid}/cluster-nodes`, n)
export const updateClusterNode = (id, n)        => req('PUT',  `/cluster-nodes/${id}`, n)
export const deleteClusterNode = (id)           => req('DELETE', `/cluster-nodes/${id}`)
export const getClusterRuns    = (pid, filters) => req('GET',  `/projects/${pid}/cluster-runs${filters ? '?' + new URLSearchParams(filters) : ''}`)
export const createClusterRun  = (pid, r)       => req('POST', `/projects/${pid}/cluster-runs`, r)
export const updateClusterRun  = (id, r)        => req('PUT',  `/cluster-runs/${id}`, r)
export const deleteClusterRun  = (id)           => req('DELETE', `/cluster-runs/${id}`)

// Grid Storage
export const getGridBoxes     = (pid)           => req('GET',  `/projects/${pid}/grid-boxes`)
export const createGridBox    = (pid, b)        => req('POST', `/projects/${pid}/grid-boxes`, b)
export const updateGridBox    = (id, b)         => req('PUT',  `/grid-boxes/${id}`, b)
export const deleteGridBox    = (id)            => req('DELETE', `/grid-boxes/${id}`)
export const updateGrid       = (id, g)         => req('PUT',  `/grids/${id}`, g)

// Bench Log
export const getBenchLog      = (pid, entryId)  => req('GET',  `/projects/${pid}/bench-log${entryId ? `?entry_id=${entryId}` : ''}`)
export const createBenchLog   = (pid, l)        => req('POST', `/projects/${pid}/bench-log`, l)
export const updateBenchLog   = (id, l)         => req('PUT',  `/bench-log/${id}`, l)
export const deleteBenchLog   = (id)            => req('DELETE', `/bench-log/${id}`)

export const getVaultOverview = (pid)           => req('GET',  `/projects/${pid}/vault`)
export const getVaultSizes    = (username)      => req('GET',  `/users/${username}/vaults/sizes`)
export const getVaults        = (pid)           => req('GET',  `/projects/${pid}/vaults`)
export const createVault      = (pid, v)        => req('POST', `/projects/${pid}/vaults`, v)
export const updateVault      = (vid, v)        => req('PUT',  `/vaults/${vid}`, v)
export const deleteVault      = (vid)           => req('DELETE', `/vaults/${vid}`)
export const getVaultFiles    = (vid)           => req('GET',  `/vaults/${vid}/files`)
export const deleteVaultFile  = (vid, fname)    => req('DELETE', `/vaults/${vid}/files/${encodeURIComponent(fname)}`)
export const uploadVaultFile  = (vid, file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/vaults/${vid}/upload`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const getLanIp         = ()              => req('GET',  '/lan-ip')
export const getMobileScanning = ()             => req('GET',  '/setup/mobile-scanning')
export const setMobileScanning = (enabled, secure) => req('POST', '/setup/mobile-scanning', secure === undefined ? { enabled } : { enabled, secure })
export const getAiStatus       = ()              => req('GET',  '/ai/status')
export const setAiProvider     = (provider, api_key) => req('POST', '/ai/provider', { provider, api_key })
export const sendAiChat        = (message, history) => req('POST', '/ai/chat', { message, history })
export const confirmAiAction   = (action)           => req('POST', '/ai/confirm', action)
export const getLabShareStatus     = ()              => req('GET',  '/lab-share/status')
export const enableLabShareHost    = ()              => req('POST', '/lab-share/host/enable')
export const disableLabShareHost   = ()              => req('POST', '/lab-share/host/disable')
export const connectLabShareClient = (url, token)    => req('POST', '/lab-share/client/connect', { url, token })
export const disconnectLabShareClient = ()           => req('POST', '/lab-share/client/disconnect')

// Protocol materials / Inventory
export const getProtocolMaterials = (username, pid) => req('GET', `/users/${username}/protocols/${pid}/materials`)
export const saveProtocolMaterials = (username, pid, items) => req('POST', `/users/${username}/protocols/${pid}/materials`, { items })
export const getOrderList     = (username)      => req('GET',  `/users/${username}/order-list`)
export const orderListExportUrl = (username)    => `${API}/users/${username}/order-list/export`
export const getInventory     = ()              => req('GET',  '/inventory')
export const createInventoryItem = (item)       => req('POST', '/inventory', item)
export const updateInventoryItem = (id, item)   => req('PUT',  `/inventory/${id}`, item)
export const scanInventoryBarcode = (code)      => req('GET',  `/inventory/scan/${encodeURIComponent(code)}`)
export const deleteInventoryItem = (id)         => req('DELETE', `/inventory/${id}`)

export const getStocks        = ()              => req('GET',  '/stocks')
export const createStock      = (item)          => req('POST', '/stocks', item)
export const updateStock      = (id, item)      => req('PUT',  `/stocks/${id}`, item)
export const deleteStock      = (id)            => req('DELETE', `/stocks/${id}`)
export const importInventory  = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/inventory/import`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const inventoryExportUrl = `${API}/inventory/export`

// Papers
export const getPapers        = (pid)           => req('GET',  `/projects/${pid}/papers`)
export const getPaper        = (id)            => req('GET',  `/papers/${id}`)
export const createPaper      = (pid, p)        => req('POST', `/projects/${pid}/papers`, p)
export const updatePaper      = (id, p)         => req('PUT',  `/papers/${id}`, p)
export const deletePaper      = (id)            => req('DELETE', `/papers/${id}`)

// Protocols
export const getProtocols     = (username)      => req('GET',  `/users/${username}/protocols`)
export const createProtocol   = (username, p)   => req('POST', `/users/${username}/protocols`, p)
export const updateProtocol   = (id, p)         => req('PUT',  `/protocols/${id}`, p)
export const deleteProtocol   = (id)            => req('DELETE', `/protocols/${id}`)

export const uploadProtocol   = (username, file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/users/${username}/protocols/upload`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}

// Templates
export const getTemplates     = (username)      => req('GET',  `/users/${username}/templates`)
export const createTemplate   = (username, t)   => req('POST', `/users/${username}/templates`, t)
export const deleteTemplate   = (id)            => req('DELETE', `/templates/${id}`)

// Import
export const importPreview    = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/import/preview`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const importActivities = (entry_id, activities) =>
  req('POST', '/import/activities', { entry_id, activities })

// ── Markdown export (browser-side, no server needed) ──────────────────────────
export function exportEntryAsMarkdown(entry, projectName = '') {
  const date = entry.entry_date || localDate()
  const lines = [
    `---`,
    `title: ${entry.title}`,
    `date: ${date}`,
    `project: ${projectName}`,
    `experiment_id: ${entry.experiment_id || ''}`,
    `conductors: ${entry.conductors || ''}`,
    `supervisor: ${entry.supervisor || ''}`,
    `storage_path: ${entry.storage_path || ''}`,
    `---`,
    ``,
    `# ${entry.title}`,
    ``,
  ]
  if (entry.notes) {
    lines.push(`## Notes`, entry.notes, ``)
  }
  if (entry.activities?.length) {
    lines.push(`## Activities`)
    for (const act of entry.activities) {
      lines.push(``, `### ${act.type || act.name || 'Activity'}`)
      if (act.category) lines.push(`**Category:** ${act.category}`)
      for (const [k, v] of Object.entries(act)) {
        if (['type','name','category','id'].includes(k) || !v) continue
        if (k === 'details' && typeof v === 'object' && !Array.isArray(v)) {  // fields of the activity form
          for (const [dk, dv] of Object.entries(v)) if (dv) lines.push(`**${dk}:** ${Array.isArray(dv) ? dv.join(', ') : dv}`)
          continue
        }
        lines.push(`**${k}:** ${Array.isArray(v) ? v.join(', ') : v}`)
      }
    }
    lines.push(``)
  }
  const content = lines.join('\n')
  const blob = new Blob([content], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${date}_${entry.title.replace(/\s+/g,'_').slice(0,40)}.md`
  a.click()
  URL.revokeObjectURL(url)
}

export function exportProtocolAsMarkdown(protocol) {
  const lines = [
    `---`,
    `title: ${protocol.title}`,
    `type: ${protocol.activity_type || ''}`,
    `author: ${protocol.author || ''}`,
    `date: ${protocol.date || ''}`,
    `version: ${protocol.version || 1}`,
    `verified_by: ${protocol.verified_by || ''}`,
    `verified_date: ${protocol.verified_date || ''}`,
    `verification_note: ${protocol.verification_note || ''}`,
    `tags: ${protocol.tags || ''}`,
    `---`,
    ``,
  ]
  if (protocol.materials?.length) {
    lines.push(`## Materials`, ``,
      `| Name | Vendor | Cat# | Size | Quantity | Storage | Notes |`,
      `|---|---|---|---|---|---|---|`)
    for (const m of protocol.materials) {
      lines.push(`| ${m.name || ''} | ${m.vendor || ''} | ${m.cat_number || ''} | ${m.size || ''} | ${m.quantity || ''} | ${m.storage || ''} | ${m.notes || ''} |`)
    }
    lines.push(``)
  }
  lines.push(protocol.content || '')
  const content = lines.join('\n')
  const blob = new Blob([content], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `protocol_${protocol.title.replace(/\s+/g,'_').slice(0,40)}_v${protocol.version}.md`
  a.click()
  URL.revokeObjectURL(url)
}

// Attachments
export const uploadAttachment = (eid, file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/entries/${eid}/attachments`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const deleteAttachment = (eid, fname) =>
  req('DELETE', `/entries/${eid}/attachments/${encodeURIComponent(fname)}`)

export const uploadJobBundle = (eid, bundleId, file, tag = 'job-output') => {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('tag', tag)
  return fetch(`${API}/entries/${eid}/jobs/${bundleId}/upload`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}

export const pdfUrl = (eid) => `${API}/entries/${eid}/pdf`
export const getEntry = (eid) => req('GET', `/entries/${eid}`)

export function downloadProtocolTemplate(authorName) {
  const today = localDate()
  const content = `---
title: Your Protocol Title
type: Protein Purification
author: ${authorName || 'Lukas'}
date: ${today}
version: 1
verified_by: ${authorName || 'Lukas'}
verified_date: ${today}
verification_note: Tested 3x — describe conditions here
tags: your, tags, here
---

## Description
Brief description of what this protocol achieves and when to use it.

## Materials
- Item 1 (supplier, catalog number)
- Item 2
- Buffer A: 50 mM HEPES pH 7.5, 300 mM NaCl

## Steps
1. First step — be specific with volumes and times
2. Second step
3. Third step

## Notes
- Tip or caveat 1
- Tip or caveat 2

## Changelog
- v1 (${today}, ${authorName || 'Lukas'}): Initial version
`
  const blob = new Blob([content], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'protocol_template.md'; a.click()
  URL.revokeObjectURL(url)
}

export const syncProtocolsFolder  = (username) => req('POST', `/users/${username}/protocols/sync-folder`)
export const getProtocolsFolderPath = (username) => req('GET', `/users/${username}/protocols/folder-path`)
export const saveBackup = () => req('POST', '/backup')
export const getBackupStatus = () => req('GET', '/backup/status')
// confirm=false only validates the ZIP and returns which folders would be replaced
export const restoreBackup = (file, confirm) => { const f = new FormData(); f.append('file', file); f.append('confirm', confirm ? 'true' : 'false')
  return fetch(`${API}/backup/restore`, { method: 'POST', body: f }).then(async r => { if (!r.ok) throw new Error(await r.text()); return r.json() }) }

// Entry status, sign-off and [[links]]
export const setEntryStatus   = (id, status)  => req('PUT',  `/entries/${id}/status`, { status })
export const lockEntry        = (id)          => req('POST', `/entries/${id}/lock`)
export const verifyEntry      = (id)          => req('GET',  `/entries/${id}/verify`)
export const getEntryLinks    = (id)          => req('GET',  `/entries/${id}/links`)
export const duplicateEntry   = (id)          => req('POST', `/entries/${id}/duplicate`)
export const moveActivity     = (id, idx, targetId) => req('POST', `/entries/${id}/activities/${idx}/move`, { target_id: targetId })
export const getSampleMentions   = (id)       => req('GET',  `/samples/${id}/mentions`)
export const getProtocolMentions = (id)       => req('GET',  `/protocols/${id}/mentions`)
export const importRelionJob  = (pid, body)   => req('POST', `/projects/${pid}/cluster-runs/import-relion`, body)

// Inbox (phone quick capture) + equipment booking
const upl = (path, file, text = '') => { const f = new FormData(); f.append('file', file); f.append('text', text)
  return fetch(`${API}${path}`, { method: 'POST', body: f }).then(async r => { if (!r.ok) throw await apiError(r); return r.json() }) }
export const getInbox         = (pid)         => req('GET',  `/projects/${pid}/inbox`)
export const addInboxText     = (pid, text)   => req('POST', `/projects/${pid}/inbox/text`, { text })
export const addInboxFile     = (pid, file, text) => upl(`/projects/${pid}/inbox/upload`, file, text)
export const inboxFileUrl     = (id)          => `${API}/inbox/${id}/file`
export const deleteInboxItem  = (id)          => req('DELETE', `/inbox/${id}`)
export const assignInboxItem  = (id, entry_id) => req('POST', `/inbox/${id}/assign`, { entry_id })
export const getResources     = (pid)         => req('GET',  `/projects/${pid}/resources`)
export const createResource   = (pid, r)      => req('POST', `/projects/${pid}/resources`, r)
export const deleteResource   = (id)          => req('DELETE', `/resources/${id}`)
export const getBookings      = (pid)         => req('GET',  `/projects/${pid}/bookings`)
export const createBooking    = (b)           => req('POST', '/bookings', b)
export const deleteBooking    = (id)          => req('DELETE', `/bookings/${id}`)
// error text from the backend is JSON ({"detail": ...}); show the readable part
export const errMsg = (e) => { try { const d = JSON.parse(e.message).detail
  return typeof d === 'string' ? d : d?.message ? `${d.message}: ${d.conflict?.title || ''} ${d.conflict?.start} – ${d.conflict?.end}` : e.message } catch { return e.message } }

// Lab memory + provenance
export const searchMemory     = (q)           => req('GET',  `/memory/search?q=${encodeURIComponent(q)}`)
export const reindexMemory    = (relion_dirs) => req('POST', '/memory/reindex', { relion_dirs })
export const recordProvenance = (project_dir, hash) => req('POST', '/provenance/record', { project_dir, hash })
export const validateRecord = (record) => req('POST', '/provenance/validate', { record })
// body is the file itself, so the backend hashes exactly its bytes
export const saveRecordEntry = (pid, file, confirm) =>
  fetch(`${API}/projects/${pid}/provenance/entry?confirm=${!!confirm}`, { method: 'POST', body: file })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
export const provenanceMethods = (record, target) => req('POST', '/provenance/methods', { record, target })

// Chromatography
export const chromProtein = (sequence) => req('POST', '/chrom/protein', { sequence })
export const getChromRecipes = () => req('GET', '/chrom/recipes')
export const scaleChromRecipe = (id, body) => req('POST', `/chrom/recipes/${id}/scale`, body)
export const getChromRuns = (pid) => req('GET', `/projects/${pid}/chrom/runs`)
export const getChromRun = (rid, x0, x1) =>
  req('GET', `/chrom/runs/${rid}${x0 != null && x1 != null ? `?x0=${x0}&x1=${x1}` : ''}`)
export const getChromColumns = () => req('GET', '/chrom/columns')
export const uploadChromRun = (pid, fd) =>
  fetch(`${API}/projects/${pid}/chrom/runs`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
export const uploadPeakTable = (rid, file) => {
  const fd = new FormData(); fd.append('file', file)
  return fetch(`${API}/chrom/runs/${rid}/peak-table`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const previewTable = (file) => {
  const fd = new FormData(); fd.append('file', file)
  return fetch(`${API}/chrom/table-preview`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
export const chromWindow = (rid, x0, x1) => req('POST', `/chrom/runs/${rid}/window`, { x0, x1 })
export const deletePeakTable = (rid) => req('DELETE', `/chrom/runs/${rid}/peak-table`)
export const reanalyzeChromRun = (rid, settings) => req('POST', `/chrom/runs/${rid}/reanalyze`, settings)
export const compareChromRun = (rid, protocol_id) => req('POST', `/chrom/runs/${rid}/compare`, { protocol_id })
export const deleteChromRun = (rid) => req('DELETE', `/chrom/runs/${rid}`)
export const getChromProtocols = (pid) => req('GET', `/projects/${pid}/chrom/protocols`)
export const createChromProtocol = (pid, body) => req('POST', `/projects/${pid}/chrom/protocols`, body)
export const deleteChromProtocol = (id) => req('DELETE', `/chrom/protocols/${id}`)
export const saveChromPools = (rid, pools) => req('PUT', `/chrom/runs/${rid}/pools`, { pools })
export const previewChromPool = (rid, fractions) => req('POST', `/chrom/runs/${rid}/pool-preview`, { fractions })
export const getPurifWorkflows = (pid) => req('GET', `/projects/${pid}/purif/workflows`)
export const getPurifReferenceProtocols = (pid) => req('GET', `/projects/${pid}/purif/reference-protocols`)
export const createPurifWorkflow = (pid, body) => req('POST', `/projects/${pid}/purif/workflows`, body)
export const getPurifWorkflow = (wid) => req('GET', `/purif/workflows/${wid}`)
export const updatePurifWorkflow = (wid, body) => req('PUT', `/purif/workflows/${wid}`, body)
export const deletePurifWorkflow = (wid) => req('DELETE', `/purif/workflows/${wid}`)
export const addPurifStep = (wid, body) => req('POST', `/purif/workflows/${wid}/steps`, body)
export const deletePurifStep = (sid) => req('DELETE', `/purif/steps/${sid}`)
export const getPurifTable = (wid) => req('GET', `/purif/workflows/${wid}/table`)
export const purifToProtocol = (wid) => req('POST', `/purif/workflows/${wid}/protocol`)
export const setPurifReference = (wid, is_reference) => req('PUT', `/purif/workflows/${wid}/reference`, { is_reference })
export const addPurifCheck = (sid, body) => req('POST', `/purif/steps/${sid}/checks`, body)
export const updatePurifCheck = (cid, body) => req('PUT', `/purif/checks/${cid}`, body)
export const deletePurifCheck = (cid) => req('DELETE', `/purif/checks/${cid}`)
export const skipPurifCheck = (cid, reason) => req('POST', `/purif/checks/${cid}/skip`, { reason })
export const purifCheckFileUrl = (cid) => `${API}/purif/checks/${cid}/file`
export const uploadPurifCheckFile = (cid, file) => {
  const fd = new FormData()
  fd.append('file', file)
  return fetch(`${API}/purif/checks/${cid}/file`, { method: 'POST', body: fd })
    .then(async r => { if (!r.ok) throw await apiError(r); return r.json() })
}
