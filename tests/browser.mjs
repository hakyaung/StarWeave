import { preview } from 'vite'
import { existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { exactFiles, launch, startApi, until } from './support.mjs'
import { seoul } from '../packages/astronomy/index.ts'
import { delta, wrap } from '../packages/astronomy/geometry.ts'
import { declination } from '../packages/astronomy/magnetic.ts'
mkdirSync('artifacts', { recursive: true })
// CelesTrak is replaced by a station element set dated today, so no request leaves this machine.
const now = new Date(),
  year = now.getUTCFullYear(),
  day = (+now - Date.UTC(year, 0, 1)) / 86400000 + 1
const tle = [
  'ISS (ZARYA)',
  '1 25544U 98067A   ' +
    String(year % 100).padStart(2, '0') +
    day.toFixed(8).padStart(12, '0') +
    '  .00016717  00000-0  10270-3 0  9994',
  '2 25544  51.6400 208.9163 0006703 130.5360 325.0288 15.49815361    05',
].join('\n')
const api = await startApi('http://127.0.0.1:4192')
const server = await preview({
  root: 'apps/web',
  preview: { host: '127.0.0.1', port: 4192, strictPort: true, proxy: { '/api': api.address } },
})
const files = exactFiles('apps/web/dist')
const browser = await launch()
try {
  const failures = []
  for (const [name, width, height] of [
    ['desktop', 1440, 900],
    ['mobile', 390, 844],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 600,
      isMobile: width < 600,
      timezoneId: 'Asia/Seoul',
      locale: 'ko-KR',
    })
    const page = await ctx.newPage()
    await page.addInitScript((elements) => {
      const fetchNetwork = window.fetch.bind(window)
      window.fetch = (input, init) =>
        String(input instanceof Request ? input.url : input).startsWith('https://celestrak.org/')
          ? Promise.resolve(new Response(elements))
          : fetchNetwork(input, init)
    }, tle)
    page.setDefaultTimeout(15000)
    page.on('request', (request) => {
      const { origin, pathname } = new URL(request.url())
      if (origin !== 'http://127.0.0.1:4192' || pathname.startsWith('/api/')) return
      // Only what visitors and the AI guide write may need a piece of the whole font.
      if (pathname.includes('pretendard-'))
        failures.push('A text is not in font.woff2. Run scripts/font.mjs again. ' + pathname)
      if (!files.has(pathname.slice(1) || 'index.html')) failures.push('Missing ' + pathname)
    })
    page.on('pageerror', (err) => {
      failures.push(err.message)
      console.error('pageerror', err)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.error(msg.text().slice(0, 800))
        if (msg.text().includes('WebGL') || msg.text().includes('Shader')) failures.push(msg.text())
      }
    })
    const shot = async (label) => {
      await page.waitForTimeout(650)
      return page.screenshot({ path: 'artifacts/' + name + '-' + label + '.png' })
    }
    const click = async (label) => page.getByRole('button', { name: label, exact: true }).first().click()
    const find = async (query, name) => {
      await click('천체 검색')
      await page.getByPlaceholder('천체, 별자리, 카탈로그 번호 검색').fill(query)
      await page.locator('.item').filter({ hasText: name }).first().waitFor()
      await click('닫기')
    }
    await page.goto('http://127.0.0.1:4192/', { waitUntil: 'networkidle' })
    await page.locator('canvas.sky').waitFor()
    await shot('sky')
    // The map turns while it is dragged, and other controls continue from there.
    const bearing = async () => parseFloat(await page.locator('.dial b').first().textContent())
    const start = await bearing()
    await page.mouse.move(250, 400)
    await page.mouse.down()
    await page.mouse.move(200, 400, { steps: 4 })
    await page.waitForTimeout(650)
    const dragged = await bearing()
    assert.notEqual(dragged, start)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(650)
    assert.ok(Math.abs(delta((await bearing()) - dragged) - 4) < 0.15)
    await page.mouse.up()
    // A phone can take the graphics card away from an app in the background and give it back later.
    await page.evaluate(async () => {
      const card = document.querySelector('.backdrop').getContext('webgl2').getExtension('WEBGL_lose_context')
      card.loseContext()
      await new Promise((resolve) => setTimeout(resolve, 300))
      card.restoreContext()
    })
    await page.waitForFunction(
      () => !document.querySelector('.backdrop').getContext('webgl2').isContextLost(),
    )
    await shot('restored')
    await click('서울특별시')
    await ctx.grantPermissions([])
    await click('현재 위치 사용')
    await page.getByText(/위치 권한을 확인/).waitFor()
    await ctx.setGeolocation({ latitude: 35.1796, longitude: 129.0756 })
    await ctx.grantPermissions(['geolocation'])
    await click('현재 위치 사용')
    await click('현재 위치')
    assert.equal(await page.locator('input[name=lat]').inputValue(), '35.1796')
    assert.equal(await page.locator('input[name=lon]').inputValue(), '129.0756')
    await click('부산광역시')
    await click('부산광역시')
    await page.locator('aside').getByRole('button', { name: '서울특별시' }).click()
    await page.locator('.context button').nth(1).click()
    await page.locator('input[type=datetime-local]').fill('2026-12-20T02:09')
    await click('지도에서 보기')
    await page.getByText(/시간 여행 ·/).waitFor()
    await shot('winter')
    await page.locator('.live').click()
    await click('실시간으로 돌아가기')
    await click('천체 검색')
    await page.getByPlaceholder('천체, 별자리, 카탈로그 번호 검색').fill('토성')
    await page.locator('.item').first().click()
    await shot('selected')
    await click('상세 정보')
    await page.getByPlaceholder('이 천체에 대해 질문하세요').fill('지구에서 얼마나 멀어요?')
    await click('기기에서 확인')
    await page.getByText(/빛은 지구까지/).waitFor()
    await page.getByPlaceholder('관측한 모습과 느낌을 기록하세요').fill('테스트 기록')
    await click('현재 관측 저장')
    await page.getByText('나의 도감에 저장했습니다.').waitFor()
    await page.locator('aside .primary').first().click()
    await page.locator('.viewport canvas').waitFor()
    await shot('saturn')
    await click('지구')
    await shot('earth')
    if (name === 'desktop') {
      for (const [target, mode, label] of [
        ['목성', '위성 궤도', 'moons'],
        ['달', '달 착륙지', 'apollo'],
        ['화성', '내부 구조', 'section'],
        ['시리우스', '외형', 'star'],
        ['시리우스', '태양과 비교', 'radii'],
        ['태양', '항성 진화', 'evolution'],
        ['오리온 대성운', '외형', 'nebula'],
        ['궁수자리 A*', '외형', 'blackhole'],
        ['안드로메다 은하', '외형', 'galaxy'],
      ]) {
        await click(target)
        await click(mode)
        await shot(label)
      }
    }
    await click('태양계')
    await shot('orbits')
    await click('닫기')
    await click('나의 도감')
    await page.getByText('테스트 기록').waitFor()
    await click('닫기')
    await click('오늘의 하늘')
    await page.getByText('다가오는 천문 현상').waitFor()
    await shot('tonight')
    await click('닫기')
    await click('사진 분석')
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'empty.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      })
    await page.getByText(/별 후보 0개/).waitFor()
    if (name === 'desktop' && existsSync('.cache/orion.jpg')) {
      await page.locator('input[type=file]').first().setInputFiles('.cache/orion.jpg')
      await page.getByText(/RMS 각오차/).waitFor({ timeout: 60000 })
      await page.getByText('베텔게우스', { exact: true }).waitFor()
      await shot('solved')
    }
    await click('닫기')
    await page.locator('.tools button').first().click()
    await page.getByRole('switch', { name: '황도', exact: true }).click()
    await page.getByRole('switch', { name: '별자리 일러스트' }).click()
    await page.getByRole('switch', { name: 'ISS 및 우주 정거장 · CelesTrak' }).click()
    await click('닫기')
    // Comets and the satellite propagator arrive in their own chunks after the first frame.
    await find('핼리', '핼리 혜성')
    await find('국제우주정거장', '국제우주정거장')
    await click('하늘 관측')
    await page.locator('.controls button').last().click()
    // The pictures lie on the sky as light. They must not darken anything.
    const drawn = await shot('art')
    await page.locator('.tools button').first().click()
    await page.getByRole('switch', { name: '별자리 일러스트' }).click()
    await click('닫기')
    const [lit, plain] = await Promise.all(
      [drawn, await shot('plain')].map((image) => sharp(image).greyscale().raw().toBuffer()),
    )
    const share = (test) => lit.filter((light, i) => test(light - plain[i])).length / lit.length
    assert.ok(share((d) => d > 8) > 0.05, 'The pictures of the constellations are missing')
    assert.ok(share((d) => d < -8) < 0.01, 'The pictures of the constellations darken the sky')
    await page.locator('header .round').click()
    await click('내 계정 및 기기 데이터')
    await page.locator('input[name=user]').fill('demo_' + name)
    await page.locator('input[name=password]').fill('local-demo-test-6246')
    await click('가입하기')
    await page.getByText('로그아웃').waitFor()
    await click('로그아웃')
    await page.locator('input[name=user]').fill('demo_' + name)
    await page.locator('input[name=password]').fill('local-demo-test-6246')
    await click('로그인')
    await page.getByText('로그아웃').waitFor()
    await click('닫기')
    await click('천체 검색')
    await page.getByPlaceholder('천체, 별자리, 카탈로그 번호 검색').fill('목성')
    await page.locator('.item').first().click()
    await click('상세 정보')
    await click('AI 가이드')
    await page.getByPlaceholder('이 천체에 대해 질문하세요').fill('언제 잘 보여요?')
    await click('질문 보내기')
    await page.getByText('시험 답변 · 언제 잘 보여요?', { exact: true }).waitFor()
    await click('닫기')
    await page.locator('header .round').click()
    await click('내 계정 및 기기 데이터')
    page.once('dialog', (d) => d.accept())
    await click('계정 및 기기 데이터 삭제')
    await page.getByText('계정을 삭제했습니다.').waitFor()
    await click('닫기')
    await click('AR 관측')
    await page
      .getByRole('status')
      .filter({ hasText: /카메라|방향 센서/ })
      .waitFor()
    // The location-only permission set denies motion too. Release it for the camera tests.
    await ctx.clearPermissions()
    await click('AR 관측')
    await page
      .getByRole('status')
      .filter({ hasText: /카메라 권한/ })
      .waitFor()
    await page.evaluate(async () => {
      const image = document.createElement('canvas')
      image.width = 720
      image.height = 1280
      image.getContext('2d').fillRect(0, 0, 720, 1280)
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          const stream = image.captureStream(10)
          image.getContext('2d').fillRect(0, 0, 720, 1280)
          if (window.delayCamera) {
            window.delayCamera = false
            window.pendingCamera = stream
            await new Promise((resolve) => {
              window.allowCamera = resolve
            })
          } else window.testCamera = stream
          return stream
        },
      })
      window.delayCamera = true
    })
    // Cancel while the camera prompt is outstanding. A late stream may not
    // displace the next session or attach itself to a backgrounded page.
    await click('AR 관측')
    await page.waitForFunction(() => !!window.allowCamera)
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    await click('AR 관측')
    await page.getByText('가상 하늘', { exact: true }).waitFor()
    await page.evaluate(() => window.allowCamera())
    await page.waitForFunction(() => window.pendingCamera.getTracks()[0].readyState === 'ended')
    assert.ok(await page.evaluate(() => document.querySelector('video').srcObject === window.testCamera))
    await page.evaluate(() => window.testCamera.getVideoTracks()[0].dispatchEvent(new Event('ended')))
    await page.getByText(/카메라 연결이 끊겨/).waitFor()
    assert.ok(await page.evaluate(() => document.querySelector('video').srcObject === null))
    await click('AR 관측')
    await page.getByText('가상 하늘', { exact: true }).waitFor()
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    await page.waitForFunction(() => window.testCamera.getTracks()[0].readyState === 'ended')
    await click('AR 관측')
    await page.getByText('가상 하늘', { exact: true }).waitFor()
    await page.evaluate(() =>
      window.dispatchEvent(
        new DeviceOrientationEvent('deviceorientationabsolute', {
          alpha: 270,
          beta: 90,
          gamma: 0,
          absolute: true,
        }),
      ),
    )
    // The sensor reports magnetic east. The dial shows the true bearing in Seoul.
    const east = wrap(90 + declination(seoul, new Date())).toFixed(1) + '°'
    assert.notEqual(east, '90.0°')
    await page.getByText(east, { exact: true }).waitFor({ state: 'attached' })
    await click('촬영한 사진 분석')
    await page.getByText(/별 후보 0개/).waitFor()
    assert.ok(await page.evaluate(() => window.testCamera.getVideoTracks()[0].readyState === 'ended'))
    await click('닫기')
    // The page itself is the last file of the offline copy.
    await until(() =>
      page.evaluate(() => caches.match('/index.html', { ignoreSearch: true }).then((found) => !!found)),
    )
    await ctx.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('canvas.sky').waitFor()
    await find('엥케', '엥케 혜성')
    // Deleting the device data reset the layers. The propagator now loads from the offline cache.
    await page.locator('.tools button').first().click()
    const stations = page.getByRole('switch', { name: 'ISS 및 우주 정거장 · CelesTrak' })
    assert.equal(await stations.getAttribute('aria-checked'), 'false')
    await stations.click()
    await click('닫기')
    await find('국제우주정거장', '국제우주정거장')
    await click('사진 분석')
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'blank.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      })
    await page.getByText(/별 후보 0개/).waitFor()
    await click('닫기')
    await click('3D 탐험')
    await page.locator('.viewport canvas').waitFor()
    console.log(name, 'passed including offline reload')
    await ctx.close()
  }
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
  server.httpServer.closeAllConnections()
  server.httpServer.close()
  api.stop()
}
