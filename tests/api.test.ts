import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const origin = 'https://localhost'
async function api(t: TestContext, settings: Record<string, string> = {}) {
  const child = fork('services/api/server.mjs', [], {
    execArgv: [],
    env: {
      ...process.env,
      PORT: '0',
      DB_FILE: ':memory:',
      ALLOWED_ORIGINS: origin,
      COOKIE_SECURE: '1',
      GUIDE_URL: '',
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
  const [{ port }] = await once(child, 'message', { signal: AbortSignal.timeout(20000) })
  const base = 'http://127.0.0.1:' + port + '/api/'
  const post = (action: string, body: unknown = {}, cookie = '', headers: Record<string, string> = {}) =>
    fetch(base + action, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const signUp = async (user: string) => {
    const response = await post('signup', { user, password: 'test-only-example' })
    assert.equal(response.status, 200)
    return response.headers.get('set-cookie')!.split(';')[0]
  }
  return { base, post, signUp }
}

test('API checks origins, request format and unavailable guide', async (t) => {
  const { base, post } = await api(t)
  const preflight = await fetch(base + 'me', { method: 'OPTIONS', headers: { origin } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')
  const denied = await fetch(base + 'me', { method: 'OPTIONS', headers: { origin: 'https://example.org' } })
  assert.equal(denied.status, 403)
  assert.equal(denied.headers.get('access-control-allow-origin'), null)
  assert.equal((await post('me', [])).status, 400)
  assert.equal((await post('me', { data: 'a'.repeat(8192) })).status, 413)
  assert.equal((await post('guide', { question: '달의 위상은?' })).status, 503)
})

test('logout revokes one session and account deletion revokes all sessions', async (t) => {
  const { post } = await api(t)
  const credentials = { user: 'sky_test', password: 'test-only-example' }
  const signIn = async (action: string) => {
    const response = await post(action, credentials)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const header = response.headers.get('set-cookie')!
    for (const attr of ['HttpOnly', 'SameSite=Strict', 'Path=/api', 'Secure'])
      assert.ok(header.includes(attr))
    return header.split(';')[0]
  }
  const first = await signIn('signup')
  assert.equal((await post('signup', credentials)).status, 409)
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
  const input = { question: '토성의 고리는 무엇인가요?' }
  assert.equal((await post('guide', input)).status, 401)
  const cookie = await signUp('guide_test')
  assert.equal((await post('guide', { question: ' ' }, cookie)).status, 400)
  const response = await post('guide', input, cookie)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { answer: '모의 해설' })
  assert.equal(inputs[0].model, 'test-guide')
  assert.deepEqual(JSON.parse(inputs[0].messages[1].content), input)
  assert.equal((await post('guide', input, cookie)).status, 502)
  const limited = await post('guide', input, cookie)
  assert.equal(limited.status, 429)
  assert.match((await limited.json()).error, /한도/)
  assert.equal(inputs.length, 2)
  assert.equal((await post('guide', input, await signUp('guide_other'))).status, 502)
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
