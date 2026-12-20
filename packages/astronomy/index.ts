import * as A from 'astronomy-engine'
import raw from './data.json'
import hyg from './hyg.json'
import { angles, xyz, rotate, wrap, rad, dot, type Vec } from './geometry'
import { physical } from './planets'
export { A, physical }
export type Site = { name: string; lat: number; lon: number; height: number }
export const seoul: Site = { name: '서울특별시', lat: 37.5665, lon: 126.978, height: 0 }
export const observer = (s: Site) => new A.Observer(s.lat, s.lon, s.height)
export type Kind =
  | '행성'
  | '항성'
  | '별자리'
  | '은하'
  | '성운'
  | '성단'
  | '위성'
  | '태양'
  | '달'
  | '유성우'
  | '블랙홀'
  | '혜성'
  | '성군'
export type Target = {
  id: string
  name: string
  en: string
  kind: Kind
  mag?: number
  vec: Vec
  ra: number
  dec: number
  bv?: number
  group?: string
  km?: number
  phase?: number
  lines?: Vec[][]
  code?: string
  ly?: number
  spect?: string
  absMag?: number
}
export function target(
  id: string,
  name: string,
  en: string,
  kind: Kind,
  ra: number,
  dec: number,
  extra: Partial<Target> = {},
): Target {
  return { id, name, en, kind, ra: wrap(ra), dec, vec: xyz(ra, dec), ...extra }
}
export const stars = (
  raw.stars as [number, number, number, number, number, string, string, string, string][]
).map(([hip, ra, dec, mag, bv, name, en, group, code]) => {
  const h = (hyg as Record<string, (string | number)[]>)[hip]
  return target('HIP ' + hip, name || 'HIP ' + hip, en, '항성', ra, dec, {
    mag,
    bv,
    group,
    code,
    ly: h ? Number(h[0]) * 3.26156 : undefined,
    absMag: h ? Number(h[1]) : undefined,
    spect: h ? String(h[2]) : undefined,
  })
})
export const regions = (raw.groups as [string, number, number, string, string, [number, number][][]][]).map(
  ([id, ra, dec, name, en, lines]) =>
    target(id, name, en, '별자리', ra, dec, { lines: lines.map((seg) => seg.map(([x, y]) => xyz(x, y))) }),
)
export const groups = [...new Map(regions.map((g) => [g.id, g])).values()]
const ko: Record<string, string> = {
  M1: '게 성운',
  M8: '석호 성운',
  M13: '헤르쿨레스 구상성단',
  M16: '독수리 성운',
  M17: '오메가 성운',
  M20: '삼렬 성운',
  M27: '아령 성운',
  M31: '안드로메다 은하',
  M33: '삼각형자리 은하',
  M42: '오리온 대성운',
  M44: '벌집 성단',
  M45: '플레이아데스 성단',
  M51: '소용돌이 은하',
  M57: '고리 성운',
  M64: '검은눈 은하',
  M81: '보데 은하',
  M82: '시가 은하',
  M101: '바람개비 은하',
  M104: '솜브레로 은하',
}
export const deep = (raw.deep as [string, number, number, string, number, string, string][]).map(
  ([id, ra, dec, k, mag, en, code]) =>
    target(
      id,
      ko[id] || id,
      en,
      ['s', 'e', 'i'].includes(k) ? '은하' : k === 'pos' ? '성군' : k.endsWith('c') ? '성단' : '성운',
      ra,
      dec,
      { mag, code },
    ),
)
export const earth = target('Earth', '지구', 'Earth', '행성', 0, 0)
export const blackHole = target('Sgr A*', '궁수자리 A*', 'Sagittarius A*', '블랙홀', 266.417, -29.008)
export const solar = (date: Date, s: Site) =>
  Object.keys(physical)
    .filter((id) => id !== 'Earth')
    .map((id) => {
      const body = id as A.Body
      const eq = A.Equator(body, date, observer(s), false, true),
        info = A.Illumination(body, date)
      return target(
        id,
        physical[id][0],
        id,
        id === 'Moon' ? '달' : id === 'Sun' ? '태양' : '행성',
        eq.ra * 15,
        eq.dec,
        { km: eq.dist * A.KM_PER_AU, mag: info.mag, phase: info.phase_fraction },
      )
    })
export function frame(date: Date, site: Site) {
  const rotation = A.Rotation_EQJ_HOR(date, observer(site)).rot
  const bodies = solar(date, site)
  const vec = (t: Target) => rotate(rotation, t.vec)
  const position = (t: Target) => angles(vec(t))
  return { rotation, bodies, position, vec, date, site }
}
export type Frame = ReturnType<typeof frame>
export function initialView(f: Frame) {
  const gal = A.Rotation_EQJ_GAL().rot
  const score = (s: Target) =>
    Math.abs(f.position(s).alt - 32) + Math.abs(rotate(gal, s.vec)[2]) * 17 + (s.mag ?? 0) * 4
  const best = stars.slice(0, 40).sort((a, b) => score(a) - score(b))[0]
  return { az: f.position(best).az, alt: 22, roll: 0, fov: 63 }
}
export const clock = (d?: Date) =>
  d ? d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '—'
export const monthDay = (d: Date) => d.getMonth() + 1 + '월 ' + d.getDate() + '일'
export const direction = (az: number) =>
  ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(wrap(az) / 45) % 8]
export const degree = (n: number) => n.toFixed(1) + '°'
export const distance = (t: Target) =>
  t.ly
    ? t.ly.toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + ' 광년'
    : t.km
      ? t.km > 1e7
        ? (t.km / 1e8).toFixed(3) + '억 km'
        : Math.round(t.km).toLocaleString('ko-KR') + ' km'
      : ''
export const groupName = (t: Target) => {
  if (t.id === 'Earth') return ''
  const id = t.group || A.Constellation(t.ra / 15, t.dec).symbol
  return groups.find((g) => g.id === id)?.name
}
export function transit(t: Target, f: Frame) {
  const o = observer(f.site)
  let body = t.id as A.Body
  if (!physical[t.id]) {
    body = A.Body.Star1
    A.DefineStar(body, t.ra / 15, t.dec, Math.max(1, t.ly || 100000))
  }
  return [1, -1].map((sign) => A.SearchRiseSet(body, o, sign, f.date, 2)?.date)
}
export function forecast(f: Frame) {
  const o = observer(f.site),
    date = f.date
  const sunset = A.SearchRiseSet(A.Body.Sun, o, -1, date, 2)?.date
  const dark = A.SearchAltitude(A.Body.Sun, o, -1, date, 2, -18)?.date
  const light = A.SearchAltitude(A.Body.Sun, o, 1, date, 2, -18)?.date
  const sunrise = A.SearchRiseSet(A.Body.Sun, o, 1, date, 2)?.date
  const start = f.position(f.bodies[0]).alt < -18 ? date : dark || sunset || date
  const results: Record<string, { t: Target; date: Date; alt: number }> = {}
  let best = 0,
    ideal: Date | undefined
  for (let i = 0; i < 26; i++) {
    const d = new Date(+start + 1800000 * i),
      sky = frame(d, f.site)
    if (sky.position(sky.bodies[0]).alt > -17.99) continue
    let count = 0
    for (const t of [...sky.bodies.slice(1), ...stars.slice(0, 22), ...groups]) {
      const alt = sky.position(t).alt
      if (alt > 15) {
        if (!results[t.id] || results[t.id].alt < alt) results[t.id] = { t, date: d, alt }
        if ((t.mag ?? 9) < 2) count++
      }
    }
    if (count > best) {
      best = count
      ideal = d
    }
  }
  return {
    sunset,
    dark,
    light,
    sunrise,
    ideal,
    list: Object.values(results).sort((a, b) => (a.t.mag ?? 7) - (b.t.mag ?? 7)),
  }
}
export function eclipseDates(d: Date, s: Site) {
  const local = A.SearchLocalSolarEclipse(d, observer(s))
  return [
    { name: '다음 보름달', date: A.SearchMoonPhase(180, d, 31)!.date },
    { name: '다음 월식 · 전 지구 기준', date: A.SearchLunarEclipse(d).peak.date },
    { name: '다음 일식 · 현재 위치', date: local.peak.time.date },
  ]
}
export function separation(a: Vec, b: Vec) {
  return Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / rad
}
