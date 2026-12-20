import { readFileSync as read, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
for (const dir of ['apps/mobile/android/app/src/main/assets', 'apps/mobile/ios/App/App']) {
  const files = readdirSync('apps/web/dist', { recursive: true, withFileTypes: true }).filter((f) =>
    f.isFile(),
  )
  for (const f of files) {
    const path = f.parentPath.replaceAll('\\', '/').replace('apps/web/dist', '') + '/' + f.name
    assert.ok(read(dir + '/public' + path).equals(read('apps/web/dist' + path)), dir + ' ' + path)
  }
  assert.equal(JSON.parse(read(dir + '/capacitor.config.json')).appId, 'app.starweave.sky')
  console.log(dir, files.length, 'verified web assets')
}
for (const id of ['Geolocation', 'LocalNotifications']) {
  assert.ok(read('apps/mobile/android/app/src/main/assets/capacitor.plugins.json', 'utf8').includes(id))
  assert.ok(read('apps/mobile/ios/App/CapApp-SPM/Package.swift', 'utf8').includes(id))
}
for (const [file, permissions] of Object.entries({
  'apps/mobile/ios/App/App/Info.plist': [
    'NSCameraUsageDescription',
    'NSLocationWhenInUseUsageDescription',
    'NSMotionUsageDescription',
  ],
  'apps/mobile/android/app/src/main/AndroidManifest.xml': [
    'android.permission.CAMERA',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
  ],
})) {
  const text = read(file, 'utf8')
  for (const name of permissions) assert.ok(text.includes(name))
}
console.log('Native plugin declarations and permission keys verified')
