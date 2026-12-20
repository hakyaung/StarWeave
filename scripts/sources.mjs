import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
mkdirSync('.cache', { recursive: true })
const downloads = [
  ...[
    'stars.6.json',
    'starnames.json',
    'constellations.json',
    'constellations.lines.json',
    'dsos.6.json',
    'messier.json',
    'LICENSE',
  ].map((f) => [
    f,
    'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/' + (f === 'LICENSE' ? '' : 'data/') + f,
  ]),
  ...[
    '2k_earth_daymap',
    '2k_earth_clouds',
    '2k_earth_nightmap',
    '2k_moon',
    '2k_mars',
    '2k_jupiter',
    '2k_saturn',
    '2k_saturn_ring_alpha',
    '2k_mercury',
    '2k_venus_atmosphere',
    '2k_neptune',
    '2k_uranus',
    '2k_sun',
    '8k_stars_milky_way',
  ].map((f) => [
    f,
    'https://www.solarsystemscope.com/textures/download/' + f + (f.includes('ring') ? '.png' : '.jpg'),
  ]),
]
async function download([f, url]) {
  const name = '.cache/' + f
  if (existsSync(name)) return
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) })
    if (!res.ok) throw Error(res.status)
    const data = Buffer.from(await res.arrayBuffer())
    if (data.toString('utf8', 0, 10).includes('<')) throw Error('html')
    writeFileSync(name, data)
    console.log(f, data.length)
  } catch (err) {
    console.error(f, err.message, err.cause?.message)
    process.exitCode = 1
  }
}
while (downloads.length) await Promise.all(downloads.splice(0, 4).map(download))
