import { writeFileSync } from 'node:fs'
const refs = []
for (const [id, body, lat, lon, epoch] of [
  [301, 'Moon', 37.5665, 126.978, '2026-12-19 15:00'],
  [499, 'Mars', -33.8688, 151.2093, '2025-03-01 10:00'],
  [699, 'Saturn', 51.5, -0.127, '2024-09-08 00:00'],
  [599, 'Jupiter', 40.71, -74, '2025-01-01 02:00'],
]) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: "'" + id + "'",
    OBJ_DATA: 'NO',
    CENTER: "'coord@399'",
    COORD_TYPE: 'GEODETIC',
    SITE_COORD: "'" + [lon, lat, 0].join(',') + "'",
    TLIST: "'" + epoch + "'",
    TLIST_TYPE: "'CAL'",
    QUANTITIES: "'4'",
    CSV_FORMAT: 'YES',
    ANG_FORMAT: 'DEG',
    APPARENT: 'AIRLESS',
    EXTRA_PREC: 'YES',
  })
  const url = 'https://ssd.jpl.nasa.gov/api/horizons.api?' + params
  const r = await fetch(url)
  const j = await r.json()
  if (!j.result?.includes('$$SOE')) throw Error(JSON.stringify(j).slice(0, 350))
  const row = j.result.split('$$SOE')[1].split('$$EOE')[0].trim()
  console.log(body, row)
  const [az, alt] = row.split(',').slice(3, 5).map(Number)
  refs.push({ body, lat, lon, time: epoch.replace(' ', 'T') + ':00Z', az, alt, url })
}
writeFileSync('tests/horizons.json', JSON.stringify(refs, null, 2))
