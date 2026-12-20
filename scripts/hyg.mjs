import { createReadStream, writeFileSync, appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import data from '../packages/astronomy/data.json' with { type: 'json' }
const ids = new Set(data.stars.map((x) => x[0]))
const result = {}
for await (const line of createInterface({ input: createReadStream('.cache/hyg.csv') })) {
  const row = line.match(/("[^"]*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, '').replaceAll('"', ''))
  if (ids.has(+row[1]) && +row[9] > 0 && +row[9] < 1e5) result[row[1]] = [+row[9], +row[14], row[15]]
}
writeFileSync('packages/astronomy/hyg.json', JSON.stringify(result))
appendFileSync(
  'apps/web/public/credits.txt',
  '\nStar distances, absolute magnitudes and spectra (hyg.json) extracted from HYG 4.1 by David Nash, https://github.com/astronexus/HYG-Database, redistributed under CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/\n',
)
console.log(Object.keys(result).length)
