import { readFileSync as read, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import plist from 'plist'
import sharp from 'sharp'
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
const text = (path) => read(path, 'utf8')
const json = (path) => JSON.parse(text(path))
const ios = 'apps/mobile/ios/App/'
const android = 'apps/mobile/android/app/src/main/'
const iosConfig = json(ios + 'App/capacitor.config.json')
const plugins = json(android + 'assets/capacitor.plugins.json')
const swift = text(ios + 'CapApp-SPM/Package.swift')
for (const id of ['Geolocation', 'LocalNotifications']) {
  assert.ok(
    plugins.some((p) => p.classpath.endsWith('.' + id + 'Plugin')),
    id,
  )
  assert.ok(iosConfig.packageClassList.includes(id + 'Plugin'), id)
  assert.ok(swift.includes('.product(name: "Capacitor' + id + '"'), id)
}
const manifest = text(android + 'AndroidManifest.xml')
for (const name of ['CAMERA', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) {
  assert.ok(manifest.includes('android.permission.' + name + '"'), name)
}
const info = plist.parse(text(ios + 'App/Info.plist'))
for (const key of [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSLocationWhenInUseUsageDescription',
  'NSMotionUsageDescription',
]) {
  assert.ok(info[key]?.trim(), key)
}
const project = text(ios + 'App.xcodeproj/project.pbxproj')
const ids = [...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1])
assert.deepEqual(ids, [iosConfig.appId, iosConfig.appId])
assert.equal(info.CFBundleDisplayName, iosConfig.appName)
assert.equal(info.CFBundleIdentifier, '$(PRODUCT_BUNDLE_IDENTIFIER)')
assert.ok(project.includes('public in Resources') && project.includes('SceneDelegate.swift in Sources'))
const scene = info.UIApplicationSceneManifest.UISceneConfigurations.UIWindowSceneSessionRoleApplication[0]
assert.equal(scene.UISceneStoryboardFile, info.UIMainStoryboardFile)
assert.equal(scene.UISceneDelegateClassName, '$(PRODUCT_MODULE_NAME).SceneDelegate')
const storyboard = (name) => text(ios + 'App/Base.lproj/' + name + '.storyboard')
assert.ok(storyboard(info.UIMainStoryboardFile).includes('customClass="CAPBridgeViewController"'))
assert.ok(storyboard(info.UILaunchStoryboardName).includes('image="Splash"'))
for (const folder of ['AppIcon.appiconset', 'Splash.imageset']) {
  const dir = ios + 'App/Assets.xcassets/' + folder + '/'
  const { images } = json(dir + 'Contents.json')
  assert.ok(images.length)
  for (const { filename } of images) {
    const meta = await sharp(dir + filename).metadata()
    assert.equal(meta.format, 'png')
    if (folder === 'AppIcon.appiconset') {
      assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [1024, 1024, false])
    }
  }
}
console.log('Verified native plugin registration, permissions, iOS app identity, storyboards and images')
