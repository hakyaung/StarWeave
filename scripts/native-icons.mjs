import sharp from 'sharp'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
const logo = 'apps/web/public/star1024.png'
for (const base of ['apps/mobile/android/app/src/main/res', 'apps/mobile/ios/App/App/Assets.xcassets']) {
  for (const f of readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || !/(ic_launcher.*|AppIcon.*|splash.*)\.png/i.test(f.name)) continue
    const path = join(f.parentPath, f.name)
    const { width, height } = await sharp(path).metadata()
    const size = Math.round(
      Math.min(width, height) * (/splash/i.test(f.name) ? 0.32 : f.name.includes('foreground') ? 0.83 : 1),
    )
    const icon = await sharp(logo).resize(size).png().toBuffer()
    await sharp({ create: { width, height, channels: 3, background: '#070f23' } })
      .composite([{ input: icon }])
      .removeAlpha()
      .png()
      .toFile(path)
  }
}
