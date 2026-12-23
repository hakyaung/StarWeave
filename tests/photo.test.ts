import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stars } from '../packages/astronomy'
import { camera, delta } from '../packages/astronomy/geometry'
import { solve, extract } from '../packages/plate-solving/solve'
test('unidentified images do not receive names', () => {
  assert.equal(solve([], 1200, 900, stars), null)
  assert.deepEqual(extract(new Uint8ClampedArray(640 * 480 * 4), 640, 480), [])
})
test('solve a rotated synthetic star field without location', () => {
  const w = 1000,
    h = 750,
    c = camera({ az: -84, alt: 0, roll: 32, fov: 46.826 }, w, h)
  const points = stars
    .map((t) => c.project(t.vec))
    .filter((p) => p && p[0] > 10 && p[1] > 10 && p[0] < w - 10 && p[1] < h - 10)
    .slice(0, 30)
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]!
    for (let j = -4; j <= 4; j++)
      for (let k = -4; k <= 4; k++) {
        const v = (250 - i * 5) * Math.exp(-(j * j + k * k) / 4),
          index = 4 * ((Math.round(y) + j) * w + Math.round(x) + k)
        pixels.fill(v, index, index + 3)
      }
  }
  const p = extract(pixels, w, h)
  const s = solve(p, w, h, stars, 60)
  assert.ok(s)
  console.log(s.hits.length, s.rms, s.ra, s.dec)
  assert.ok(Math.abs(delta(s.ra - 84)) < 0.3 && Math.abs(s.dec) < 0.3)
})
