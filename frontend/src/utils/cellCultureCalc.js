// Vessel reference data (public Thermo Fisher culture-vessel guidelines).
// cells = recommended seeding cell number for the vessel; mediumMl = recommended growth medium volume.
export const VESSELS = {
  '35mm Dish':       { surfaceAreaCm2: 8.8,  cells: 300000,    mediumMl: 2 },
  '60mm Dish':       { surfaceAreaCm2: 21.5, cells: 800000,    mediumMl: 5 },
  '100mm Dish':      { surfaceAreaCm2: 56.7, cells: 2200000,   mediumMl: 12 },
  '150mm Dish':      { surfaceAreaCm2: 145,  cells: 5000000,   mediumMl: 30 },
  '6-well Plate':    { surfaceAreaCm2: 9.6,  cells: 300000,    mediumMl: 2 },
  '12-well Plate':   { surfaceAreaCm2: 3.5,  cells: 100000,    mediumMl: 1.5 },
  '24-well Plate':   { surfaceAreaCm2: 1.9,  cells: 50000,     mediumMl: 0.75 },
  '48-well Plate':   { surfaceAreaCm2: 1.1,  cells: 30000,     mediumMl: 0.3 },
  '96-well Plate':   { surfaceAreaCm2: 0.32, cells: 10000,     mediumMl: 0.15 },
  'T-25 Flask':      { surfaceAreaCm2: 25,   cells: 700000,    mediumMl: 4 },
  'T-75 Flask':      { surfaceAreaCm2: 75,   cells: 2100000,   mediumMl: 12 },
  'T-175 Flask':     { surfaceAreaCm2: 175,  cells: 4900000,   mediumMl: 44 },
}

// Common cell lines quick-pick, with species pre-fill (name -> species).
export const COMMON_CELL_LINES = {
  'HEK293': 'Homo sapiens', 'HEK293T': 'Homo sapiens', 'HeLa': 'Homo sapiens',
  'CHO': 'Cricetulus griseus', 'CHO-S': 'Cricetulus griseus',
  'Jurkat': 'Homo sapiens', 'PC-12': 'Rattus norvegicus', 'NIH/3T3': 'Mus musculus',
  'Sf9': 'Spodoptera frugiperda', 'Sf21': 'Spodoptera frugiperda',
  'Hi5 (BTI-TN-5B1-4)': 'Trichoplusia ni', 'RAW 264.7': 'Mus musculus',
  'COS-7': 'Chlorocebus aethiops (African green monkey)', 'MDCK': 'Canis lupus familiaris',
}

// Seeding: how much of a viable-cell-density stock to add, plus fresh media top-up, to hit
// the vessel's recommended cell number. C1V1 = C2V2, solved for V1.
export function calcSeeding({ vessel, viableCellsPerMl }) {
  const v = VESSELS[vessel]
  if (!v || !viableCellsPerMl) return null
  const stockVolumeMl = v.cells / viableCellsPerMl
  const mediaTopUpMl = Math.max(0, v.mediumMl - stockVolumeMl)
  return { targetCells: v.cells, stockVolumeMl, mediaTopUpMl, vesselMediumMl: v.mediumMl, tooDilute: stockVolumeMl > v.mediumMl }
}

// Splitting: volume to transfer from the current culture to hit a splitting ratio (e.g. 1:5),
// plus fresh media top-up to reach the (optionally different) target vessel's recommended volume.
export function calcSplitting({ currentVolumeMl, ratio, targetVessel }) {
  const denom = Number(String(ratio).split(':')[1] || ratio)
  if (!currentVolumeMl || !denom) return null
  const transferVolumeMl = currentVolumeMl / denom
  const targetMediumMl = targetVessel ? (VESSELS[targetVessel]?.mediumMl ?? currentVolumeMl) : currentVolumeMl
  const mediaTopUpMl = Math.max(0, targetMediumMl - transferVolumeMl)
  return { transferVolumeMl, mediaTopUpMl, targetMediumMl }
}
