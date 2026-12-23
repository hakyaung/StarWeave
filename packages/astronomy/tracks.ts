import { target } from './index'
import { delta } from './geometry'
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
