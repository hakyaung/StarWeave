import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const root = 'apps/web/dist/'
const list = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath.replaceAll('\\', '/').replace(/\/$/, '') + '/' + f.name)
  .map((f) => f.slice(root.length))
  .sort()
const hash = createHash('sha256')
list.forEach((f) => hash.update(readFileSync(root + f)))
const name = 'starweave-' + hash.digest('hex').slice(0, 16)
writeFileSync(
  root + 'sw.js',
  `
const version='${name}'
const files=${JSON.stringify(list.map((f) => '/' + f))}
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('starweave-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url)
 if(event.request.method!=='GET'||u.origin!==location.origin)return
 const path=u.pathname==='/'?'/index.html':u.pathname
 if(files.includes(path))event.respondWith(caches.open(version).then(c=>c.match(path)).then(r=>r||fetch(event.request)))
})
`,
)
console.log('Offline assets:', list.length)
