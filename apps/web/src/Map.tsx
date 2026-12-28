import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createSky, type Options } from '../../../packages/sky-renderer/sky'
import { type View, clamp, delta, wrap, attitude } from '../../../packages/astronomy/geometry'
import { initialView, type Frame, type Target } from '../../../packages/astronomy'

export type Aim = Pick<View, 'az' | 'alt' | 'roll'>
type Props = {
  frame: Frame
  // The view of the camera, or undefined while the map is turned by hand.
  view?: View
  turn: React.Ref<React.Dispatch<React.SetStateAction<View>>>
  options: Options
  selected?: Target
  extra: Target[]
  ar: boolean
  low: boolean
  english: boolean
  onSelect: (t?: Target) => void
  video: React.RefObject<HTMLVideoElement | null>
}
export function Sky(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof createSky> | null>(null)
  // The view set by hand stays here, so a drag renders the map and the compass but not the whole app.
  const [manual, setManual] = useState<View>(() => initialView(p.frame))
  useImperativeHandle(p.turn, () => setManual, [])
  const view = p.view ?? manual
  const drag = useRef({
    x: 0,
    y: 0,
    span: 0,
    height: 1,
    moved: false,
    pts: new Map<number, { x: number; y: number }>(),
  })
  const last = useRef({ ...p, view })
  last.current = { ...p, view }
  function draw() {
    const p = last.current
    engine.current?.draw(p.frame, p.view, p.options, p.selected?.id || '', p.ar, p.low, p.extra, p.english)
  }
  useEffect(() => {
    let pending = 0
    const redraw = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(draw)
    }
    const ro = new ResizeObserver(redraw)
    ro.observe(ref.current!)
    document.fonts.addEventListener('loadingdone', redraw)
    // The first frame shows the interface. The sky takes longer to prepare, so it follows in the next one.
    let first = requestAnimationFrame(() => {
      first = requestAnimationFrame(() => {
        engine.current = createSky(ref.current!, back.current!, redraw)
        draw()
      })
    })
    return () => {
      ro.disconnect()
      document.fonts.removeEventListener('loadingdone', redraw)
      cancelAnimationFrame(first)
      cancelAnimationFrame(pending)
      engine.current = null
    }
  }, [])
  useEffect(draw, [view, p.frame, p.options, p.selected?.id, p.ar, p.low, p.extra, p.english])
  const d = drag.current
  function zoom(factor: number) {
    if (!p.ar) setManual((v) => ({ ...v, fov: clamp(v.fov * factor, 12, 101) }))
  }
  function span() {
    const [a, b] = [...d.pts.values()]
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  return (
    <>
      <video muted playsInline autoPlay ref={p.video} hidden={!p.ar} />
      <canvas className="backdrop" ref={back} hidden={p.ar} />
      <canvas
        aria-label="밤하늘 지도"
        className="sky"
        ref={ref}
        onWheel={(e) => zoom(Math.exp(e.deltaY * 0.001))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          d.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
          d.x = e.clientX
          d.y = e.clientY
          d.span = span()
          d.height = e.currentTarget.clientHeight
          d.moved = d.pts.size > 1
        }}
        onPointerMove={(e) => {
          if (!d.pts.has(e.pointerId) || p.ar) return
          const x = e.clientX,
            y = e.clientY,
            dx = x - d.x,
            dy = y - d.y
          if (!d.moved && Math.hypot(dx, dy) < 4) return
          d.pts.set(e.pointerId, { x, y })
          const s = span()
          if (s && d.span) zoom(d.span / s)
          else if (d.pts.size === 1)
            setManual((v) => {
              const u = v.fov / d.height
              return {
                ...v,
                az: wrap(v.az - (dx * u) / Math.max(0.25, Math.cos((v.alt * Math.PI) / 180))),
                alt: clamp(v.alt + dy * u, -89.99, 89.99),
              }
            })
          d.span = s
          d.x = x
          d.y = y
          d.moved = true
        }}
        onPointerCancel={() => d.pts.clear()}
        onPointerUp={(e) => {
          d.pts.delete(e.pointerId)
          if (!d.moved) p.onSelect(engine.current?.hit(e.clientX, e.clientY))
          const left = [...d.pts.values()][0]
          if (left) {
            d.x = left.x
            d.y = left.y
            d.span = 0
          }
        }}
      />
      <CompassDial az={view.az} alt={view.alt} english={p.english} />
    </>
  )
}
// Made once, because the dial turns with every move of the map.
const marks = (
  <>
    {Array.from({ length: 48 }, (_, k) => (
      <path
        key={k}
        transform={'rotate(' + k * 7.5 + ' 45 45)'}
        d={k % 3 ? 'M45 6v2' : 'M45 6v5'}
        stroke="#abc9ef99"
      />
    ))}
    {['N', 'E', 'S', 'W'].map((t, i) => (
      <text
        key={t}
        transform={'rotate(' + i * 90 + ' 45 45)'}
        x="45"
        y="22"
        textAnchor="middle"
        fill={i ? '#d4e1ff' : '#ff9491'}
        fontSize="10"
        fontWeight="700"
      >
        {t}
      </text>
    ))}
  </>
)
function CompassDial({ az, alt, english }: { az: number; alt: number; english: boolean }) {
  return (
    <div className="dial">
      <svg viewBox="0 0 90 90" aria-label="나침반">
        <circle cx="45" cy="45" r="42" stroke="#bed5ff50" fill="#07102380" />
        <g transform={'rotate(' + -az + ' 45 45)'}>{marks}</g>
        <path d="M45 28l-8 27 8-5 8 5z" fill="#75ecff" />
        <path d="M45 28v22l8 5z" fill="#539dff" />
      </svg>
      <div>
        <span>
          {english ? 'AZ' : '방위각'} <b>{az.toFixed(1)}°</b>
        </span>
        <span>
          {english ? 'ALT' : '고도'} <b>{alt.toFixed(1)}°</b>
        </span>
      </div>
    </div>
  )
}
export async function startAR(
  video: HTMLVideoElement,
  onAim: (a: Aim) => void,
  onError: (msg: string) => void,
  signal: AbortSignal,
  low = false,
  declination: () => number = () => 0,
) {
  const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: (absolute?: boolean) => Promise<string>
  }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    throw Error('HTTPS 카메라 연결이 필요합니다. 가상 하늘을 계속 이용할 수 있어요.')
  if (!orientation) throw Error('방향 센서가 없는 기기입니다. 가상 모드에서 화면을 드래그하세요.')
  if (orientation.requestPermission && (await orientation.requestPermission(true)) !== 'granted')
    throw Error('방향 센서 권한이 필요합니다.')
  if (signal.aborted) return
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
    audio: false,
  })
  // Permission prompts can finish after the user has already left AR.
  const release = () => {
    stream.getTracks().forEach((t) => t.stop())
    if (video.srcObject === stream) video.srcObject = null
  }
  if (signal.aborted) return release()
  signal.addEventListener('abort', release, { once: true })
  for (const track of stream.getVideoTracks()) {
    track.addEventListener('ended', () => onError('카메라 연결이 끊겨 가상 하늘로 돌아왔습니다.'), { signal })
  }
  video.srcObject = stream
  await video.play()
  if (signal.aborted) return
  let prev: Aim | undefined,
    last = 0,
    absolute = false
  function orient(e: DeviceOrientationEvent) {
    const heading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading
    if (e.alpha === null || e.beta === null || e.gamma === null) return
    if (e.absolute || (heading != null && heading >= 0)) absolute = true
    else if (absolute) return
    const now = performance.now()
    if (now - last < (low ? 32 : 15)) return
    last = now
    const next = attitude(
      heading != null && heading >= 0 ? -heading : e.alpha,
      e.beta,
      e.gamma,
      screen.orientation?.angle ?? Number(window.orientation || 0),
    )
    // Absolute headings point to magnetic north. The sky is computed for true north.
    if (absolute) next.az = wrap(next.az + declination())
    if (prev) {
      for (const k of ['az', 'alt', 'roll'] as const) next[k] = prev[k] + delta(next[k] - prev[k]) * 0.33
      next.az = wrap(next.az)
    }
    prev = next
    onAim(next)
  }
  window.addEventListener('deviceorientationabsolute', orient as EventListener, { signal })
  window.addEventListener('deviceorientation', orient, { signal })
  const timeout = setTimeout(() => {
    if (!prev) onError('방향 센서 신호가 없어 가상 하늘로 돌아왔습니다.')
    else if (!absolute) onError('relative')
  }, 3000)
  signal.addEventListener('abort', () => clearTimeout(timeout), { once: true })
}
