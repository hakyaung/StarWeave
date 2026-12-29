import { chromium } from 'playwright-core'
import { existsSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { fork } from 'node:child_process'
import { once } from 'node:events'

export const launch = () =>
  chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        '/usr/bin/chromium',
        '/usr/bin/google-chrome',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ].find((f) => existsSync(f)),
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })

// Vercel and Android tell upper case from lower case in file names, unlike Windows.
export const exactFiles = (dir) =>
  new Set(readdirSync(dir, { recursive: true }).map((f) => f.replaceAll('\\', '/')))

// Asks again until the answer is yes. The page may be on its way to another one meanwhile.
export async function until(test) {
  for (const start = Date.now(); !(await test().catch(() => false));)
    if (Date.now() - start > 60000) throw Error('Waited too long: ' + test)
    else await new Promise((resolve) => setTimeout(resolve, 200))
}

// The API with an empty database. Its AI server is a stand-in that repeats the question.
export async function startApi(origins = '') {
  const ai = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const { question } = JSON.parse(JSON.parse(body).messages[1].content)
    response.end(JSON.stringify({ choices: [{ message: { content: '시험 답변 · ' + question } }] }))
  }).listen(0, '127.0.0.1')
  await once(ai, 'listening')
  const api = fork('services/api/server.mjs', [], {
    execArgv: [],
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: '',
      DB_DIR: 'memory://',
      ALLOWED_ORIGINS: origins,
      COOKIE_SECURE: '0',
      TRUST_PROXY: '0',
      GUIDE_URL: 'http://127.0.0.1:' + ai.address().port,
      GUIDE_MODEL: 'test-guide',
      GUIDE_KEY: '',
      GUIDE_LIMIT: '',
    },
  })
  const [{ port }] = await once(api, 'message', { signal: AbortSignal.timeout(60000) })
  return {
    address: 'http://127.0.0.1:' + port,
    stop() {
      api.kill()
      ai.close()
    },
  }
}
