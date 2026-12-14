// Run: node frontend/src/utils/columnCalc.test.mjs
import assert from 'node:assert'
import * as c from './columnCalc.js'
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} != ${b}`)
near(c.bedVolumeMl(1.6, 10), 20.106193)
near(c.linearVelocity(1, 1.6), 29.84155183)
near(c.flowFromLinear(c.linearVelocity(2, 1.6), 1.6), 2)
near(c.runTimeMin(5, 20.106193, 1), 100.530965)
near(c.mwFromMass(0.05, 1e-3, 1), 50) // 0.05 g in 1 L at 1 mM
assert.strictEqual(c.bedVolumeMl(0, 10), null)
assert.strictEqual(c.mwFromMass(1, 0, 1), null)
assert.strictEqual(c.flowFromLinear(0, 1.6), null)
console.log('ok')
