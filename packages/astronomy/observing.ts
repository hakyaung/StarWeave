import { type Frame, frame, separation, type Target } from './index'
// Locate minima on a coarse grid before refining individual angular approaches.
export function closeApproaches(f: Frame) {
  const rows: { name: string; date: Date }[] = []
  const base = +f.date
  const samples = Array.from({ length: 91 }, (_, k) =>
    frame(new Date(base + k * 86400000), f.site).bodies.filter((t) => t.kind === '행성'),
  )
  for (let i = 0; i < 7; i++)
    for (let j = i + 1; j < 7; j++) {
      const distances = samples.map((s) => separation(s[i].vec, s[j].vec))
      for (let n = 1; n < 90; n++) {
        if (distances[n] > 4 || distances[n] > distances[n - 1] || distances[n] >= distances[n + 1]) continue
        const a = samples[n][i],
          b = samples[n][j]
        const instant = (day: number) => new Date(base + day * 86400000)
        const distance = (day: number) => {
          const t = frame(instant(day), f.site).bodies
          return separation(t.find((p) => p.id === a.id)!.vec, t.find((p) => p.id === b.id)!.vec)
        }
        let lo = n - 1,
          hi = n + 1
        for (let k = 0; k < 10; k++) {
          const x = (lo * 2 + hi) / 3,
            y = (lo + 2 * hi) / 3
          if (distance(x) > distance(y)) lo = x
          else hi = y
        }
        const day = (lo + hi) / 2
        rows.push({
          name: a.name + ' · ' + b.name + ' 근접 ' + distance(day).toFixed(1) + '°',
          date: instant(day),
        })
      }
    }
  return rows.sort((a, b) => +a.date - +b.date).slice(0, 3)
}
export function evolution(t: Target) {
  if (t.kind !== '항성' && t.kind !== '태양') return ''
  return '태양과 비슷한 질량의 별은 중심의 수소가 고갈되면 적색거성을 거쳐 백색왜성을 남깁니다. 더 무거운 별은 초신성 폭발 뒤 중성자별이나 블랙홀이 될 수 있어요. 개별 별의 미래는 질량과 동반성에 따라 달라집니다.'
}
