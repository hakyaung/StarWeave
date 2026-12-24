import { spawnSync } from 'node:child_process'
// Builds the website into the native projects. The address of the API is fixed at build time.
// The Android emulator reaches the API on this PC at 10.0.2.2.
const emulator = process.argv.includes('--emulator')
const address = emulator ? 'http://10.0.2.2:' + (process.env.PORT || 4488) : process.env.VITE_API_URL
if (!emulator && !address?.startsWith('https://')) {
  console.error('.env의 VITE_API_URL에 배포한 서버의 https:// 주소를 넣고 다시 실행하세요.')
  console.error('배포 전에 에뮬레이터에서 시험하려면 npm run mobile:emulator를 실행하세요.')
  process.exit(1)
}
const env = { ...process.env, VITE_API_URL: new URL(address).origin }
for (const command of ['npm run build', 'npm -w apps/mobile run sync', 'node scripts/verify-mobile.mjs'])
  if (spawnSync(command, { env, shell: true, stdio: 'inherit' }).status !== 0) process.exit(1)
console.log('앱이 사용할 서버:', env.VITE_API_URL)
