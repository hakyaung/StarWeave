import sharp from 'sharp'
// The mountains in front of the sky, 360° wide. Drawing them in the browser took up to 0.16 seconds of
// its first second.
const w = 5760,
  h = 470
let seed = 35482,
  picture = ''
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const n = (value) => value.toFixed(2)
for (let i = 0; i < 5; i++) {
  const ridge = new Float32Array(w)
  for (let count = 6; count < 4000; count *= 2) {
    const peaks = Array.from({ length: count }, rnd),
      tall = 132 * Math.pow(6 / count, 0.82)
    for (let x = 0; x < w; x++) {
      const k = (x * count) / w,
        l = Math.floor(k)
      ridge[x] += (peaks[l] * (1 - k + l) + peaks[(l + 1) % count] * (k - l) - 0.48) * tall
    }
  }
  const base = 200 + i * 36
  let shape = 'M0 ' + h
  for (let x = 0; x < w; x++) shape += 'L' + x + ' ' + n(base + ridge[x])
  shape += 'L' + w + ' ' + n(base + ridge[0]) + 'V' + h + 'Z'
  if (i >= 3)
    for (let x = 0; x < w; x += 1 + rnd() * 3) {
      const y = base + ridge[Math.floor(x)] + 2,
        size = (i === 4 ? 24 : 7) * (0.23 + rnd())
      shape += 'M' + n(x) + ' ' + n(y - size)
      for (const side of [1, -1])
        for (let j = 1; j <= 10; j++) {
          const k = side > 0 ? j : 11 - j
          shape += 'L' + n(x + side * k * 0.02 * size * rnd()) + ' ' + n(y - size + k * 0.11 * size)
        }
      shape += 'Z'
    }
  picture += `<path fill="${['#354777', '#253765', '#16274e', '#0b1836', '#050b1e'][i]}" d="${shape}"/>`
  // The lights of the towns.
  if (i === 2)
    for (let j = 0; j < 60; j++) {
      const start = rnd() * w
      for (let k = 0; k < 35; k++) {
        const x = Math.floor(start + 60 * rnd()),
          y = base + ridge[x % w] + rnd() * 20
        picture += `<rect fill="#ffc58c" fill-opacity="${n(rnd() * 0.7)}" x="${x % w}" y="${n(y)}" width="${n(1 + rnd())}" height="1"/>`
      }
    }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${picture}</svg>`
const { size } = await sharp(Buffer.from(svg), { unlimited: true })
  .webp({ quality: 90, alphaQuality: 95, smartSubsample: true, effort: 6 })
  .toFile('apps/web/public/maps/terrain.webp')
console.log('Mountains:', size)
