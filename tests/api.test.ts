import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
// @ts-expect-error The API is plain JavaScript.
import { createApi } from '../services/api/app.mjs'
// @ts-expect-error The API is plain JavaScript.
import { open } from '../services/api/embedded.mjs'

const apps = ['https://localhost', 'capacitor://localhost']
const password = 'test-only-example'
const question = { question: '토성의 고리는 무엇인가요?' }
type Handler = (request: Request, address?: string) => Promise<Response>

// Requests as the website sends them: from a page on the same host, with cookies.
async function api(t: TestContext, settings: Record<string, string> = {}) {
  const child = fork('services/api/server.mjs', [], {
    execArgv: [],
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: '',
      DB_DIR: 'memory://',
      ALLOWED_ORIGINS: '',
      COOKIE_SECURE: '1',
      GUIDE_URL: 'http://127.0.0.1:9',
      GUIDE_MODEL: 'test-guide',
      GUIDE_KEY: '',
      GUIDE_LIMIT: '',
      TRUST_PROXY: '',
      ...settings,
    },
  })
  t.after(() => {
    child.kill()
  })
  const [{ port }] = await once(child, 'message', { signal: AbortSignal.timeout(60000) })
  const origin = 'http://127.0.0.1:' + port
  const base = origin + '/api/'
  const post = (action: string, body: unknown = {}, cookie = '', headers: Record<string, string> = {}) =>
    fetch(base + action, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const signUp = async (user: string) => {
    const response = await post('signup', { user, password })
    assert.equal(response.status, 200)
    return response.headers.get('set-cookie')!.split(';')[0]
  }
  return { base, post, signUp }
}

test('API checks origins, request format and unavailable guide', async (t) => {
  const { base, post } = await api(t, { GUIDE_MODEL: '' })
  const preflight = (origin: string) => fetch(base + 'me', { method: 'OPTIONS', headers: { origin } })
  for (const origin of apps) {
    const allowed = await preflight(origin)
    assert.equal(allowed.status, 204)
    assert.equal(allowed.headers.get('access-control-allow-origin'), origin)
    assert.equal(allowed.headers.get('access-control-allow-credentials'), null)
    assert.match(allowed.headers.get('access-control-allow-headers')!, /Authorization/)
  }
  for (const origin of ['https://example.org', 'http://localhost', 'https://localhost.example.org', 'null']) {
    const denied = await preflight(origin)
    assert.equal(denied.status, 403)
    assert.equal(denied.headers.get('access-control-allow-origin'), null)
    assert.equal((await post('me', {}, '', { origin })).status, 403)
  }
  // The development servers forward /api from another port. Other pages cannot read their answers.
  const listed = await post('me', {}, '', { origin: 'http://127.0.0.1:5173' })
  assert.equal(listed.status, 200)
  assert.equal(listed.headers.get('access-control-allow-origin'), null)
  assert.equal((await post('me', [])).status, 400)
  assert.equal((await post('me', { data: 'a'.repeat(8192) })).status, 413)
  assert.equal((await post('missing')).status, 404)
  assert.equal((await post('guide', question)).status, 503)
})

test('logout revokes one session and account deletion revokes all sessions', async (t) => {
  const { post } = await api(t)
  const credentials = { user: 'sky_test', password }
  const signIn = async (action: string) => {
    const response = await post(action, credentials)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    // Scripts on the website must not see the session.
    assert.deepEqual(await response.json(), { user: credentials.user })
    const header = response.headers.get('set-cookie')!
    for (const attr of ['HttpOnly', 'SameSite=Strict', 'Path=/api', 'Secure'])
      assert.ok(header.includes(attr))
    return header.split(';')[0]
  }
  const first = await signIn('signup')
  assert.equal((await post('signup', credentials)).status, 409)
  assert.equal((await post('login', { ...credentials, password: 'another-password' })).status, 401)
  assert.equal((await post('login', { user: 'nobody', password })).status, 401)
  const second = await signIn('login')
  assert.notEqual(first, second)
  const who = async (cookie: string) => (await (await post('me', {}, cookie)).json()).user
  assert.equal((await post('logout', {}, first)).status, 200)
  assert.equal(await who(first), '')
  assert.equal(await who(second), credentials.user)
  const third = await signIn('login')
  assert.equal((await post('delete', {}, second)).status, 200)
  assert.equal(await who(second), '')
  assert.equal(await who(third), '')
  assert.equal((await post('delete', {}, third)).status, 401)
})

test('guide adapter accepts text from a local mock and rejects malformed responses', async (t) => {
  const inputs: { model: string; messages: { content: string }[] }[] = []
  const mock = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    inputs.push(JSON.parse(body))
    const content = inputs.length === 1 ? '모의 해설' : { unexpected: true }
    response.end(JSON.stringify({ choices: [{ message: { content } }] }))
  })
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  t.after(() => {
    mock.close()
  })
  const { post, signUp } = await api(t, {
    GUIDE_URL: 'http://127.0.0.1:' + (mock.address() as AddressInfo).port,
    GUIDE_LIMIT: '2',
  })
  assert.equal((await post('guide', question)).status, 401)
  const cookie = await signUp('guide_test')
  assert.equal((await post('guide', { question: ' ' }, cookie)).status, 400)
  const response = await post('guide', question, cookie)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { answer: '모의 해설' })
  assert.equal(inputs[0].model, 'test-guide')
  assert.deepEqual(JSON.parse(inputs[0].messages[1].content), question)
  assert.equal((await post('guide', question, cookie)).status, 502)
  const limited = await post('guide', question, cookie)
  assert.equal(limited.status, 429)
  assert.match((await limited.json()).error, /한도/)
  assert.equal(inputs.length, 2)
  assert.equal((await post('guide', question, await signUp('guide_other'))).status, 502)
})

test('rate limit separates clients only behind a trusted proxy', async (t) => {
  for (const proxies of ['', '1']) {
    const { post } = await api(t, { TRUST_PROXY: proxies })
    const from = (chain: string) => post('me', {}, '', { 'x-forwarded-for': chain })
    for (let i = 0; i < 40; i++) assert.equal((await from('198.51.100.7')).status, 200)
    assert.equal((await from('198.51.100.7')).status, 429)
    // A client can prepend any address. The proxy appends the address it actually saw.
    assert.equal((await from('192.0.2.1, 198.51.100.7')).status, 429)
    assert.equal((await from('198.51.100.8')).status, proxies ? 200 : 429)
  }
})

test('the app signs in with a token and its guide key goes only to the AI server', async (t) => {
  const db = await open('memory://')
  t.after(() => db.close())
  const query = async (sql: string, values?: unknown[]) => (await db.query(sql, values)).rows
  const sent: { url: string; key?: string; body: Record<string, unknown> }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const key = (init.headers as Record<string, string>).Authorization
    sent.push({ url, key, body: JSON.parse(init.body as string) })
    return Response.json({ choices: [{ message: { content: ' 해설 ' }, finish_reason: 'stop' }] })
  })
  const send = (handle: Handler, action: string, headers: Record<string, string>, body: unknown = {}) =>
    handle(
      new Request('https://sky.example/api/' + action, {
        method: 'POST',
        headers: { host: 'sky.example', 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      }),
      '198.51.100.7',
    )
  const model = { GUIDE_MODEL: 'maker/model' }
  const handle: Handler = createApi({ query, env: model })
  for (const [i, origin] of apps.entries()) {
    const signUp = await send(handle, 'signup', { origin }, { user: 'phone_' + i, password })
    assert.equal(signUp.headers.get('access-control-allow-origin'), origin)
    assert.equal(signUp.headers.get('set-cookie'), null)
    const { user, token } = await signUp.json()
    assert.equal(user, 'phone_' + i)
    const signedIn = { origin, authorization: 'Bearer ' + token }
    const who = async (headers: Record<string, string>) =>
      (await (await send(handle, 'me', headers)).json()).user
    assert.equal(await who(signedIn), user)
    assert.equal(await who({ origin }), '')
    assert.equal(await who({ origin, authorization: 'Bearer ' + 'a'.repeat(64) }), '')
    assert.equal((await send(handle, 'guide', { ...signedIn }, question)).status, 503)
    // Vercel's token for its AI Gateway authorizes the guide there, and is never sent elsewhere.
    const vercel = { 'x-vercel-oidc-token': 'project-token' }
    assert.equal((await send(handle, 'guide', { origin, ...vercel }, question)).status, 401)
    const answer = await send(handle, 'guide', { ...signedIn, ...vercel }, question)
    assert.deepEqual(await answer.json(), { answer: '해설' })
    const gateway = sent.pop()!
    assert.equal(gateway.url, 'https://ai-gateway.vercel.sh/v1/chat/completions')
    assert.equal(gateway.key, 'Bearer project-token')
    assert.equal(gateway.body.model, 'maker/model')
    const own: Handler = createApi({ query, env: { ...model, GUIDE_URL: 'https://ai.example/chat' } })
    assert.equal((await send(own, 'guide', { ...signedIn, ...vercel }, question)).status, 200)
    const other = sent.pop()!
    assert.equal(other.url, 'https://ai.example/chat')
    assert.equal(other.key, undefined)
    assert.equal(sent.length, 0)
    assert.equal((await send(handle, 'logout', signedIn)).status, 200)
    assert.equal(await who(signedIn), '')
  }
})

test('the Vercel entry point works through a PostgreSQL connection', async (t) => {
  const db = await open('memory://')
  const listen = async (port: number) => {
    const server = new PGLiteSocketServer({ db, port, maxConnections: 10 })
    await server.start()
    return server
  }
  let server = await listen(0)
  t.after(async () => {
    await server.stop()
    await db.close()
  })
  const address = server.getServerConn()
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@' + address + '/postgres?sslmode=require'
  // @ts-expect-error The API is plain JavaScript.
  const entry = (await import('../api/index.mjs')).default as { fetch: Handler }
  const post = (action: string, body: unknown = {}, cookie = '', from = '198.51.100.7') =>
    entry.fetch(
      new Request('https://sky.example/api/' + action, {
        method: 'POST',
        headers: {
          host: 'sky.example',
          origin: 'https://sky.example',
          cookie,
          'content-type': 'application/json',
          'x-forwarded-for': from,
        },
        body: JSON.stringify(body),
      }),
    )
  // Several instances may write at once. One of them creates the account and every request counts.
  const attempts = await Promise.all(
    Array.from({ length: 10 }, () => post('signup', { user: 'many', password })),
  )
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, ...Array(9).fill(409)])
  const cookie = attempts.find((r) => r.ok)!.headers.get('set-cookie')!
  assert.match(cookie, /; Secure/)
  assert.deepEqual(await (await post('me', {}, cookie.split(';')[0])).json(), { user: 'many' })
  const burst = await Promise.all(Array.from({ length: 40 }, () => post('me')))
  assert.equal(burst.filter((r) => r.status === 200).length, 29)
  assert.equal(burst.filter((r) => r.status === 429).length, 11)
  assert.equal((await post('me', {}, '', '198.51.100.8')).status, 200)
  await db.exec("update starweave.sessions set expires = now() - interval '1 second'")
  assert.deepEqual(await (await post('me', {}, cookie.split(';')[0], '198.51.100.8')).json(), { user: '' })
  // Signing in again also clears the expired session.
  assert.equal((await post('login', { user: 'many', password }, '', '198.51.100.8')).status, 200)
  assert.equal((await db.query('select * from starweave.sessions')).rows.length, 1)
  // A database restart drops the five pooled connections. Each fails one request before new ones open.
  t.mock.method(console, 'error', () => {})
  const me = async () => (await post('me', {}, '', '198.51.100.8')).status
  await server.stop()
  assert.equal(await me(), 502)
  server = await listen(Number(address.split(':')[1]))
  for (let i = 0; i < 4; i++) await me()
  assert.equal(await me(), 200)
})

test('only the database owner can read accounts', async (t) => {
  const db = await open('memory://')
  t.after(() => db.close())
  await db.exec("insert into starweave.users (name, salt, password) values ('owner', '', '')")
  await db.exec('create role anon')
  const read = async () => {
    await db.exec('set role anon')
    try {
      return (await db.query('select * from starweave.users')).rows
    } finally {
      await db.exec('reset role')
    }
  }
  await assert.rejects(read, /permission denied/)
  // Even after a mistaken grant, row level security shows no rows.
  await db.exec('grant usage on schema starweave to anon; grant select on starweave.users to anon')
  assert.deepEqual(await read(), [])
  assert.equal((await db.query('select * from starweave.users')).rows.length, 1)
})
