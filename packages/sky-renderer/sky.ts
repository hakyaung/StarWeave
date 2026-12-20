import { artwork } from './art'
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

const paint = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
function terrain() {
  const w = 5760,
    h = 470,
    c = paint(w, h)
  let seed = 35482
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 5; i++) {
    const path = new Float32Array(w)
    for (let n = 6; n < 4000; n *= 2) {
      const peaks = Array.from({ length: n }, rnd)
      for (let j = 0; j < w; j++) {
        const k = (j * n) / w,
          l = Math.floor(k)
        path[j] +=
          (peaks[l] * (1 - k + l) + peaks[(l + 1) % n] * (k - l) - 0.48) * 132 * Math.pow(6 / n, 0.82)
      }
    }
    const base = 200 + i * 36
    c.fillStyle = ['#354777', '#253765', '#16274e', '#0b1836', '#050b1e'][i]
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x < w; x++) c.lineTo(x, base + path[x])
    c.lineTo(w, h)
    c.fill()
    if (i >= 3)
      for (let x = 0; x < w; x += 1 + rnd() * 3) {
        const y = base + path[Math.floor(x)] + 2,
          size = (i === 4 ? 24 : 7) * (0.23 + rnd())
        c.beginPath()
        c.moveTo(x, y - size)
        for (let k = 1; k <= 10; k++) c.lineTo(x + k * 0.02 * size * rnd(), y - size + k * 0.11 * size)
        for (let k = 10; k >= 1; k--) c.lineTo(x - k * 0.02 * size * rnd(), y - size + k * 0.11 * size)
        c.fill()
      }
    if (i === 2)
      for (let j = 0; j < 60; j++) {
        const start = rnd() * w
        for (let k = 0; k < 35; k++) {
          const x = Math.floor(start + 60 * rnd()),
            y = base + path[x] + rnd() * 20
          c.fillStyle = 'rgba(255,197,140,' + rnd() * 0.7 + ')'
          c.fillRect(x, y, 1 + rnd(), 1)
        }
      }
  }
  return c.canvas
}
const skyNoise = (x: number, y: number) => {
  const n = Math.sin(x * 113.3 + y * 27.1) * 41987.12
  return n - Math.floor(n)
}
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j
  return (
    (1 - b) * ((1 - a) * skyNoise(i, j) + a * skyNoise(i + 1, j)) +
    b * ((1 - a) * skyNoise(i, j + 1) + a * skyNoise(i + 1, j + 1))
  )
}
const colors = ['#96bcff', '#c3deff', '#e7efff', '#fff4dd', '#ffdaae', '#ffa673']
export const tint = (bv = 0) =>
  colors[bv < -0.12 ? 0 : bv < 0.1 ? 1 : bv < 0.42 ? 2 : bv < 0.82 ? 3 : bv < 1.3 ? 4 : 5]
const glow = new Map<string, HTMLCanvasElement>()
function light(color: string) {
  if (!glow.has(color)) {
    const c = paint(120, 120)
    const grad = c.createRadialGradient(60, 60, 0, 60, 60, 60)
    for (const [x, a] of [
      [0, 'ff'],
      [0.08, 'de'],
      [0.16, '80'],
      [0.32, '35'],
      [0.56, '12'],
      [1, '00'],
    ] as const)
      grad.addColorStop(x, color + a)
    c.fillStyle = grad
    c.fillRect(0, 0, 120, 120)
    glow.set(color, c.canvas)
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
export function createSky(canvas: HTMLCanvasElement, onload: () => void) {
  const ctx = canvas.getContext('2d')!,
    mountains = terrain(),
    map = new Image(),
    moon = new Image()
  let pixels: Uint8ClampedArray | undefined
  map.onload = () => {
    const c = paint(2048, 1024)
    c.drawImage(map, 0, 0, 2048, 1024)
    pixels = c.getImageData(0, 0, 2048, 1024).data
    onload()
  }
  map.src = '/maps/sky.webp'
  moon.onload = onload
  moon.src = '/maps/Moon.webp'
  const haze = paint(1, 1),
    figures = artwork(onload)
  let pins: Pin[] = []
  let cachedAt = '',
    skyLayer = paint(1, 1)
  // Fixed faint grain for the unresolvable stellar background, independent of identification.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dust = Array.from({ length: 39000 }, () => xyz(random() * 360, Math.asin(random() * 2 - 1) / rad))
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
    const key = [
      w,
      h,
      dpr,
      low,
      v.az,
      v.alt,
      v.fov,
      o.galaxy,
      o.stars,
      o.horizon,
      !!pixels,
      Math.floor(+f.date / 15000),
      f.site.lon,
      f.site.lat,
    ].join(',')
    if (!ar && key === cachedAt) c.drawImage(skyLayer.canvas, 0, 0, w, h)
    else if (!ar) {
      const grad = c.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#040819')
      grad.addColorStop(0.5, '#091331')
      grad.addColorStop(1, '#101d44')
      c.fillStyle = grad
      c.fillRect(0, 0, w, h)
      if (o.galaxy && pixels) {
        const a = basis.map((b) => rotate(galRot, b))
        const step = low ? 5 : 2
        const nx = Math.ceil(w / step),
          ny = Math.ceil(h / step)
        if (haze.canvas.width !== nx || haze.canvas.height !== ny) {
          haze.canvas.width = nx
          haze.canvas.height = ny
        }
        const im = haze.createImageData(nx, ny),
          buf = im.data
        for (let j = 0, k = 0; j < ny; j++)
          for (let i = 0; i < nx; i++, k += 4) {
            const dx = (i * step - w * 0.5) / cam.f,
              dy = (h * 0.5 - j * step) / cam.f
            const x = a[0][0] + dx * a[1][0] + dy * a[2][0],
              y = a[0][1] + dx * a[1][1] + dy * a[2][1],
              z = a[0][2] + dx * a[1][2] + dy * a[2][2]
            const u = 1024 - Math.atan2(y, x) * 325.95,
              b = Math.atan2(z, Math.sqrt(x * x + y * y)) * 325.95
            if (Math.abs(b) > 290) continue
            const l = 4 * (Math.floor(512 + b) * 2048 + Math.floor(u))
            const m =
              noise(u * 0.052, b * 0.053) * 0.54 +
              noise(u * 0.19, b * 0.19) * 0.29 +
              noise(u * 0.6, b * 0.6) * 0.17
            const band = Math.exp(-Math.abs(b) * 0.013)
            const q = band * (0.25 + m * m) * 32 + Math.min(75, pixels[l + 2] * 1.7) * (0.55 + m)
            buf[k] = q * (0.81 + 0.45 * m)
            buf[k + 1] = q * 0.95
            buf[k + 2] = q * 1.64
            buf[k + 3] = 255
          }
        haze.putImageData(im, 0, 0)
        c.globalCompositeOperation = 'lighter'
        c.drawImage(haze.canvas, 0, 0, w, h)
        c.globalCompositeOperation = 'source-over'
      }
      if (ground && hy < h * 1.75) {
        const g = c.createLinearGradient(0, hy - h * 0.79, 0, hy + 24 * size)
        for (const [p, col] of [
          [0, '#193ab400'],
          [0.44, '#244ce023'],
          [0.73, '#4c71ec52'],
          [0.9, '#938aff7a'],
          [1, '#ffbcacba'],
        ] as const)
          g.addColorStop(p, col)
        c.fillStyle = g
        c.fillRect(0, 0, w, h)
      }
      if (o.stars) {
        c.fillStyle = '#d9e7ff'
        for (let j = 0; j < dust.length; j++) {
          const p = screen(dust[j])
          if (!p || !inside(p)) continue
          c.globalAlpha = 0.11 + 0.43 * (((j * 7) % 101) / 100) ** 3
          const r = 0.48 + (j % 8) * 0.13
          c.fillRect(p[0], p[1], r, r)
        }
        c.globalAlpha = 1
      }
      if (skyLayer.canvas.width !== canvas.width || skyLayer.canvas.height !== canvas.height) {
        skyLayer.canvas.width = canvas.width
        skyLayer.canvas.height = canvas.height
      }
      skyLayer.drawImage(canvas, 0, 0)
      cachedAt = key
    }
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
    if (o.art) figures(c, basis[0], screen, w, h, selected)
    if (o.lines)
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
    if (o.stars || selected.startsWith('HIP '))
      for (let j = stars.length - 1; j >= 0; j--) {
        const t = stars[j],
          m = t.mag!
        if (!o.stars && t.id !== selected) continue
        if (m > (low ? 4.6 : 6) && selected !== t.id) continue
        const p = screen(t.vec)
        if (!p || !inside(p)) continue
        const [x, y] = p,
          r = clamp((6.9 - m) * 0.54, 0.7, 4.3),
          color = tint(t.bv)
        if (m < 4.6) {
          const z = r * (m < 1.6 ? 10 : 6)
          c.drawImage(light(color), x - z, y - z, 2 * z, 2 * z)
          if (m < 1.9) {
            c.fillStyle = color + 'bb'
            for (const [a, b] of [
              [r * 3.4, 0.68],
              [0.68, r * 4.2],
            ]) {
              c.beginPath()
              c.moveTo(x - a, y)
              c.lineTo(x, y - b)
              c.lineTo(x + a, y)
              c.lineTo(x, y + b)
              c.fill()
            }
          }
        }
        c.fillStyle = m < 3 ? '#fffeff' : color
        c.globalAlpha = clamp(1.6 - m * 0.18, 0.36, 1)
        c.beginPath()
        c.arc(x, y, r, 0, 7)
        c.fill()
        c.globalAlpha = 1
        pin(
          t,
          x,
          y,
          r + 4,
          '#e3ecff',
          2 + m / 3,
          o.starNames && !!t.en && m < (v.fov < 34 ? 4.5 : w < 550 ? 2.9 : 2.1),
        )
      }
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
        c.drawImage(light(col), x - d, y - d, d * 2, d * 2)
        c.fillStyle = col
        c.beginPath()
        c.arc(x, y, r, 0, 7)
        c.fill()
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
    for (const { x, y, t, col, pad } of labels.sort((a, b) => a.priority - b.priority)) {
      const group = t.kind === '별자리',
        sel = t.id === selected
      const text = english ? t.en || t.id : t.name
      const fs = group ? (w > 650 ? 17 : 14) : w > 650 ? 14 : 12
      c.font = (group ? '600 ' : '500 ') + fs + 'px "Pretendard Variable",sans-serif'
      c.letterSpacing = group ? '1.6px' : '0px'
      const len = c.measureText(text).width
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
        c.shadowColor = '#050b1a'
        c.shadowBlur = 6
        c.lineWidth = 2.3
        c.strokeStyle = '#0a153763'
        c.strokeText(text, a, b)
        c.fillStyle = sel ? '#7ff6ff' : col
        c.fillText(text, a, b)
        c.shadowBlur = 0
        pins.push({ t, x: a + len / 2, y: b, r: Math.max(13, len / 2) })
        used.push([a, b, a + len])
        break
      }
    }
    if (ground && hy < h + 200) {
      const scale = size * 0.79
      const width = mountains.width * scale
      const off = w * 0.5 - (wrap(v.az) / 360) * width
      const top = hy - 217 * scale
      for (let i = Math.floor(-off / width); off + i * width < w; i++)
        c.drawImage(
          mountains,
          Math.floor(off + i * width),
          top,
          Math.ceil(width) + 1,
          mountains.height * scale,
        )
      c.fillStyle = '#050b1e'
      c.fillRect(0, top + mountains.height * scale - 1, w, h)
      pins = pins.filter((p) => p.y < hy)
    }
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
        c.font = 'bold 13px "Pretendard Variable"'
        c.fillStyle = '#d5e0ff'
        c.fillText(
          english ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 45] : direction(i),
          p[0] - 6,
          p[1] + 12,
        )
      }
    c.letterSpacing = '0px'
  }
  return {
    draw,
    hit(x: number, y: number) {
      let score = Infinity,
        result: Target | undefined
      for (const p of pins) {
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
