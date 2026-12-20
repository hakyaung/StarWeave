import sharp from 'sharp'
for (const size of [192, 512, 1024])
  await sharp({ create: { width: size, height: size, channels: 3, background: '#070f23' } })
    .composite([
      {
        input: await sharp('apps/web/public/logo.svg', { density: 3000 })
          .resize(Math.round(size * 0.69))
          .png()
          .toBuffer(),
      },
    ])
    .png()
    .toFile('apps/web/public/star' + size + '.png')
