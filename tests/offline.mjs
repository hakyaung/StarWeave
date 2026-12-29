import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { launch, until } from './support.mjs'
// What visitors get after a deployment, with a bad connection and without one.
const dist = 'apps/web/dist'
const text = (path) => readFileSync(dist + path, 'utf8')
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  webmanifest: 'application/manifest+json',
}
// The first worker showed the saved page before the network, so its visitors were one version behind.
const former = {
  '/index.html': `<title>former</title><script>navigator.serviceWorker.register('/sw.js')</script>`,
  '/sw.js': `
    addEventListener('install', (e) => e.waitUntil(caches.open('starweave-1').then((c) => c.addAll(['/index.html'])).then(() => skipWaiting())))
    addEventListener('activate', (e) => e.waitUntil(clients.claim()))
    addEventListener('fetch', (e) => new URL(e.request.url).pathname === '/' && e.respondWith(caches.match('/index.html')))`,
}
// A second version differs in its page, in one file that keeps its name and in one that does not.
const main = text('/index.html').match(/assets\/index-[\w-]+\.js/)[0]
const next = (body) => body.replaceAll(main, 'assets/index-second.js')
const second = {
  '/index.html': next(text('/index.html')).replace('<title>', '<title>second '),
  '/credits.txt': 'second',
  '/assets/index-second.js': text('/' + main),
  ['/' + main]: undefined,
  '/sw.js': next(text('/sw.js'))
    .replace(/("\/index.html":"\?)\w+/, '$1second')
    .replace(/("\/credits.txt":"\?)\w+/, '$1second'),
}
let site = former,
  state = 'fine'
const server = createServer(async (request, response) => {
  if (state === 'down') return request.socket.destroy()
  if (state === 'slow') await new Promise((resolve) => setTimeout(resolve, 9000))
  if (state === 'broken') return response.writeHead(503).end('broken')
  const { pathname } = new URL(request.url, 'http://localhost')
  const path = pathname === '/' ? '/index.html' : pathname
  const own = path in site
  if (own ? !site[path] : site === former || !existsSync(dist + path)) return response.writeHead(404).end()
  response.writeHead(200, { 'Content-Type': types[path.split('.').pop()] ?? 'application/octet-stream' })
  response.end(own ? site[path] : readFileSync(dist + path))
}).listen(0, '127.0.0.1')
await once(server, 'listening')
const address = 'http://127.0.0.1:' + server.address().port + '/'
const browser = await launch()
try {
  const page = await (await browser.newContext()).newPage()
  page.setDefaultTimeout(20000)
  const open = async (title) => {
    await page.goto(address, { waitUntil: 'load' })
    assert.match(await page.title(), title)
    if (site !== former) await page.locator('canvas.sky').waitFor()
  }
  // The page is saved last, so its key tells which version is complete.
  const stored = (path) =>
    page.evaluate(async (path) => {
      const cache = await caches.open('starweave')
      return (await cache.keys(path, { ignoreSearch: true })).map((r) => r.url.split('?')[1])
    }, path)
  const complete = (count) => until(async () => (await stored('/index.html')).length === count)
  await open(/former/)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await until(() => page.evaluate(() => !!navigator.serviceWorker.controller))

  // Its visitors get the new version without doing anything.
  site = {}
  await page.goto(address)
  await page.locator('canvas.sky').waitFor()
  assert.match(await page.title(), /^StarWeave/)
  await until(() => page.evaluate(async () => !(await caches.keys()).includes('starweave-1')))

  // A part of the app that cannot load leaves the map alone.
  const press = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
  state = 'down'
  await press('3D 탐험')
  await page.getByText('화면을 열지 못했습니다').waitFor()
  await press('닫기')
  await page.locator('canvas.sky').waitFor()
  await press('3D 탐험')
  state = 'fine'
  await press('새로고침')
  await page.locator('canvas.sky').waitFor()
  await press('3D 탐험')
  await page.locator('.viewport canvas').waitFor()
  await complete(1)
  const [version] = await stored('/index.html')
  state = 'down'
  await open(/^StarWeave/)
  assert.notEqual(await page.evaluate(() => fetch('/credits.txt').then((r) => r.text())), 'second')

  // A later version is there at once. Until it is saved, the one before helps out.
  state = 'fine'
  site = second
  await open(/^second/)
  state = 'down'
  await open(/^StarWeave/)
  state = 'broken'
  await open(/^StarWeave/)
  state = 'slow'
  await open(/^StarWeave/)
  state = 'fine'
  await open(/^second/)
  await complete(2)
  state = 'down'
  await open(/^second/)
  assert.equal(await page.evaluate(() => fetch('/credits.txt').then((r) => r.text())), 'second')

  // The next visit removes what only the version before needed.
  state = 'fine'
  await open(/^second/)
  await complete(1)
  assert.notEqual((await stored('/index.html'))[0], version)
  await until(async () => !(await stored('/' + main)).length)
  assert.deepEqual(await stored('/credits.txt'), ['second'])
  console.log('Updates and offline copy passed')
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
