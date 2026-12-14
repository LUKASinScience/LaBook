// Column / molar-mass helpers. Return null for invalid input so the UI shows "—".
const pos = x => Number.isFinite(x) && x > 0
const area = d => Math.PI * (d / 2) ** 2

export const bedVolumeMl = (dCm, hCm) => (pos(dCm) && pos(hCm) ? area(dCm) * hCm : null)
export const linearVelocity = (mlMin, dCm) => (pos(mlMin) && pos(dCm) ? (mlMin * 60) / area(dCm) : null)
export const flowFromLinear = (cmH, dCm) => (pos(cmH) && pos(dCm) ? (cmH * area(dCm)) / 60 : null)
export const runTimeMin = (cv, bedMl, mlMin) => (pos(cv) && pos(bedMl) && pos(mlMin) ? (cv * bedMl) / mlMin : null)
export const mwFromMass = (massG, molar, volL) => (pos(massG) && pos(molar) && pos(volL) ? massG / (molar * volL) : null)
