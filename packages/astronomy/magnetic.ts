import wmm from './wmm.json'
import { rad } from './geometry'
// World Magnetic Model main field (NOAA NCEI and BGS), following the WMM2025 technical report.
const degree = 12,
  wgs84 = 6378.137,
  flattening = 1 / 298.257223563,
  e2 = flattening * (2 - flattening),
  reference = 6371.2
// Returns geodetic north, east and down components in nT. Declination is east of true north.
export function magneticField(lat: number, lon: number, km: number, year: number) {
  const sinLat = Math.sin(lat * rad),
    cosLat = Math.cos(lat * rad)
  const rc = wgs84 / Math.sqrt(1 - e2 * sinLat * sinLat),
    p = (rc + km) * cosLat,
    z = (rc * (1 - e2) + km) * sinLat,
    r = Math.hypot(p, z),
    geocentric = Math.asin(z / r)
  // Cosine and sine of the geocentric colatitude. The floor keeps the east component finite at a pole.
  const ct = Math.sin(geocentric),
    st = Math.max(Math.cos(geocentric), 1e-12)
  // Schmidt semi-normalised associated Legendre functions and their colatitude derivatives.
  const P = Array.from({ length: degree + 1 }, () => new Float64Array(degree + 1)),
    dP = Array.from({ length: degree + 1 }, () => new Float64Array(degree + 1))
  P[0][0] = 1
  for (let n = 1; n <= degree; n++) {
    const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n))
    P[n][n] = k * st * P[n - 1][n - 1]
    dP[n][n] = k * (ct * P[n - 1][n - 1] + st * dP[n - 1][n - 1])
    for (let m = 0; m < n; m++) {
      const a = (2 * n - 1) / Math.sqrt(n * n - m * m),
        b = n > 1 ? Math.sqrt(((n - 1) ** 2 - m * m) / (n * n - m * m)) : 0
      P[n][m] = a * ct * P[n - 1][m] - (n > 1 ? b * P[n - 2][m] : 0)
      dP[n][m] = a * (ct * dP[n - 1][m] - st * P[n - 1][m]) - (n > 1 ? b * dP[n - 2][m] : 0)
    }
  }
  const dt = year - wmm.epoch
  let north = 0,
    east = 0,
    down = 0
  for (const [n, m, g0, h0, gDot, hDot] of wmm.terms) {
    const g = g0 + dt * gDot,
      h = h0 + dt * hDot,
      scale = (reference / r) ** (n + 2),
      cos = Math.cos(m * lon * rad),
      sin = Math.sin(m * lon * rad),
      sum = g * cos + h * sin
    north += scale * sum * dP[n][m]
    east += scale * m * (g * sin - h * cos) * P[n][m]
    down -= scale * (n + 1) * sum * P[n][m]
  }
  east /= st
  // Rotate from the geocentric sphere to the geodetic horizon.
  const tilt = geocentric - lat * rad
  const x = north * Math.cos(tilt) - down * Math.sin(tilt),
    zDown = north * Math.sin(tilt) + down * Math.cos(tilt)
  return { north: x, east, down: zDown, declination: Math.atan2(east, x) / rad }
}
export function decimalYear(date: Date) {
  const year = date.getUTCFullYear(),
    start = Date.UTC(year, 0, 1)
  return year + (+date - start) / (Date.UTC(year + 1, 0, 1) - start)
}
// Compass sensors report magnetic bearings. Add this to turn them into true bearings.
export const declination = (site: { lat: number; lon: number; height: number }, date: Date) =>
  magneticField(site.lat, site.lon, (site.height || 0) / 1000, decimalYear(date)).declination
