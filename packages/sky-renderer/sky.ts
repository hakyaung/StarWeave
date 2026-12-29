import { createBackdrop } from './backdrop'
import { colors, fades, look, picture } from './look'
import { A, regions, stars, deep, blackHole, direction, type Frame, type Target } from '../astronomy'
import { camera, clamp, dot, rad, rotate, wrap, xyz, type Vec, type View } from '../astronomy/geometry'
export const flags = {
  lines: true,
  names: true,
  stars: true,
  starNames: true,
  planets: true,
  moon: true,
  galaxy: true,
  nebula: false,
  clusters: false,
  galaxies: false,
  grid: false,
  ecliptic: false,
  horizon: true,
  meteor: false,
  sat: false,
  comet: false,
  art: false,
  symbols: false,
}
export type Options = typeof flags
type Pin = { x: number; y: number; t: Target; r: number }
const galRot = A.Rotation_EQJ_GAL().rot
// The stars that can get a name on the map.
const named = stars.filter((t) => t.en && t.mag! < 4.5)

const family = '"StarWeave Sans","Pretendard Variable",sans-serif'
const glow = new Map<string, HTMLCanvasElement>()
function sprite(color: string) {
  if (!glow.has(color)) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 120
    const c = canvas.getContext('2d')!
    const grad = c.createRadialGradient(60, 60, 0, 60, 60, 60)
    for (const [at, strength] of fades)
      grad.addColorStop(
        at,
        color +
          Math.round(strength * 255)
            .toString(16)
            .padStart(2, '0'),
      )
    c.fillStyle = grad
    c.fillRect(0, 0, 120, 120)
    glow.set(color, canvas)
  }
  return glow.get(color)!
}
const planetColor: Record<string, string> = {
  Jupiter: '#ffe0a0',
  Mars: '#ff9766',
  Saturn: '#ffe0a1',
  Sun: '#ffbc52',
  Venus: '#fff2c4',
  Neptune: '#95caff',
  Uranus: '#88efff',
}
export function createSky(canvas: HTMLCanvasElement, back: HTMLCanvasElement, onload: () => void) {
  const ctx = canvas.getContext('2d')!,
    moon = new Image(),
    backdrop = createBackdrop(back, onload)
  moon.onload = onload
  let mountains: ImageBitmap | undefined
  picture('/maps/terrain.webp')
    .then((image) => {
      mountains = image
      onload()
    })
    .catch(console.error)
  // A name is drawn once with its shadow and copied from then on. Blurring every shadow again for each
  // frame took longer than the rest of this canvas. All names start over when another font arrives.
  const names = new Map<string, { len: number; image?: HTMLCanvasElement }>()
  let waiting = true
  let pins: Pin[] = [],
    starPins = () => pins
  function draw(
    f: Frame,
    v: View,
    o: Options,
    selected: string,
    ar: boolean,
    low: boolean,
    extra: Target[],
    english = false,
  ) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(low ? 1 : 2, devicePixelRatio || 1)
    if (!w || !h) return
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    const c = ctx
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, w, h)
    pins = []
    const cam = camera(v, w, h)
    const toEq = (p: Vec) => f.rotation.map((col) => dot(p, col as Vec)) as Vec
    const basis = [cam.front, cam.x, cam.y].map(toEq)
    const screen = (p: Vec) => {
      const d = dot(basis[0], p)
      if (d < 0.025) return
      return [w / 2 + (cam.f * dot(basis[1], p)) / d, h / 2 - (cam.f * dot(basis[2], p)) / d]
    }
    const inside = ([x, y]: number[], pad = 0) => x > pad && x < w - pad && y > pad && y < h - pad
    const ground = o.horizon && !ar && v.alt >= 0
    const hy = h / 2 + Math.tan(v.alt * rad) * cam.f
    const size = clamp(h / 800, 0.65, 1.3)
    const accelerated = backdrop({
      w,
      h,
      dpr,
      focal: cam.f,
      equatorial: basis,
      galactic: basis.map((b) => rotate(galRot, b)),
      glow: ground ? [hy - h * 0.79, hy + 24 * size] : undefined,
      camera: ar,
      galaxy: o.galaxy,
      art: o.art,
      lines: o.lines,
      stars: o.stars,
      low,
      selected,
    })
    function path(seq: Vec[], color: string, width = 1, local = false) {
      c.beginPath()
      let prev = false
      for (const pt of seq) {
        const p = local ? cam.project(pt) : screen(pt)
        if (!p) {
          prev = false
          continue
        }
        if (prev) c.lineTo(...(p as [number, number]))
        else c.moveTo(...(p as [number, number]))
        prev = true
      }
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    if (o.grid || o.ecliptic) {
      c.setLineDash([3, 6])
      if (o.grid) {
        for (let i = 0; i < 360; i += 15)
          path(
            Array.from({ length: 91 }, (_, k) => xyz(i, k * 2 - 90)),
            '#a3c1ff3d',
          )
        for (let j = -75; j <= 75; j += 15)
          path(
            Array.from({ length: 181 }, (_, k) => xyz(k * 2, j)),
            '#a3c1ff3d',
          )
      }
      if (o.ecliptic) {
        const rot = A.Rotation_ECL_EQJ().rot
        path(
          Array.from({ length: 181 }, (_, k) => rotate(rot, xyz(k * 2, 0))),
          '#ffd075ae',
          1.5,
        )
      }
      c.setLineDash([])
    }
    // Without the graphics card there are no pictures and no Milky Way, but still lines and stars.
    if (o.lines && !accelerated)
      for (const t of regions)
        for (const seg of t.lines!)
          path(
            seg,
            t.id === selected ? '#7ef3ff' : ar ? '#90d3ffbd' : '#80afff88',
            t.id === selected ? 2 : 1.05,
          )
    const labels: { x: number; y: number; t: Target; priority: number; pad: number; col: string }[] = []
    function pin(t: Target, x: number, y: number, pad: number, col: string, priority: number, show = true) {
      pins.push({ x, y, t, r: pad + 7 })
      if (show || t.id === selected)
        labels.push({ x, y, t, pad, col, priority: t.id === selected ? -1 : priority })
    }
    const shown = (t: Target) => t.id === selected || (o.stars && (!low || t.mag! < 4.6))
    if (!accelerated)
      for (let j = stars.length - 1; j >= 0; j--) {
        const p = shown(stars[j]) && screen(stars[j].vec)
        if (!p || !inside(p)) continue
        const [x, y] = p,
          { radius, halo, rays, white, light, shade } = look(stars[j]),
          color = colors[shade]
        if (halo) c.drawImage(sprite(color), x - halo, y - halo, 2 * halo, 2 * halo)
        c.fillStyle = color + 'bb'
        if (rays)
          for (const [a, b] of [
            [radius * 3.4, 0.68],
            [0.68, radius * 4.2],
          ]) {
            c.beginPath()
            c.moveTo(x - a, y)
            c.lineTo(x, y - b)
            c.lineTo(x + a, y)
            c.lineTo(x, y + b)
            c.fill()
          }
        c.fillStyle = white ? '#fffeff' : color
        c.globalAlpha = light
        c.beginPath()
        c.arc(x, y, radius, 0, 7)
        c.fill()
        c.globalAlpha = 1
      }
    const faintest = v.fov < 34 ? 4.5 : w < 550 ? 2.9 : 2.1
    const chosen = selected.startsWith('HIP ') && stars.find((t) => t.id === selected)
    for (const t of chosen && !named.includes(chosen) ? [...named, chosen] : named) {
      if (t.id !== selected && !(o.starNames && t.mag! < faintest && shown(t))) continue
      const p = screen(t.vec)
      if (p && inside(p)) pin(t, p[0], p[1], look(t).radius + 4, '#e3ecff', 2 + t.mag! / 3)
    }
    // Thousands of stars can be touched. Their places are only needed when it happens.
    starPins = () =>
      stars.filter(shown).flatMap((t) => {
        const p = screen(t.vec)
        if (!p || !inside(p) || (ground && p[1] >= hy)) return []
        return [{ x: p[0], y: p[1], t, r: look(t).radius + 11 }]
      })
    for (const t of [...deep, blackHole, ...extra, ...f.bodies]) {
      const planet = !!t.km
      if (
        t.id !== selected &&
        !(planet
          ? t.id === 'Moon'
            ? o.moon
            : o.planets
          : extra.includes(t) ||
            (t.kind === '성단' || t.kind === '성군' ? o.clusters : t.kind === '성운' ? o.nebula : o.galaxies))
      )
        continue
      const p = screen(t.vec)
      if (!p || !inside(p)) continue
      const [x, y] = p,
        col = planet ? planetColor[t.id] || '#f2f5ff' : '#83f4ee'
      const r = t.id === 'Moon' || t.id === 'Sun' ? 16 : planet ? 5.6 : 5
      if (planet) {
        const d = r * 6
        c.drawImage(sprite(col), x - d, y - d, d * 2, d * 2)
        c.fillStyle = col
        c.beginPath()
        c.arc(x, y, r, 0, 7)
        c.fill()
        if (t.id === 'Moon' && !moon.src) moon.src = '/maps/Moon.webp'
        if (t.id === 'Moon' && moon.naturalWidth) {
          c.save()
          c.clip()
          c.drawImage(
            moon,
            moon.naturalWidth * 0.25,
            0,
            moon.naturalWidth * 0.5,
            moon.naturalHeight,
            x - r,
            y - r,
            r * 2,
            r * 2,
          )
          const sign = A.MoonPhase(f.date) < 180 ? 1 : -1
          for (let dy = -r; dy < r; dy++) {
            const len = Math.sqrt(r * r - dy * dy)
            c.fillStyle = '#071027d9'
            c.fillRect(x - len * sign, y + dy, len * 2 * (1 - t.phase!) * sign, 1)
          }
          c.restore()
        }
        if (t.id === 'Saturn') {
          c.beginPath()
          c.ellipse(x, y, r * 2.2, r * 0.7, -0.4, 0, 7)
          c.strokeStyle = col
          c.stroke()
        }
      } else {
        c.strokeStyle = col
        c.beginPath()
        c.ellipse(x, y, 7, t.kind === '은하' ? 3 : 7, -0.48, 0, 7)
        c.stroke()
      }
      pin(t, x, y, r + 6, col, planet ? 0 : 4)
    }
    if (o.names || o.symbols)
      for (const t of regions) {
        const p = screen(t.vec)
        if (!p || !inside(p)) continue
        if (o.symbols) {
          const symbols: Record<string, string> = {
            Ari: '♈︎',
            Tau: '♉︎',
            Gem: '♊︎',
            Cnc: '♋︎',
            Leo: '♌︎',
            Vir: '♍︎',
            Lib: '♎︎',
            Sco: '♏︎',
            Sgr: '♐︎',
            Cap: '♑︎',
            Aqr: '♒︎',
            Psc: '♓︎',
          }
          c.font = '52px serif'
          c.fillStyle = '#adcfff68'
          c.fillText(symbols[t.id] || '', p[0] - 22, p[1] - 15)
        }
        pin(t, p[0], p[1], 0, '#a7caff', 1.65, o.names)
      }
    const mobile = w < 760
    const used: number[][] = [
      [0, 92, mobile ? w : 185],
      [0, h * 0.48 - 41, 65],
      [0, h * 0.48, 65],
      [0, h * 0.48 + 41, 65],
      [w - 70, h * 0.48 - 41, w],
      [w - 70, h * 0.48, w],
      [w - 70, h * 0.48 + 41, w],
    ]
    c.textBaseline = 'middle'
    if (waiting || names.size > 400) names.clear()
    for (const { x, y, t, col, pad } of labels.sort((a, b) => a.priority - b.priority)) {
      const group = t.kind === '별자리',
        sel = t.id === selected
      const text = english ? t.en || t.id : t.name
      const fs = group ? (w > 650 ? 17 : 14) : w > 650 ? 14 : 12
      const style = (c: CanvasRenderingContext2D) => {
        c.font = (group ? '600 ' : '500 ') + fs + 'px ' + family
        c.letterSpacing = group ? '1.6px' : '0px'
        c.textBaseline = 'middle'
      }
      const color = sel ? '#7ff6ff' : col,
        key = [text, group, fs, color, dpr].join()
      let name = names.get(key)
      if (!name) {
        style(c)
        names.set(key, (name = { len: c.measureText(text).width }))
      }
      const len = name.len
      const gap = sel ? 24 : pad
      const offsets = group
        ? [
            [-len / 2, 0],
            [-len / 2, 19],
            [-len / 2, -19],
          ]
        : [
            [gap + 4, -gap],
            [-len - gap, -gap],
            [-len / 2, gap + 10],
          ]
      if (sel) {
        c.strokeStyle = '#79f4ff'
        c.lineWidth = 2
        for (let i = 0; i < 4; i++) {
          c.beginPath()
          c.arc(x, y, 19, i * 1.571 + 0.31, i * 1.571 + 1.26)
          c.stroke()
        }
      }
      for (const [dx, dy] of offsets) {
        const a = x + dx,
          b = y + dy
        if (
          a < 7 ||
          a + len > w - 7 ||
          b < (mobile ? 112 : 81) ||
          b > Math.min(h - (mobile ? 152 : 120), ground ? hy - 66 * size : h) ||
          used.some(([l, m, r]) => a < r + 12 && a + len > l - 12 && Math.abs(m - b) < 24)
        )
          continue
        const edge = Math.ceil(10 * dpr)
        if (!name.image) {
          name.image = document.createElement('canvas')
          name.image.width = Math.ceil(len * dpr) + edge * 2
          name.image.height = Math.ceil(fs * dpr) + edge * 2
          const c = name.image.getContext('2d')!
          c.translate(edge, name.image.height / 2)
          c.scale(dpr, dpr)
          style(c)
          c.shadowColor = '#050b1a'
          c.shadowBlur = 6
          c.lineWidth = 2.3
          c.strokeStyle = '#0a153763'
          c.strokeText(text, 0, 0)
          c.fillStyle = color
          c.fillText(text, 0, 0)
        }
        // On whole pixels the letters stay sharp.
        c.drawImage(
          name.image,
          Math.round(a * dpr - edge) / dpr,
          Math.round(b * dpr - name.image.height / 2) / dpr,
          name.image.width / dpr,
          name.image.height / dpr,
        )
        pins.push({ t, x: a + len / 2, y: b, r: Math.max(13, len / 2) })
        used.push([a, b, a + len])
        break
      }
    }
    if (ground && hy < h + 200) {
      let bottom = hy
      if (mountains) {
        const scale = size * 0.79
        const width = mountains.width * scale
        const off = w * 0.5 - (wrap(v.az) / 360) * width
        const top = hy - 217 * scale
        bottom = top + mountains.height * scale - 1
        for (let i = Math.floor(-off / width); off + i * width < w; i++)
          c.drawImage(
            mountains,
            Math.floor(off + i * width),
            top,
            Math.ceil(width) + 1,
            mountains.height * scale,
          )
      }
      c.fillStyle = '#050b1e'
      c.fillRect(0, bottom, w, h)
    }
    if (ground) pins = pins.filter((p) => p.y < hy)
    if (o.horizon && (ar || v.alt < 0))
      path(
        Array.from({ length: 181 }, (_, i) => xyz(i * 2, 0)),
        '#9fddff99',
        1,
        true,
      )
    if (o.horizon)
      for (let i = 0; i < 360; i += 45) {
        const p = cam.project(xyz(-i, 0))
        if (!p || !inside([...p], 14)) continue
        c.font = 'bold 13px ' + family
        c.fillStyle = '#d5e0ff'
        c.fillText(
          english ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 45] : direction(i),
          p[0] - 6,
          p[1] + 12,
        )
      }
    c.letterSpacing = '0px'
    waiting = document.fonts.status === 'loading'
  }
  return {
    draw,
    hit(x: number, y: number) {
      let score = Infinity,
        result: Target | undefined
      for (const p of [...starPins(), ...pins]) {
        const d = Math.hypot(x - p.x, y - p.y)
        if (d <= Math.max(15, p.r) && d < score) {
          score = d
          result = p.t
        }
      }
      return result
    },
  }
}
