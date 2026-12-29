import { useEffect, useRef, useState } from 'react'
import { Camera, Upload, ScanSearch } from 'lucide-react'
import {
  stars,
  deep,
  regions,
  frame,
  groupName,
  target,
  type Target,
  type Site,
  degree,
} from '../../../packages/astronomy'
import { delta, rad } from '../../../packages/astronomy/geometry'
import { projectMatch, references, type Solution, type Point } from '../../../packages/plate-solving/solve'
export default function Photo({
  choose,
  save,
  capture,
  shot,
  calibrate,
}: {
  shot?: { site: Site; when: Date; aim?: { az: number; alt: number } }
  calibrate: (fov: number, offset: { az: number; alt: number }) => void
  capture?: File
  choose: (t: Target) => void
  save: (t: Target, photo: string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    worker = useRef<Worker | null>(null),
    current = useRef(0)
  const [offset, setOffset] = useState<{ az: number; alt: number; lens: number }>()
  const [zoom, setZoom] = useState(false)
  const [file, setFile] = useState<File>(),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false),
    [fov, setFov] = useState(''),
    [list, setList] = useState<Target[]>([])
  useEffect(() => {
    if (capture) process(capture)
    return () => {
      current.current++
      worker.current?.terminate()
    }
  }, [])
  async function process(input: File) {
    const generation = ++current.current
    worker.current?.terminate()
    setOffset(undefined)
    setFile(input)
    setZoom(false)
    setBusy(true)
    setList([])
    setStatus('사진에서 별을 찾고 있어요…')
    const fail = () => {
      setStatus('사진을 처리하지 못했습니다. JPG 또는 PNG로 다시 시도하세요.')
      setBusy(false)
    }
    try {
      const exif = await import('exifr')
      const meta = await exif.parse(input).catch(() => undefined)
      const bmp = await createImageBitmap(input)
      if (generation !== current.current) {
        bmp.close()
        return
      }
      const cv = canvas.current!,
        ctx = cv.getContext('2d')!,
        scale = Math.min(1, 1440 / Math.max(bmp.width, bmp.height))
      const w = (cv.width = Math.round(bmp.width * scale)),
        h = (cv.height = Math.round(bmp.height * scale))
      ctx.drawImage(bmp, 0, 0, w, h)
      bmp.close()
      const pixels = ctx.getImageData(0, 0, w, h).data
      const focal = Number(meta?.FocalLengthIn35mmFormat || meta?.FocalLengthIn35mmFilm)
      const field =
        Number(fov) ||
        (focal ? (2 * Math.atan((21.63 * Math.max(w, h)) / Math.hypot(w, h) / focal)) / rad : 0)
      const task = (worker.current = new Worker(new URL('./solver.worker.ts', import.meta.url), {
        type: 'module',
      }))
      task.onerror = fail
      task.onmessage = ({ data }: { data: { points: Point[]; solution: Solution | null } }) => {
        if (generation !== current.current) return
        task.terminate()
        setBusy(false)
        const { points, solution: s } = data
        if (!s) {
          ctx.strokeStyle = '#f1c274'
          ctx.lineWidth = 1.2
          for (const p of points) {
            ctx.beginPath()
            ctx.arc(p.x, p.y, 5, 0, 7)
            ctx.stroke()
          }
          setStatus(
            '별 후보 ' +
              points.length +
              '개 · 일치하는 배열을 확인하지 못했어요. 삼각대를 쓰고 밝은 별 10개 이상이 보이는 넓은 하늘을 담아 보세요. 화각도 확인해 주세요.',
          )
          return
        }
        const found = s.hits.map((hit) => stars.find((t) => t.id === hit.id)!)
        const groupSet = new Set(found.map(groupName))
        ctx.strokeStyle = '#a6cbffaf'
        ctx.lineWidth = 1.4
        for (const r of regions.filter((r) => groupSet.has(r.name)))
          for (const seg of r.lines!) {
            ctx.beginPath()
            let pen = false
            for (const p of seg) {
              const a = projectMatch(s, p, w, h)
              if (!a) {
                pen = false
                continue
              }
              if (pen) ctx.lineTo(a[0], a[1])
              else ctx.moveTo(a[0], a[1])
              pen = true
            }
            ctx.stroke()
          }
        const used: number[][] = []
        const mark = (x: number, y: number, t: Target, color: string) => {
          ctx.strokeStyle = ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(x, y, 6, 0, 7)
          ctx.stroke()
          const height = Math.max(14, Math.round(w / 51))
          ctx.font = 'bold ' + height + 'px "StarWeave Sans","Pretendard Variable",sans-serif'
          const len = ctx.measureText(t.name).width
          for (const [left, base] of [
            [x + 11, y - 6],
            [x - len - 12, y - 5],
            [x + 11, y + height + 2],
            [x - len - 12, y + height + 3],
          ]) {
            if (
              left < 1 ||
              left + len > w - 1 ||
              base < height ||
              base > h ||
              used.some(
                ([a, b, c]) => left < c + 10 && left + len > a - 10 && Math.abs(b - base) < height + 7,
              )
            )
              continue
            ctx.save()
            ctx.lineWidth = 4
            ctx.strokeStyle = '#020819d9'
            ctx.strokeText(t.name, left, base)
            ctx.fillText(t.name, left, base)
            ctx.restore()
            used.push([left, base, left + len])
            break
          }
        }
        s.hits.forEach(({ index }, i) => {
          const p = points[index]
          mark(p.x, p.y, found[i], '#76f6ff')
        })
        const shotInfo = input === capture ? shot : undefined
        const date = shotInfo?.when || meta?.DateTimeOriginal
        let sky,
          dir = ''
        if (
          date instanceof Date &&
          Number.isFinite(+date) &&
          (shotInfo ||
            (Number.isFinite(meta?.latitude) &&
              Math.abs(meta.latitude) <= 90 &&
              Number.isFinite(meta?.longitude) &&
              Math.abs(meta.longitude) <= 180))
        ) {
          sky = frame(
            date,
            shotInfo?.site || {
              name: 'EXIF',
              lat: meta.latitude,
              lon: meta.longitude,
              height: meta.GPSAltitude || 0,
            },
          )
          const center = sky.position(target('', '', '', '항성', s.ra, s.dec))
          if (shotInfo?.aim && s.hits.length >= 10 && s.rms < 0.15) {
            setOffset({
              az: delta(center.az - shotInfo.aim.az),
              alt: center.alt - shotInfo.aim.alt,
              lens: s.fov,
            })
          }
          dir = ' · 방위각 ' + degree(center.az) + ' 고도 ' + degree(center.alt) + ' (기기 시간대 기준)'
        }
        for (const t of [...deep, ...(sky?.bodies || [])]) {
          const a = projectMatch(s, t.vec, w, h)
          if (a && a[0] > 0 && a[0] < w && a[1] > 0 && a[1] < h) mark(a[0], a[1], t, '#ffcb78')
        }
        setStatus(
          '별 ' +
            s.hits.length +
            '개 일치 · RMS 각오차 ' +
            s.rms.toFixed(3) +
            '° · ' +
            (s.rms < 0.15 && s.hits.length >= 10 ? '높은 신뢰도' : '추가 확인 권장') +
            '\n적경 ' +
            degree(s.ra) +
            ' 적위 ' +
            degree(s.dec) +
            ' · 화각 ' +
            degree(s.fov) +
            dir +
            '\n' +
            [...groupSet].join(' · ') +
            '\n하늘색은 일치한 별, 노란색은 계산한 위치입니다.' +
            (!sky ? ' 촬영 시간이나 GPS가 없어 행성과 촬영 방향은 생략했습니다.' : ''),
        )
        setList(found)
      }
      task.postMessage({ pixels, width: w, height: h, fov: field, auto: !fov, catalog: references(stars) }, [
        pixels.buffer,
      ])
    } catch {
      fail()
    }
  }
  return (
    <>
      <div className="upload">
        <ScanSearch size={42} />
        <h3>밤하늘 사진에서 별 찾기</h3>
        <p>사진은 이 기기에서만 분석합니다.</p>
        <div className="row">
          {['사진 선택', '촬영'].map((text, i) => (
            <label key={text} className={i ? 'btn' : 'primary'}>
              {i ? <Camera /> : <Upload />}
              {text}
              <input
                type="file"
                hidden
                accept="image/*"
                capture={i ? 'environment' : undefined}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) process(f)
                  e.target.value = ''
                }}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="row">
        <label>긴 변 화각 (°)</label>
        <input
          type="number"
          style={{ width: 98 }}
          value={fov}
          placeholder="자동"
          min={10}
          max={100}
          onChange={(e) => setFov(e.target.value)}
        />
        {file && (
          <button className="text" disabled={busy} onClick={() => process(file)}>
            다시 분석
          </button>
        )}
      </div>
      <div className="photoFrame">
        <canvas
          className={zoom ? 'photo zoomed' : 'photo'}
          ref={canvas}
          hidden={!file}
          onClick={() => setZoom(!zoom)}
        />
      </div>
      {file && (
        <button className="text" onClick={() => setZoom(!zoom)}>
          {zoom ? '전체 사진' : '확대해서 보기'}
        </button>
      )}
      <p style={{ whiteSpace: 'pre-line' }}>{status}</p>
      {offset && (
        <>
          <p>
            선택한 관측지 기준으로 방향과 카메라 화각을 보정합니다. 기기 방향 센서가 상대 방위라면 다시
            기준별을 맞춰 주세요.
          </p>
          <button
            className="primary full"
            onClick={() => calibrate(offset.lens, { az: offset.az, alt: offset.alt })}
          >
            사진으로 AR 보정하고 관측하기
          </button>
        </>
      )}
      {list.length > 0 && (
        <>
          <button
            className="btn"
            onClick={() => save(list[0], canvas.current!.toDataURL('image/jpeg', 0.82))}
          >
            분석 사진을 도감에 저장
          </button>
          <div className="wrap">
            {list.map((t) => (
              <button className="btn" key={t.id} onClick={() => choose(t)}>
                {t.name}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
