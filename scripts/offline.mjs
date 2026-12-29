import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
const root = 'apps/web/dist/'
// Pretendard's pieces show only what visitors and the AI guide write. The font of the device can do that.
const list = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('pretendard-'))
  .map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .sort()
const files = Object.fromEntries(
  list.map((f) => [
    '/' + f,
    f.startsWith('assets/')
      ? ''
      : '?' +
        createHash('sha256')
          .update(readFileSync(root + f))
          .digest('hex')
          .slice(0, 16),
  ]),
)
writeFileSync(
  root + 'sw.js',
  'const files=' + JSON.stringify(files) + '\n' + readFileSync('scripts/worker.js', 'utf8'),
)
console.log('Offline assets:', list.length)
