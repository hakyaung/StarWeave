import { cross, dot, unit, rad, wrap, type Vec } from '../astronomy/geometry'
export type Point = { x: number; y: number; flux: number }
export type Reference = { id: string; vec: Vec }
// Pairs are matched against the brightest catalog stars. The catalog is sorted by magnitude.
// The photo worker receives this short list instead of bundling the whole catalog.
export const references = (catalog: Reference[]) => catalog.slice(0, 1250).map(({ id, vec }) => ({ id, vec }))
export function extract(pixels: Uint8ClampedArray, w: number, h: number) {
  const lum = new Float32Array(w * h),
    samples: Point[] = []
  for (let i = 0; i < lum.length; i++)
    lum[i] = 0.3 * pixels[4 * i] + 0.56 * pixels[4 * i + 1] + 0.14 * pixels[4 * i + 2]
  // Smooth the sensor noise, then compare peaks against a local sky annulus.
  const blurred = lum.slice()
  for (let j = w + 1; j < lum.length - w - 1; j++)
    blurred[j] = (lum[j] * 4 + lum[j - 1] + lum[j + 1] + lum[j - w] + lum[j + w]) / 8
  for (let y = 7; y < h - 7; y++)
    for (let x = 7; x < w - 7; x++) {
      const i = y * w + x,
        v = blurred[i]
      if (v < 14 || v <= blurred[i - 1] || v < blurred[i + 1] || v <= blurred[i - w] || v < blurred[i + w])
        continue
      const ann = [-6, 6, 6 * w, -6 * w, 4 * w + 4, 4 * w - 4, -4 * w + 4, -4 * w - 4]
        .map((d) => blurred[i + d])
        .sort((a, b) => a - b)
      const bg = (ann[3] + ann[4]) * 0.5
      if (v - bg < Math.max(11, (ann[6] - ann[1]) * 2) || ann[6] > v * 0.8 + bg * 0.2) continue
      let sx = 0,
        sy = 0,
        flux = 0
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const t = Math.max(0, blurred[i + dy * w + dx] - bg - (v - bg) * 0.14)
          sx += dx * t
          sy += dy * t
          flux += t
        }
      if (flux > (v - bg) * 1.55) samples.push({ x: x + sx / flux, y: y + sy / flux, flux })
    }
  const result: Point[] = []
  for (const pt of samples.sort((a, b) => b.flux - a.flux)) {
    if (!result.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 7)) result.push(pt)
    if (result.length === 100) break
  }
  return result
}
export type Solution = {
  basis: Vec[]
  fov: number
  ra: number
  dec: number
  hits: { id: string; index: number; err: number }[]
  rms: number
}
const angle = (a: Vec, b: Vec) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / rad
function basis(a: Vec, b: Vec) {
  const c = unit(cross(a, b))
  return [a, cross(c, a), c]
}
function transform(x: Vec, from: Vec[], to: Vec[]): Vec {
  const a = dot(x, from[0]),
    b = dot(x, from[1]),
    c = dot(x, from[2])
  return [0, 1, 2].map((i) => a * to[0][i] + b * to[1][i] + c * to[2][i]) as Vec
}
const triad: Vec[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
export function solve(
  points: Point[],
  w: number,
  h: number,
  catalog: Reference[],
  guess = 0,
): Solution | null {
  if (points.length < 7) return null
  const cat = references(catalog)
  const n = Math.min(18, points.length),
    pairs: number[][] = Array.from({ length: 1000 }, () => [])
  const hash = new Map<number, number[]>()
  const key = (a: number, b: number, c: number) => (a * 256 + b) * 256 + c
  const bin = (v: Vec) => v.map((q) => Math.floor(q * 70) + 90)
  for (let i = 0; i < cat.length; i++) {
    const [a, b, c] = bin(cat[i].vec)
    for (let u = a - 1; u <= a + 1; u++)
      for (let v = b - 1; v <= b + 1; v++)
        for (let z = c - 1; z <= c + 1; z++) {
          const k = key(u, v, z)
          if (!hash.has(k)) hash.set(k, [])
          hash.get(k)!.push(i)
        }
    if (i >= 520) continue
    for (let j = 0; j < i; j++) {
      const d = Math.round(angle(cat[i].vec, cat[j].vec) * 10)
      if (d >= 40 && d < 1000) pairs[d].push(i, j)
    }
  }
  function nearest(v: Vec, tol: number) {
    const [a, b, c] = bin(v),
      indices = hash.get(key(a, b, c))
    if (!indices) return
    let best = Math.cos(tol * rad),
      hit = -1
    for (const i of indices) {
      const s = dot(v, cat[i].vec)
      if (s > best) {
        best = s
        hit = i
      }
    }
    return hit === -1 ? undefined : { id: cat[hit].id, err: Math.acos(Math.min(1, best)) / rad }
  }
  const results: Solution[] = []
  const tried = new Set<number>()
  function attempt(fov: number, limit: number, tolerance: number) {
    if (fov < 10 || fov > 100 || tried.has(fov)) return
    tried.add(fov)
    const f = Math.max(w, h) / 2 / Math.tan((fov * rad) / 2)
    // Screen right, screen down and the camera ray form a right-handed frame.
    const rays = points.slice(0, 36).map((p) => unit([(p.x - w / 2) / f, (p.y - h / 2) / f, 1]))
    const test = (from: Vec[], i: number, j: number) => {
      const to = basis(cat[i].vec, cat[j].vec),
        ids = new Set<string>()
      const hits: Solution['hits'] = []
      for (let k = 0; k < rays.length; k++) {
        if (k === n && hits.length < 4) return
        const match = nearest(transform(rays[k], from, to), tolerance)
        if (match && !ids.has(match.id)) {
          ids.add(match.id)
          hits.push({ ...match, index: k })
        }
      }
      if (hits.length < 7) return
      const rms = Math.sqrt(hits.reduce((s, m) => s + m.err * m.err, 0) / hits.length)
      const axes = triad.map((v) => transform(v, from, to)),
        [x, y, z] = axes[2]
      results.push({ basis: axes, hits, rms, ra: wrap(Math.atan2(y, x) / rad), dec: Math.asin(z) / rad, fov })
    }
    for (let i = 0; i < Math.min(limit, n); i++)
      for (let j = i + 1; j < Math.min(limit, n); j++) {
        const d = Math.round(angle(rays[i], rays[j]) * 10)
        if (d < 45) continue
        const from = basis(rays[i], rays[j])
        for (let r = d - 2; r <= d + 2; r++) {
          const list = pairs[r]
          if (!list) continue
          for (let k = 0; k < list.length; k += 2) {
            test(from, list[k], list[k + 1])
            test(from, list[k + 1], list[k])
          }
        }
      }
  }
  const score = (r: Solution) => r.hits.length - r.rms * 12
  const sorted = () => results.sort((a, b) => score(b) - score(a))
  for (const fov of guess
    ? [guess, guess - 1, guess + 1, guess - 2, guess + 2]
    : [
        68, 72, 64, 76, 60, 80, 56, 52, 48, 44, 40, 36, 32, 28, 24, 20, 84, 88, 92, 96, 66, 70, 74, 62, 58,
        54, 50, 46, 42, 38, 34, 30, 26, 22,
      ]) {
    attempt(fov, guess ? 10 : 7, 0.49)
    if (results.some((r) => r.hits.length >= 13 && r.rms < 0.16)) break
  }
  if (!results.length) return null
  const center = sorted()[0].fov
  for (let i = -8; i <= 8; i++) attempt(center + i * 0.25, 8, 0.31)
  const best = sorted()[0]
  if (best.rms > 0.29 || best.hits.length < Math.max(7, Math.min(points.length, 36) * 0.22)) return null
  if (results.some((r) => score(r) > score(best) - 1 && angle(r.basis[2], best.basis[2]) > 3)) return null
  return best
}
export function projectMatch(s: Solution, v: Vec, w: number, h: number) {
  const d = dot(v, s.basis[2])
  if (d < 0.01) return null
  const scale = Math.max(w, h) / 2 / Math.tan((s.fov * rad) / 2) / d
  return [w / 2 + scale * dot(v, s.basis[0]), h / 2 + scale * dot(v, s.basis[1])]
}
