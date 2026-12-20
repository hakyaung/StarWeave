import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const origin = 'https://localhost'
async function api(t: TestContext, guideUrl = '') {
  const child = fork('services/api/server.mjs', [], {
    execArgv: [],
    env: {
      ...process.env,
      PORT: '0',
      DB_FILE: ':memory:',
      ALLOWED_ORIGINS: origin,
      COOKIE_SECURE: '1',
      GUIDE_URL: guideUrl,
      GUIDE_MODEL: 'test-guide',
      GUIDE_KEY: '',
    },
  })
  t.after(() => {
    child.kill()
  })
  const [{ port }] = await once(child, 'message', { signal: AbortSignal.timeout(20000) })
  const base = 'http://127.0.0.1:' + port + '/api/'
  const post = (action: string, body: unknown = {}, cookie = '') =>
    fetch(base + action, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  return { base, post }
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
  const { post } = await api(t, 'http://127.0.0.1:' + (mock.address() as AddressInfo).port)
  const input = { question: '토성의 고리는 무엇인가요?' }
  assert.equal((await post('guide', { question: ' ' })).status, 400)
  const response = await post('guide', input)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { answer: '모의 해설' })
  assert.equal(inputs[0].model, 'test-guide')
  assert.deepEqual(JSON.parse(inputs[0].messages[1].content), input)
  assert.equal((await post('guide', input)).status, 502)
})
