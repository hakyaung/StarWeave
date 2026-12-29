import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import subsetFont from 'subset-font'
import { compress } from 'wawoff2'
// One small font with every character that the app itself shows. Pretendard comes in 92 pieces, of which
// the first screen needed about 30, and the browser arranged all text again whenever one arrived. The
// pieces are still there for what visitors and the AI guide write. Run this again after adding texts.
const read = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((file) => /\.(tsx?|mjs|json)$/.test(file))
    .map((file) => readFileSync(dir + '/' + file, 'utf8'))
const text = [
  ...read('apps/web/src'),
  ...read('packages'),
  ...read('services/api'),
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  // Dates, times and the dots of a password are written by the browser.
  '년월일시분초오전후요화수목금토•',
].join('')
const font = await subsetFont(
  readFileSync('node_modules/@fontsource-variable/pretendard/files/pretendard-latin-wght-normal.woff2'),
  text,
  {
    targetFormat: 'truetype',
    variationAxes: { wght: { min: 400, max: 700 } },
    // What browsers use by default, and digits of equal width.
    keepFeatures: ['calt', 'ccmp', 'clig', 'kern', 'liga', 'locl', 'mark', 'mkmk', 'tnum'],
    preserveNameIds: [13, 14],
  },
)
// The license reserves the name Pretendard for the unchanged font.
const utf16 = (name) => Buffer.from(name, 'utf16le').swap16()
for (let at; (at = font.indexOf(utf16('Pretendard'))) >= 0;) utf16('StarWeaveK').copy(font, at)
const file = await compress(font)
writeFileSync('apps/web/src/font.woff2', file)
console.log(new Set(text).size, 'characters,', file.length, 'bytes')
