export type Vec = [number, number, number]
export type View = { az: number; alt: number; roll: number; fov: number }
export const rad = Math.PI / 180
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const wrap = (a: number) => ((a % 360) + 360) % 360
export const delta = (a: number) => wrap(a + 180) - 180
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = ([a, b, c]: Vec, [x, y, z]: Vec): Vec => [b * z - c * y, c * x - a * z, a * y - b * x]
export const unit = (a: Vec): Vec => {
  const d = Math.hypot(...a) || 1
  return [a[0] / d, a[1] / d, a[2] / d]
}
export function xyz(lon: number, lat: number): Vec {
  const c = Math.cos(lat * rad)
  return [c * Math.cos(lon * rad), c * Math.sin(lon * rad), Math.sin(lat * rad)]
}
export function angles(v: Vec) {
  return { az: wrap(-Math.atan2(v[1], v[0]) / rad), alt: Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad }
}
export function rotate(r: number[][], [x, y, z]: Vec): Vec {
  return [
    x * r[0][0] + y * r[1][0] + z * r[2][0],
    x * r[0][1] + y * r[1][1] + z * r[2][1],
    x * r[0][2] + y * r[1][2] + z * r[2][2],
  ]
}
// Local horizontal frame uses north, west, zenith. fov is vertical after cropping.
export function camera(v: View, w: number, h: number) {
  const front = xyz(-v.az, v.alt),
    right = xyz(-v.az - 90, 0),
    up = cross(right, front)
  const c = Math.cos(v.roll * rad),
    s = Math.sin(v.roll * rad)
  const x = right.map((n, i) => n * c + up[i] * s) as Vec,
    y = cross(x, front)
  const f = (h * 0.5) / Math.tan((v.fov * rad) / 2)
  function project(p: Vec) {
    const d = dot(p, front)
    if (d < 0.01) return null
    return [w / 2 + (f * dot(p, x)) / d, h / 2 - (f * dot(p, y)) / d] as const
  }
  return { front, x, y, project, f }
}
// Convert a calibrated long-axis lens field to the vertical CSS object-fit: cover frustum.
export function verticalField(lens: number, videoWidth: number, videoHeight: number, aspect: number) {
  if (Math.min(videoWidth, videoHeight, aspect) <= 0) return lens
  const fraction = Math.min(videoHeight, videoWidth / aspect) / Math.max(videoWidth, videoHeight)
  return (2 * Math.atan(fraction * Math.tan((lens * rad) / 2))) / rad
}
// W3C intrinsic Z-X'-Y'' rotations. Camera points down the device -Z axis.
export function attitude(alpha: number, beta: number, gamma: number, screenAngle: number) {
  const a = alpha * rad,
    b = beta * rad,
    g = gamma * rad,
    t = screenAngle * rad
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cg = Math.cos(g),
    sg = Math.sin(g)
  const front: Vec = [ca * sb * cg - sa * sg, ca * sg + sa * sb * cg, -cb * cg]
  const { az, alt } = angles(front)
  const right = xyz(-az - 90, 0),
    up = cross(right, front)
  const x: Vec = [sa * cg + ca * sb * sg, sa * sb * sg - ca * cg, -cb * sg]
  const y: Vec = [ca * cb, sa * cb, sb]
  const sx = x.map((n, i) => n * Math.cos(t) - y[i] * Math.sin(t)) as Vec
  return { az, alt, roll: Math.atan2(dot(sx, up), dot(sx, right)) / rad }
}
