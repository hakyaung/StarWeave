import { eciToEcf, ecfToLookAngles, gstime, propagate, twoline2satrec } from 'satellite.js'
import { type Frame, target, type Target } from './index'
import { delta, rad, dot, xyz, wrap, type Vec } from './geometry'
import comets from './comets.json'
export const showers = [
  target('PER', '페르세우스자리 유성우', 'Perseids', '유성우', 48, 58, { code: '8월 13일경' }),
  target('GEM', '쌍둥이자리 유성우', 'Geminids', '유성우', 112, 33, { code: '12월 14일경' }),
]
export function cometList(d: Date) {
  const day = (+d - Date.UTC(2024, 0, 1)) / 86400000,
    i = Math.floor(day),
    u = day - i
  if (i < 0 || i >= comets[0].pos.length - 1) return []
  return comets.map(({ id, name, en, pos }) =>
    target(
      id,
      name,
      en,
      '혜성',
      pos[i][0] + u * delta(pos[i + 1][0] - pos[i][0]),
      pos[i][1] * (1 - u) + pos[i + 1][1] * u,
    ),
  )
}
export function satellites(f: Frame, tle: string) {
  const out: Target[] = [],
    lines = tle.trim().split(/\r?\n/)
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const [name, a, b] = lines.slice(i, i + 3)
    if (!a.startsWith('1 ') || !b.startsWith('2 ')) continue
    const sat = twoline2satrec(a, b)
    if (Math.abs(+f.date / 86400000 + 2440587.5 - sat.jdsatepoch) > 5) continue
    const pos = propagate(sat, f.date)
    if (!pos) continue
    const h = ecfToLookAngles(
      { latitude: f.site.lat * rad, longitude: f.site.lon * rad, height: f.site.height / 1000 },
      eciToEcf(pos.position, gstime(f.date)),
    )
    const local = xyz(-h.azimuth / rad, h.elevation / rad)
    const [x, y, z] = f.rotation.map((r) => dot(r as Vec, local))
    out.push(
      target(
        'NORAD ' + sat.satnum,
        sat.satnum === '25544' ? '국제우주정거장' : name.trim(),
        name.trim(),
        '위성',
        wrap(Math.atan2(y, x) / rad),
        Math.asin(z) / rad,
      ),
    )
  }
  return out
}
