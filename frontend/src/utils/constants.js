import { activeDisciplinePack, EXPERIMENT_TEMPLATES } from '../disciplines/index.js'

const pack = activeDisciplinePack()

// ── Activity categories with fixed colors ─────────────────────────────────────
export const ACTIVITY_CATEGORIES = pack.categories
export const ACTIVITY_TYPES = ACTIVITY_CATEGORIES.flatMap(c => c.activities)

export function getActivityColor(type) {
  for (const cat of ACTIVITY_CATEGORIES)
    if (cat.activities.includes(type)) return { bg: cat.color, light: cat.light }
  return { bg: '#374151', light: '#f3f4f6' }
}

export function getActivityCategory(type) {
  return ACTIVITY_CATEGORIES.find(c => c.activities.includes(type)) || ACTIVITY_CATEGORIES[ACTIVITY_CATEGORIES.length - 1]
}

export function getBadgeClass(t) {
  if (!t) return 'badge-default'
  const cat = getActivityCategory(t)
  const map = { wetlab: 'badge-cryo', protein: 'badge-comp', cryoem: 'badge-prot', processing: 'badge-cell', analysis: 'badge-prot', custom: 'badge-default' }
  return map[cat.id] || 'badge-default'
}

// ── Dropdown options per field ────────────────────────────────────────────────
// Format: { label, options: string[] }
// In ActivityModal, any field with a matching key here gets a dropdown.
export const FIELD_OPTIONS = pack.fieldOptions

// ── ChimeraX plugins ─────────────────────────────────────────────────────────
export const CHIMERAX_PLUGINS = pack.chimeraxPlugins

export const ACTIVITY_DEFAULTS = pack.activityDefaults

// Any activity type with a "Command" field (or literally "Compute Job")
// gets the Computational Record treatment — script/log/output upload,
// protocol/input-job lineage — not just the one type named "Compute Job".
export function isComputationalType(type) {
  if (type === 'Compute Job') return true
  const fields = ACTIVITY_DEFAULTS[type]
  return !!fields && 'Command' in fields
}

// Planned activities for a "New experiment" template, fields from the pack's defaults.
export function templateActivities(name, date) {
  return (EXPERIMENT_TEMPLATES[name] || []).filter(t => ACTIVITY_DEFAULTS[t])
    .map(type => ({ type, date, details: { ...ACTIVITY_DEFAULTS[type] }, files: [], paper_ids: [], status: 'planned' }))
}

export const LAB_PEOPLE = ["Lukas"]

export const PROJECT_COLORS = [
  "#0f766e", "#0369a1", "#b45309", "#9f1239",
  "#1e3a8a", "#7c3aed", "#374151",
]

// Local calendar date (YYYY-MM-DD). toISOString() is UTC and shows yesterday for the first hour or two after midnight.
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
