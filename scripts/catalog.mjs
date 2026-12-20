import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import sharp from 'sharp'
const data = (f) => JSON.parse(readFileSync('.cache/' + f + '.json'))
const names = data('starnames')
const stars = data('stars.6')
  .features.map(({ id, properties: p, geometry: g }) => {
    const n = names[id] || {}
    return [
      id,
      ...g.coordinates,
      p.mag,
      Number(p.bv) || 0,
      n.ko || n.name || '',
      n.name || '',
      n.c || '',
      n.hd || '',
    ]
  })
  .sort((a, b) => a[3] - b[3])
const lines = data('constellations.lines').features
const groups = data('constellations').features.map(({ id, properties: p, geometry: g }, i) => {
  if (id !== lines[i].id) throw Error(id)
  return [id, ...g.coordinates, p.ko, p.name, lines[i].geometry.coordinates]
})
const deep = data('messier').features.map(({ id, properties: p, geometry: g }) => [
  id,
  ...g.coordinates,
  p.type,
  p.mag,
  p.alt,
  p.desig,
])
writeFileSync('packages/astronomy/data.json', JSON.stringify({ stars, groups, deep }))
const base = 'apps/web/public/'
mkdirSync(base + 'maps', { recursive: true })
const licenses = ['.cache/LICENSE', 'node_modules/@fontsource-variable/pretendard/LICENSE']
for (const dep of Object.keys(JSON.parse(readFileSync('package.json')).dependencies)) {
  const f = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT']
    .map((l) => 'node_modules/' + dep + '/' + l)
    .find((x) => existsSync(x))
  if (f && !licenses.includes(f)) licenses.push(f)
}
writeFileSync(
  base + 'credits.txt',
  'StarWeave\n\nPlanetary maps and Milky Way — Solar System Scope, https://www.solarsystemscope.com/textures/ (resized, WebP conversion). CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\nWeather (optional) — Open-Meteo, https://open-meteo.com/ CC BY 4.0.\nStar and Messier catalog extracts, constellation lines and names — Olaf Frohn, D3-Celestial https://github.com/ofrohn/d3-celestial\n' +
    readFileSync('scripts/NOTICES.txt', 'utf8') +
    '\n' +
    readFileSync('node_modules/astronomy-engine/esm/astronomy.js', 'utf8').split('*/')[0] +
    '\n' +
    licenses.map((p) => '\n' + p + '\n' + readFileSync(p, 'utf8').replace(/[ \t]+(?=\r?$)/gm, '')).join('\n'),
)
for (const [file, out] of Object.entries({
  earth_daymap: 'Earth',
  earth_nightmap: 'night',
  earth_clouds: 'cloud',
  moon: 'Moon',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  saturn_ring_alpha: 'ring',
  venus_atmosphere: 'Venus',
  mercury: 'Mercury',
  uranus: 'Uranus',
  neptune: 'Neptune',
  sun: 'Sun',
  stars_milky_way: 'sky',
})) {
  const sky = out === 'sky'
  await sharp('.cache/' + (sky ? '8k_' : '2k_') + file)
    .resize({ width: sky ? 4096 : out === 'ring' ? 2048 : 1536 })
    .webp({ quality: sky ? 93 : 85 })
    .toFile(base + 'maps/' + out + '.webp')
}
console.log(stars.length, groups.length, deep.length)
