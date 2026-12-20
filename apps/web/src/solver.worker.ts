import { extract, solve } from '../../../packages/plate-solving/solve'
self.onmessage = (e) => {
  const { pixels, width, height, fov, auto } = e.data
  const points = extract(pixels, width, height)
  const solution = solve(points, width, height, fov) || (fov && auto ? solve(points, width, height) : null)
  self.postMessage({ points, solution })
}
