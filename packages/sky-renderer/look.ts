import { clamp } from '../astronomy/geometry'
import type { Target } from '../astronomy'

export const colors = ['#96bcff', '#c3deff', '#e7efff', '#fff4dd', '#ffdaae', '#ffa673']
const shade = (bv = 0) => (bv < -0.12 ? 0 : bv < 0.1 ? 1 : bv < 0.42 ? 2 : bv < 0.82 ? 3 : bv < 1.3 ? 4 : 5)
export const tint = (bv = 0) => colors[shade(bv)]
// The edge of a halo is 1 and its middle 0. Each step is a distance and the strength of the light there.
export const fades = [
  [0, 1],
  [0.08, 0.87],
  [0.16, 0.5],
  [0.32, 0.21],
  [0.56, 0.07],
  [1, 0],
]
// How a catalog star looks, in CSS pixels. The brightest stars have a wider halo and rays.
export function look({ mag = 6, bv }: Target) {
  const radius = clamp((6.9 - mag) * 0.54, 0.7, 4.3)
  return {
    radius,
    halo: mag < 4.6 ? radius * (mag < 1.6 ? 10 : 6) : 0,
    rays: mag < 1.9,
    white: mag < 3,
    light: clamp(1.6 - mag * 0.18, 0.36, 1),
    shade: shade(bv),
  }
}
export const picture = async (path: string) => createImageBitmap(await (await fetch(path)).blob())
