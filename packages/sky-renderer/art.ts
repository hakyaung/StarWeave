import { stars } from '../astronomy'
import { dot, unit, xyz, type Vec } from '../astronomy/geometry'
import anchors from './anchors.json'

const byHip = new Map(stars.map((t) => [Number(t.id.substring(4)), t.vec]))
// Three fainter anchors outside the 6th-magnitude subset. HYG 4.1 (J2000).
byHip.set(17999, xyz(3.847896 * 15, 23.96147))
byHip.set(91589, xyz(18.678857 * 15, -47.027246))
byHip.set(102805, xyz(20.827158 * 15, 12.545128))

// Each picture is a flat sheet through its three stars, so that it covers them exactly when seen from the
// middle of the sphere. The sheet is given by its first corner and by its two edges.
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
    return a.map((value, n) => value + ((b[n] - value) * h + (c[n] - value) * k) / det) as Vec
  }
  const corners = [point(0, 0), point(size[0], 0), point(0, size[1]), point(size[0], size[1])]
  const edge = (i: number) => corners[i].map((value, n) => value - corners[0][n]) as Vec
  const center = unit(point(size[0] / 2, size[1] / 2))
  return {
    id,
    file,
    sheet: [corners[0], edge(1), edge(2)],
    center,
    // The angle from the middle to the farthest corner.
    reach: Math.max(...corners.map((corner) => Math.acos(dot(center, unit(corner))))),
  }
})
