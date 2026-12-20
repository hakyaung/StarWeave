import { stars } from '../astronomy'
import { dot, unit, xyz, type Vec } from '../astronomy/geometry'
import anchors from './anchors.json'

const byHip = new Map(stars.map((t) => [Number(t.id.substring(4)), t.vec]))
// Three fainter anchors outside the 6th-magnitude subset. HYG 4.1 (J2000).
byHip.set(17999, xyz(3.847896 * 15, 23.96147))
byHip.set(91589, xyz(18.678857 * 15, -47.027246))
byHip.set(102805, xyz(20.827158 * 15, 12.545128))

const divisions = 5
export const pictures = anchors.map(({ id, file, size, anchors }) => {
  const [a, b, c] = anchors.map((t) => byHip.get(t.hip)!)
  const [[x, y], [x1, y1], [x2, y2]] = anchors.map((t) => t.pos)
  const u = x1 - x,
    v = y1 - y,
    p = x2 - x,
    q = y2 - y
  const det = u * q - p * v
  if (!det || !a || !b || !c) throw Error('별자리 기준점 오류 ' + id)
  const point = (i: number, j: number) => {
    const h = (i - x) * q - (j - y) * p,
      k = (j - y) * u - (i - x) * v
    return unit(a.map((value, n) => value + ((b[n] - value) * h + (c[n] - value) * k) / det) as Vec)
  }
  const step = size[0] / divisions
  const grid = Array.from({ length: divisions + 1 }, (_, j) =>
    Array.from({ length: divisions + 1 }, (_, i) => point(i * step, j * step)),
  )
  const center = point(size[0] / 2, size[1] / 2)
  return { id, file, step, center, grid }
})
export function artwork(onload: () => void) {
  const images = new Map<string, HTMLImageElement>()
  let pending = 0
  return (
    ctx: CanvasRenderingContext2D,
    front: Vec,
    screen: (p: Vec) => number[] | undefined,
    width: number,
    height: number,
    selected: string,
  ) => {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (const pic of pictures) {
      if (dot(front, pic.center) < 0.18) continue
      const { step } = pic
      const grid = pic.grid.map((row) => row.map(screen))
      if (
        !grid.some((row) =>
          row.some(
            (p) =>
              p &&
              p[0] > -width * 0.35 &&
              p[0] < 1.35 * width &&
              p[1] > -height * 0.35 &&
              p[1] < height * 1.35,
          ),
        )
      )
        continue
      if (!images.has(pic.id)) {
        const img = new Image()
        img.onload = () => {
          cancelAnimationFrame(pending)
          pending = requestAnimationFrame(onload)
        }
        img.src = '/' + pic.file
        images.set(pic.id, img)
      }
      const img = images.get(pic.id)!
      if (!img.naturalWidth) continue
      ctx.globalAlpha = selected === pic.id ? 0.84 : 0.44
      // Project small tiles with local derivatives to follow the curvature of the sphere.
      for (let j = 0; j < divisions; j++)
        for (let i = 0; i < divisions; i++) {
          const origin = grid[j][i],
            right = grid[j][i + 1],
            down = grid[j + 1][i],
            corner = grid[j + 1][i + 1]
          if (!origin || !right || !down || !corner) continue
          for (const flip of [false, true]) {
            const [a, b, c] = flip ? [corner, down, right] : [origin, right, down]
            const s = flip ? -step : step
            ctx.save()
            ctx.transform(
              (b[0] - a[0]) / s,
              (b[1] - a[1]) / s,
              (c[0] - a[0]) / s,
              (c[1] - a[1]) / s,
              a[0],
              a[1],
            )
            ctx.beginPath()
            ctx.moveTo(0, 0)
            ctx.lineTo(s, 0)
            ctx.lineTo(0, s)
            ctx.closePath()
            ctx.clip()
            ctx.drawImage(img, i * step, j * step, step, step, flip ? -step : 0, flip ? -step : 0, step, step)
            ctx.restore()
          }
        }
    }
    ctx.restore()
  }
}
