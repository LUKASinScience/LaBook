import structuralBiology from './structural-biology.js'
import generic from './generic.js'

const BASE_DISCIPLINES = {
  'structural-biology': structuralBiology,
  'generic': generic,
}

// Starter templates for "New experiment": activity types per template. Types the
// active pack doesn't define are skipped (e.g. no Agarose Gel in Structural Biology).
export const EXPERIMENT_TEMPLATES = {
  'Blank': [],
  'PCR': ['PCR', 'Agarose Gel'],
  'Western Blot': ['SDS-PAGE', 'Western Blot'],
  'Protein purification': ['Buffer Preparation', 'Cell Lysis', 'Protein Purification', 'SDS-PAGE'],
  'Cell culture': ['Cell Culture'],
}

const CUSTOM_PREFIX = 'labook_custom_pack_'
const KEY_PREFIX = 'labook_discipline_'
const DEFAULT_ID = 'structural-biology' // preserves behaviour for existing users

function loadCustomPacks() {
  const packs = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(CUSTOM_PREFIX)) continue
      try {
        const pack = JSON.parse(localStorage.getItem(key))
        if (pack?.id) packs[pack.id] = pack
      } catch { /* skip malformed */ }
    }
  } catch { /* localStorage unavailable */ }
  return packs
}

export function getAllDisciplines() {
  return { ...BASE_DISCIPLINES, ...loadCustomPacks() }
}

// Re-exported for existing consumers (e.g. AuthGate's picker) that iterate a flat map.
export const DISCIPLINES = new Proxy({}, {
  get(_, prop) { return getAllDisciplines()[prop] },
  ownKeys() { return Reflect.ownKeys(getAllDisciplines()) },
  getOwnPropertyDescriptor(_, prop) {
    const all = getAllDisciplines()
    return prop in all ? { enumerable: true, configurable: true, value: all[prop] } : undefined
  },
})

export function getDisciplines(username) {
  if (!username) return [DEFAULT_ID]
  try {
    const raw = localStorage.getItem(KEY_PREFIX + username)
    if (!raw) return [DEFAULT_ID]
    const parsed = JSON.parse(raw)
    // Back-compat: older versions stored a single string, not a JSON array.
    if (Array.isArray(parsed)) return parsed.length ? parsed : [DEFAULT_ID]
    return [DEFAULT_ID]
  } catch {
    // raw value was a plain (pre-array) string
    try {
      const raw = localStorage.getItem(KEY_PREFIX + username)
      return raw ? [raw] : [DEFAULT_ID]
    } catch { return [DEFAULT_ID] }
  }
}

export function setDisciplines(username, ids) {
  if (!username || !Array.isArray(ids) || ids.length === 0) return
  const all = getAllDisciplines()
  const valid = ids.filter(id => all[id])
  if (!valid.length) return
  try { localStorage.setItem(KEY_PREFIX + username, JSON.stringify(valid)) } catch { /* ignore */ }
}

// Back-compat single-value helpers (kept for anything not yet updated to multi-select).
export function getDiscipline(username) { return getDisciplines(username)[0] }
export function setDiscipline(username, id) { setDisciplines(username, [id]) }

export function saveCustomPack(pack) {
  if (!pack?.id || !pack?.label || !pack?.categories || !pack?.activityDefaults) {
    throw new Error('Pack must have id, label, categories, and activityDefaults')
  }
  const normalized = {
    id: pack.id, label: pack.label, categories: pack.categories,
    fieldOptions: pack.fieldOptions || {}, activityDefaults: pack.activityDefaults,
    chimeraxPlugins: pack.chimeraxPlugins || [],
  }
  localStorage.setItem(CUSTOM_PREFIX + pack.id, JSON.stringify(normalized))
  return normalized
}

export function exportPack(pack) {
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `labook-pack-${pack.id}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function currentUsername() {
  try {
    const u = JSON.parse(sessionStorage.getItem('labook_user'))
    return u?.name || null
  } catch { return null }
}

function mergePacks(packs) {
  if (packs.length === 1) return packs[0]
  const categories = []
  const catIndex = {}
  for (const pack of packs) {
    for (const cat of pack.categories) {
      if (catIndex[cat.id] !== undefined) {
        const existing = categories[catIndex[cat.id]]
        existing.activities = [...new Set([...existing.activities, ...cat.activities])]
      } else {
        catIndex[cat.id] = categories.length
        categories.push({ ...cat, activities: [...cat.activities] })
      }
    }
  }
  return {
    id: packs.map(p => p.id).join('+'),
    label: packs.map(p => p.label).join(' + '),
    categories,
    fieldOptions: Object.assign({}, ...packs.map(p => p.fieldOptions || {})),
    activityDefaults: Object.assign({}, ...packs.map(p => p.activityDefaults || {})),
    chimeraxPlugins: [...new Set(packs.flatMap(p => p.chimeraxPlugins || []))],
  }
}

export function activeDisciplinePack() {
  const all = getAllDisciplines()
  const ids = getDisciplines(currentUsername())
  const packs = ids.map(id => all[id]).filter(Boolean)
  return packs.length ? mergePacks(packs) : all[DEFAULT_ID]
}
