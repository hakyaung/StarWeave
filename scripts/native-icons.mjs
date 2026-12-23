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
    if (f.name === 'ic_launcher.png' || f.name === 'ic_launcher_round.png') {
      const radius = f.name.includes('round') ? 48 : 22
      const mask = Buffer.from(
        `<svg width="${width}" height="${height}" viewBox="0 0 100 100"><rect x="2" y="2" width="96" height="96" rx="${radius}" fill="white"/></svg>`,
      )
      await sharp(icon)
        .ensureAlpha()
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toFile(path)
      continue
    }
    await sharp({ create: { width, height, channels: 3, background: '#070f23' } })
      .composite([{ input: icon }])
      .removeAlpha()
      .png()
      .toFile(path)
  }
}
