// localDate() is the local calendar day, not the UTC day (toISOString was a day behind after midnight in the CET/CEST zone).
import assert from 'node:assert'
import { localDate } from './constants.js'
assert.equal(localDate(new Date(2026, 11, 14, 0, 30)), '2026-12-14')  // 00:30 local
assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), '2026-01-05')
console.log('ok')
