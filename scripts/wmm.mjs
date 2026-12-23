import { readFileSync, writeFileSync } from 'node:fs'
// World Magnetic Model coefficients and official test values from NOAA NCEI (WMM2025COF.zip).
const numbers = (line) => line.trim().split(/\s+/).map(Number)
const [head, ...rows] = readFileSync('.cache/WMM.COF', 'utf8').trim().split(/\r?\n/)
const [epoch, model] = head.trim().split(/\s+/)
const terms = rows.map(numbers).filter((r) => r.length === 6 && r.every(Number.isFinite))
if (terms.length !== 90) throw Error('Expected 90 degree-12 terms, found ' + terms.length)
writeFileSync('packages/astronomy/wmm.json', JSON.stringify({ model, epoch: Number(epoch), terms }))
// Rows: decimal year, height (km), latitude, longitude, declination (deg), X, Y, Z (nT).
const tests = readFileSync('.cache/WMM2025_TestValues.txt', 'utf8')
  .split(/\r?\n/)
  .filter((line) => /^\s*\d/.test(line))
  .map(numbers)
  .map(([year, km, lat, lon, decl, , , x, y, z]) => [year, km, lat, lon, decl, x, y, z])
writeFileSync(
  'tests/wmm.json',
  '[\n' + tests.map((r) => '  ' + JSON.stringify(r).replaceAll(',', ', ')).join(',\n') + '\n]\n',
)
console.log(model, terms.length, 'terms,', tests.length, 'test values')
