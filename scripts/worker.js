// The offline copy of the web app. scripts/offline.mjs writes the constant files in front of this code.
// It holds the path of each file with '' when the name changes with the content, and '?' with a hash of
// the content otherwise. Path and hash are the key in the cache, so a new version downloads only what
// is new, and the version before stays complete until then.
const home = '/index.html'
const cacheName = 'starweave'
const key = (path) => path + (files[path] ?? '')
// Nothing is found when the browser cannot open its storage. The network still works then.
const match = (path, options) => caches.match(path, { cacheName, ...options }).catch(() => undefined)
// This version of a file, or else the one of a version before.
const saved = async (path) => (await match(key(path))) ?? match(path, { ignoreSearch: true })

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(activate()))
self.addEventListener('message', (event) => event.waitUntil(save()))
self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url)
  const path = pathname === '/' ? home : pathname
  if (event.request.method !== 'GET' || origin !== location.origin) return
  if (path === home) event.respondWith(page(event))
  else if (path in files || path.startsWith('/assets/')) event.respondWith(file(event.request, path))
})

async function activate() {
  await self.registration.navigationPreload?.enable()
  await self.clients.claim()
  // The first worker always showed the version of the last visit. Its visitors would see that once more,
  // so their page opens again. Waiting for it here would block it, because it waits for this worker.
  const former = (await caches.keys()).filter((name) => name.startsWith('starweave-'))
  if (!former.length) return
  await Promise.all(former.map((name) => caches.delete(name)))
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
}
// The page comes from the network, so everyone gets the latest version. The copy helps out when there is
// no answer, an error of the server or nothing for three seconds.
async function page(event) {
  const answer = (async () => (await event.preloadResponse) ?? fetch(event.request))()
  const good = answer.then(
    (response) => (response.status < 500 ? response : undefined),
    () => undefined,
  )
  const patience = new Promise((resolve) => setTimeout(resolve, 3000))
  return (await Promise.race([good, patience])) ?? (await saved(home)) ?? answer
}
async function file(request, path) {
  const stored = await match(key(path))
  return stored ?? fetch(request).catch(async (error) => (await saved(path)) ?? Promise.reject(error))
}
// The page asks for this some time after it opened. The files come one after another, and the page itself
// is stored last. A version that has its page is therefore complete, and the ones before can go.
async function save() {
  const cache = await caches.open(cacheName)
  if (await cache.match(key(home))) {
    const wanted = new Set(Object.keys(files).map(key))
    for (const request of await cache.keys()) {
      const { pathname, search } = new URL(request.url)
      if (!wanted.has(pathname + search)) await cache.delete(request)
    }
    return
  }
  const get = async (path) => {
    const response = await fetch(path, files[path] ? { cache: 'no-cache' } : {})
    if (!response.ok) throw Error(path + ' ' + response.status)
    return response
  }
  const first = await get(home)
  for (const path in files)
    if (path !== home && !(await cache.match(key(path)))) await cache.put(key(path), await get(path))
  await cache.put(key(home), first)
}
