import { extract, solve } from '../../../packages/plate-solving/solve'
self.onmessage = (e) => {
  const { pixels, width, height, fov, auto, catalog } = e.data
  const points = extract(pixels, width, height)
  const solution =
    solve(points, width, height, catalog, fov) || (fov && auto ? solve(points, width, height, catalog) : null)
  self.postMessage({ points, solution })
}
