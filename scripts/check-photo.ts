import sharp from 'sharp'
import exifr from 'exifr'
import { extract, solve } from '../packages/plate-solving/solve'
import { stars } from '../packages/astronomy'
const path = process.argv[2] || '.cache/orion.jpg'
const info = await exifr.parse(path)
console.log(info?.FocalLength, info?.FocalLengthIn35mmFormat, info?.FocalLengthIn35mmFilm)
const {
  data,
  info: { width, height },
} = await sharp(path)
  .rotate()
  .resize(1440, 1440, { fit: 'inside' })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const points = extract(new Uint8ClampedArray(data), width, height)
console.log(width, height, points.length, points.slice(0, 4))
const solution = solve(points, width, height, stars, Number(process.argv[3] || 0))
console.log(
  solution?.ra,
  solution?.dec,
  solution?.fov,
  solution?.rms,
  solution?.hits.map((h) => stars.find((s) => s.id === h.id)?.name),
)
if (!solution) process.exitCode = 1
