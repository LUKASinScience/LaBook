// Run: node frontend/src/utils/cellCultureCalc.test.mjs
import assert from 'node:assert'
import { calcSeeding, calcSplitting } from './cellCultureCalc.js'
const ok = calcSeeding({ vessel: '6-well Plate', viableCellsPerMl: 1e6 })
assert.strictEqual(ok.stockVolumeMl, 0.3)
assert.strictEqual(ok.tooDilute, false)
// stock so dilute that the needed volume exceeds what the vessel holds
assert.strictEqual(calcSeeding({ vessel: '6-well Plate', viableCellsPerMl: 1e5 }).tooDilute, true)
assert.strictEqual(calcSplitting({ currentVolumeMl: 10, ratio: '1:5' }).transferVolumeMl, 2)
console.log('ok')
