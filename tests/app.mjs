import { build } from 'vite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { exactFiles, launch, startApi } from './support.mjs'
// The packaged app: its pages come from the device at https://localhost and its API is on another
// site. Chrome stands in for the Android WebView, with the bridge script that Capacitor injects.
const dist = 'artifacts/app/'
const home = 'https://localhost/'
const api = await startApi()
process.env.VITE_API_URL = api.address
await build({ root: 'apps/web', logLevel: 'warn', build: { outDir: '../../' + dist, emptyOutDir: true } })
const files = exactFiles(dist)
const browser = await launch()
try {
  const failures = []
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
    // Desktop Chrome asks before a page may call this computer. The WebView does not.
    permissions: ['local-network-access'],
  })
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }
  await ctx.route(home + '**', (route) => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html'
    if (files.has(path))
      return route.fulfill({ body: readFileSync(dist + path), contentType: types[path.split('.').pop()] })
    failures.push('Missing ' + path)
    return route.fulfill({ status: 404 })
  })
  await ctx.addInitScript(() => {
    window.androidBridge = { postMessage() {} }
  })
  await ctx.addInitScript({
    path: 'node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js',
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => failures.push(error.message))
  const click = async (label) => page.getByRole('button', { name: label, exact: true }).first().click()
  const start = async () => {
    await page.goto(home, { waitUntil: 'networkidle' })
    await page.locator('canvas.sky').waitFor()
    assert.equal(await page.evaluate(() => window.Capacitor.getPlatform()), 'android')
  }
  const account = async () => {
    await page.locator('header .round').click()
    await click('내 계정 및 기기 데이터')
  }
  const ask = async (question) => {
    await click('천체 검색')
    await page.getByPlaceholder('천체, 별자리, 카탈로그 번호 검색').fill('토성')
    await page.locator('.item').first().click()
    await click('상세 정보')
    await click('AI 가이드')
    await page.getByPlaceholder('이 천체에 대해 질문하세요').fill(question)
    await click('질문 보내기')
  }
  await start()
  await ask('고리는 왜 생겼어요?')
  await page.getByText(/로그인한 계정에서 사용할 수 있습니다\.\s+기기 해설 ·/).waitFor()
  await click('로그인하기')
  await page.locator('input[name=user]').fill('demo_app')
  await page.locator('input[name=password]').fill('local-demo-test-6246')
  await click('가입하기')
  await page.getByText('로그아웃').waitFor()
  // Closing the app and opening it again keeps the account.
  await start()
  await account()
  await page.getByRole('heading', { name: 'demo_app' }).waitFor()
  await click('닫기')
  await ask('고리는 왜 생겼어요?')
  const answer = page.getByText('시험 답변 · 고리는 왜 생겼어요?', { exact: true })
  await answer.waitFor()
  const { y, height } = await answer.boundingBox()
  assert.ok(y + height < 915, 'The answer is below the end of the screen')
  await page.screenshot({ path: 'artifacts/app-guide.png' })
  await click('닫기')
  assert.deepEqual(await ctx.cookies(), [])
  const token = await page.evaluate(() => localStorage.getItem('session'))
  await account()
  await click('로그아웃')
  await page.locator('input[name=user]').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('session')), null)
  const reply = await fetch(api.address + '/api/me', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: '{}',
  })
  assert.deepEqual(await reply.json(), { user: '' })
  await page.locator('input[name=user]').fill('demo_app')
  await page.locator('input[name=password]').fill('local-demo-test-6246')
  await click('로그인')
  await page.getByText('로그아웃').waitFor()
  page.once('dialog', (dialog) => dialog.accept())
  await click('계정 및 기기 데이터 삭제')
  await page.getByText('계정을 삭제했습니다.').waitFor()
  api.stop()
  await page.locator('input[name=user]').fill('demo_app')
  await page.locator('input[name=password]').fill('local-demo-test-6246')
  await click('로그인')
  await page.getByText('서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.').waitFor()
  assert.deepEqual(failures, [])
  console.log('app passed: account, AI guide, restart, logout and lost connection')
} finally {
  await browser.close()
  api.stop()
}
