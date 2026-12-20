import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
const base = 'https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern/'
const src = await (await fetch(base + 'index.json')).json()
const art = src.constellations.filter((t) => t.image).map((t) => ({ id: t.id.split(' ').pop(), ...t.image }))
mkdirSync('apps/web/public/illustrations', { recursive: true })
writeFileSync('packages/sky-renderer/anchors.json', JSON.stringify(art))
const queue = art.slice()
while (queue.length) {
  await Promise.all(
    queue.splice(0, 5).map(async (row) => {
      if (!/^illustrations\/[a-z0-9_-]+\.png$/i.test(row.file)) throw Error(row.file)
      const dest = 'apps/web/public/' + row.file
      if (existsSync(dest)) return
      const r = await fetch(base + row.file, { signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw Error(row.file + ' ' + r.status)
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.readUInt32BE(0) !== 0x89504e47) throw Error(row.file)
      writeFileSync(dest, buf)
    }),
  )
}
console.log(art.length, 'illustrations')
