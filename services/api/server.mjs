import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { createApi } from './app.mjs'

// The API on a PC, for development, tests and the Android emulator. Vercel runs api/index.mjs.
const { env } = process
async function database() {
  if (env.DATABASE_URL) return (await import('./database.mjs')).connect(env.DATABASE_URL).query
  const db = await (await import('./embedded.mjs')).open(env.DB_DIR || '.cache/db')
  return async (sql, values) => (await db.query(sql, values)).rows
}
const origins =
  env.ALLOWED_ORIGINS ||
  'http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173,http://127.0.0.1:4173'
let api
const server = createServer(async (req, res) => {
  try {
    const handle = await api
    const response = await handle(
      new Request('http://' + req.headers.host + req.url, {
        method: req.method,
        headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req),
        duplex: 'half',
      }),
      req.socket.remoteAddress,
    )
    // A body over the limit is not read to its end, so its connection cannot carry another request.
    if (!req.complete) res.setHeader('Connection', 'close')
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  } catch {
    res.writeHead(400).end()
  }
})
const port = Number(env.PORT || 4488)
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? port + '번 포트를 이미 쓰는 서버가 있습니다. 그 서버를 종료한 뒤 다시 실행하세요.'
      : e.message,
  )
  process.exit(1)
})
// The port is taken before the database is opened, because one folder serves only one process.
server.listen(port, '127.0.0.1', async () => {
  api = database().then((query) =>
    createApi({
      query,
      env,
      origins: origins.split(','),
      secure: env.COOKIE_SECURE === '1',
      proxies: Math.max(0, Math.trunc(Number(env.TRUST_PROXY) || 0)),
    }),
  )
  await api
  console.log('StarWeave API ready')
  process.send?.({ port: server.address().port })
})
