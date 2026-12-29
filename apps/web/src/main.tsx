import { Component, useState, useEffect, useMemo, useRef, lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import {
  Search,
  Settings2,
  MapPin,
  ChevronDown,
  Clock3,
  X,
  Layers,
  Plus,
  Minus,
  LocateFixed,
  Moon,
  Sun,
  ScanLine,
  Orbit,
  BookOpen,
  CloudMoon,
  Camera,
  ChevronRight,
  Navigation,
  Bookmark,
  BookmarkCheck,
  Box,
  Pause,
  Globe2,
  ScanEye,
} from 'lucide-react'
import '@fontsource-variable/pretendard/dynamic-subset.css'
import './theme.css'
import {
  frame,
  seoul,
  initialView,
  stars,
  groups,
  deep,
  blackHole,
  earth,
  degree,
  direction,
  clock,
  monthDay,
  transit,
  type Target,
  type Site,
} from '../../../packages/astronomy'
import { declination } from '../../../packages/astronomy/magnetic'
import { delta, wrap, clamp, verticalField } from '../../../packages/astronomy/geometry'
import { flags, type Options } from '../../../packages/sky-renderer/sky'
import { Sky, startAR, type Aim, type Hand } from './Map'
import { Item, Detail, Icon, Tonight, Journal, nameOf, type Weather } from './Panels'
import { records, writeRecords, useStored, type Entry } from './storage'
const Explorer = lazy(() => import('./Explorer'))
const Photo = lazy(() => import('./Photo'))
const Account = lazy(() => import('./Account'))
// Comet ephemerides and the SGP4 propagator load after the first frame or when their layer is shown.
type Tracks = typeof import('../../../packages/astronomy/tracks')
type Orbits = {
  tle: string
  satellites: (typeof import('../../../packages/astronomy/satellites'))['satellites']
}
const pages = {
  search: '천체 검색',
  layers: '지도 레이어',
  settings: '관측 설정',
  time: '시간 여행',
  location: '관측 위치',
  photo: '사진 분석',
  today: '오늘의 밤하늘',
  book: '나의 도감',
  detail: '천체 정보',
  account: '내 계정',
}
type Page = keyof typeof pages
const labels: Record<keyof Options, string> = {
  lines: '별자리 연결선',
  names: '별자리 이름',
  art: '별자리 일러스트',
  symbols: '황도 12궁 기호',
  stars: '항성',
  starNames: '항성 이름',
  planets: '행성 및 태양',
  moon: '달과 위상',
  galaxy: '은하수',
  nebula: '성운',
  clusters: '성단과 성군',
  galaxies: '은하와 블랙홀',
  grid: '천구 좌표선',
  ecliptic: '황도',
  horizon: '지평선과 방위',
  meteor: '주요 유성우의 극대기 복사점',
  sat: 'ISS 및 우주 정거장 · CelesTrak',
  comet: '핼리와 엥케 혜성 · 2024~2031',
}
const cities = [
  seoul,
  { name: '부산광역시', lat: 35.18, lon: 129.075, height: 0 },
  { name: '제주시', lat: 33.499, lon: 126.531, height: 0 },
  { name: '평창군', lat: 37.37, lon: 128.39, height: 0 },
  { name: '런던', lat: 51.51, lon: -0.13, height: 0 },
  { name: '시드니', lat: -33.86, lon: 151.21, height: 0 },
]
function Switch({ label, on, toggle }: { label: string; on: boolean; toggle: () => void }) {
  return (
    <button className="switch" role="switch" aria-checked={on} onClick={toggle}>
      {label}
      <i />
    </button>
  )
}
// The parts of the app load when they are opened. That fails without a connection, or when a page is
// still open after a new version has replaced its files. The map stays as it is.
class Guard extends Component<{ close: () => void; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    const { close, children } = this.props
    if (!this.state.failed) return children
    return (
      <div className="shade" onClick={close}>
        <aside role="alertdialog" className="sheetIn" onClick={(e) => e.stopPropagation()}>
          <div className="title">
            <h2>화면을 열지 못했습니다</h2>
          </div>
          <p>인터넷 연결이 끊겼거나 새 버전이 나왔을 수 있습니다. 새로고침한 뒤 다시 열어 보세요.</p>
          <div className="row">
            <button className="btn grow" onClick={close}>
              닫기
            </button>
            <button className="primary grow" onClick={() => location.reload()}>
              새로고침
            </button>
          </div>
        </aside>
      </div>
    )
  }
}
const dateInput = (date: Date) =>
  new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const nav = [
  ['sky', '하늘 관측', ScanEye],
  ['photo', '사진 분석', ScanLine],
  ['3d', '3D 탐험', Orbit],
  ['today', '오늘의 하늘', CloudMoon],
  ['book', '나의 도감', BookOpen],
] as const
function App() {
  const [site, setSite] = useStored<Site>('site', seoul),
    [opts, setOpts] = useStored<Options>('layers', flags),
    [low, setLow] = useStored('low', false),
    [english, setEnglish] = useStored('english', false)
  const [night, setNight] = useState(false),
    [time, setTime] = useState(() => Date.now()),
    [rate, setRate] = useState(1),
    [active, setActive] = useState<Target>(),
    [panel, setPanel] = useState<Page>(),
    [explore, setExplore] = useState<Target>()
  const [weather, setWeather] = useState<Weather>(),
    [tracks, setTracks] = useState<Tracks>(),
    [orbits, setOrbits] = useState<Orbits>(),
    [note, setNote] = useState(''),
    [q, setQ] = useState(''),
    [entries, setEntries] = useState<Entry[]>([]),
    [marks, setMarks] = useStored<string[]>('marks', [])
  const [capture, setCapture] = useState<File>()
  const shot = useRef<{ site: Site; when: Date; aim?: Aim }>(undefined)
  const [lens, setLens] = useState([0, 0, 1])
  const [ar, setAR] = useState(false),
    [busy, setBusy] = useState(false),
    [aim, setAim] = useState<Aim>(),
    [bias, setBias] = useState({ az: 0, alt: 0 }),
    [cameraFov, setCameraFov] = useStored('lens', 67)
  const video = useRef<HTMLVideoElement>(null),
    session = useRef<AbortController>(undefined),
    message = useRef<ReturnType<typeof setTimeout>>(undefined)
  const f = useMemo(() => frame(new Date(time), site), [site, time])
  const magnetic = useMemo(() => declination(site, new Date()), [site])
  const north = useRef(magnetic)
  north.current = magnetic
  // The map keeps the view that is set by hand. The app only changes it.
  const hand = useRef<Hand>(null)
  const setManual: Hand['turn'] = (v) => hand.current?.turn(v)
  const view = useMemo(
    () =>
      ar && aim
        ? {
            ...aim,
            az: wrap(aim.az + bias.az),
            alt: clamp(aim.alt + bias.alt, -90, 90),
            fov: verticalField(cameraFov, lens[0], lens[1], lens[2]),
          }
        : undefined,
    [ar, aim, bias, cameraFov, lens],
  )
  const extra = useMemo(
    () => [
      ...(opts.meteor && tracks ? tracks.showers : []),
      ...(opts.comet && tracks ? tracks.cometList(f.date) : []),
      ...(opts.sat && orbits ? orbits.satellites(f, orbits.tle) : []),
    ],
    [opts, f, tracks, orbits],
  )
  const all = useMemo(
    () => [
      ...f.bodies,
      earth,
      ...groups,
      ...stars.slice(0, 80),
      ...deep,
      blackHole,
      ...(tracks ? [...tracks.showers, ...tracks.cometList(f.date)] : []),
      ...extra.filter((t) => t.kind === '위성'),
      ...stars.slice(80),
    ],
    [f, extra, tracks],
  )
  const selected = active ? (all.find((b) => b.id === active.id) ?? active) : undefined
  const pos = selected && f.position(selected)
  const notify = (msg: string) => {
    clearTimeout(message.current)
    setNote(msg)
    message.current = setTimeout(() => setNote(''), 4500)
  }
  function close() {
    setPanel(undefined)
    setCapture(undefined)
  }
  function snapshot() {
    const v = video.current
    if (!v?.videoWidth) {
      notify('카메라가 준비되면 다시 시도하세요.')
      return
    }
    shot.current = { site, when: new Date(), aim }
    const cv = document.createElement('canvas')
    cv.width = v.videoWidth
    cv.height = v.videoHeight
    cv.getContext('2d')!.drawImage(v, 0, 0)
    cv.toBlob(
      (blob) => {
        if (blob) {
          stop()
          setCapture(new File([blob], 'sky.jpg', { type: 'image/jpeg' }))
          setPanel('photo')
        }
      },
      'image/jpeg',
      0.97,
    )
  }
  function open(p: Page) {
    if (p === 'search') setQ('')
    if (p === 'photo') {
      stop()
      setCapture(undefined)
    }
    setPanel(p)
  }
  function stop() {
    session.current?.abort()
    session.current = undefined
    setAR(false)
    setAim(undefined)
    setBusy(false)
  }
  async function start(offset = { az: 0, alt: 0 }) {
    if (session.current) {
      stop()
      return
    }
    const controller = new AbortController()
    session.current = controller
    setBusy(true)
    try {
      await startAR(
        video.current!,
        setAim,
        (err) => {
          if (err === 'relative') notify('상대 방향 센서입니다. 기준별을 선택해 정렬하세요.')
          else {
            stop()
            notify(err)
          }
        },
        controller.signal,
        low,
        () => north.current,
      )
      if (controller.signal.aborted) return
      setBusy(false)
      setAR(true)
      setBias(offset)
      setRate(1)
      setTime(Date.now())
    } catch (e) {
      if (controller.signal.aborted) return
      stop()
      notify(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : '카메라 권한과 후면 카메라를 확인하세요. 가상 모드를 유지합니다.',
      )
    }
  }
  function changeSite(s: Site) {
    setWeather(undefined)
    setSite(s)
    setManual(initialView(frame(f.date, s)))
    close()
  }
  async function gps() {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000 })
      changeSite({
        name: '현재 위치',
        lat: coords.latitude,
        lon: coords.longitude,
        height: coords.altitude ?? 0,
      })
    } catch {
      notify('위치 권한을 확인하거나 도시를 직접 선택하세요.')
    }
  }
  async function loadWeather() {
    try {
      const url =
        'https://api.open-meteo.com/v1/forecast?latitude=' +
        site.lat.toFixed(2) +
        '&longitude=' +
        site.lon.toFixed(2) +
        '&current=temperature_2m,cloud_cover'
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
      if (!r.ok) throw Error()
      const w = (await r.json()).current
      if (!Number.isFinite(w?.temperature_2m)) throw Error()
      setWeather(w)
    } catch {
      notify('날씨 자료를 불러오지 못했습니다.')
    }
  }
  function travel(d: Date) {
    if (!Number.isFinite(+d) || d.getFullYear() < 1800 || d.getFullYear() > 2200) {
      notify('1800년부터 2200년 사이로 선택하세요.')
      return
    }
    if (session.current) stop()
    setTime(+d)
    setRate(0)
    close()
  }
  function show3d(t: Target) {
    if (session.current) stop()
    setExplore(t)
    close()
  }
  function choose(t: Target) {
    close()
    setExplore(undefined)
    if (t.id === 'Earth') {
      show3d(t)
      return
    }
    const b = all.find((o) => o.id === t.id) ?? t
    setActive(b)
    const p = f.position(b)
    if (!ar) setManual((v) => ({ ...v, ...p, roll: 0, fov: clamp(v.fov, 33, 68) }))
    if (b.kind === '별자리') setOpts({ ...opts, lines: true, names: true })
    if (b.kind === '항성' && !opts.stars) setOpts({ ...opts, stars: true })
    if (b.kind === '유성우') setOpts({ ...opts, meteor: true })
    if (b.kind === '혜성') setOpts({ ...opts, comet: true })
  }
  function details(t: Target) {
    setActive(t)
    open('detail')
  }
  function bookmark(t: Target) {
    setMarks(marks.includes(t.id) ? marks.filter((id) => id !== t.id) : [...marks, t.id])
  }
  async function update(entries: Entry[]) {
    try {
      await writeRecords(entries)
      setEntries(entries)
      return true
    } catch {
      notify('기기 저장 공간을 확인하세요.')
      return false
    }
  }
  async function save(t: Target, note: string, photo?: string) {
    if (
      await update([
        { id: t.id, when: photo ? Date.now() : time, place: photo ? '사진 분석' : site.name, note, photo },
        ...entries,
      ])
    )
      notify('나의 도감에 저장했습니다.')
  }
  useEffect(() => {
    records()
      .then(setEntries)
      .catch(() => notify('이 기기에서 도감 저장소를 열지 못했습니다.'))
    import('../../../packages/astronomy/tracks')
      .then(setTracks)
      .catch(() => notify('혜성과 유성우 자료를 불러오지 못했습니다.'))
    const hide = () => {
      if (document.hidden) stop()
    }
    const v = video.current!
    const resize = () => setLens([v.videoWidth, v.videoHeight, innerWidth / innerHeight])
    v.addEventListener('resize', resize)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    return () => {
      session.current?.abort()
      v.removeEventListener('resize', resize)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
    }
  }, [])
  useEffect(() => {
    if (!opts.sat || orbits) return
    let live = true
    Promise.all([
      fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle', {
        signal: AbortSignal.timeout(10000),
      }).then((r) => r.text()),
      import('../../../packages/astronomy/satellites'),
    ])
      .then(([tle, { satellites }]) => {
        if (!live) return
        if (!tle.includes('1 25544')) throw Error()
        setOrbits({ tle, satellites })
        if (!satellites(f, tle).length) notify('선택한 날짜에 맞는 최근 궤도 자료가 없습니다.')
      })
      .catch(() => {
        if (live) notify('위성 궤도 자료를 가져오지 못했습니다.')
      })
    return () => {
      live = false
    }
  }, [opts.sat])
  useEffect(() => {
    if (!rate) return
    // In five seconds the sky moves less than a pixel. Only satellites are faster.
    const step = rate !== 1 ? 120 : opts.sat ? 1000 : 5000
    let last = Date.now()
    const tick = () => {
      const now = Date.now()
      if (rate !== 1)
        setTime((old) => clamp(old + (now - last) * rate, Date.UTC(1800, 0, 1), Date.UTC(2200, 11, 31)))
      // Calculating all positions again would hold up a drag.
      else if (!hand.current?.dragging()) setTime(now)
      last = now
      timer = setTimeout(tick, step - (now % step))
    }
    let timer = setTimeout(tick, step - (last % step))
    return () => clearTimeout(timer)
  }, [rate, opts.sat])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (panel) close()
        else if (explore) setExplore(undefined)
        else if (active) setActive(undefined)
        else if (ar) stop()
      }
      if ((e.target as Element)?.matches('input,textarea,select') || explore || panel) return
      if (e.key === '/') {
        e.preventDefault()
        open('search')
      }
      if (e.key.startsWith('Arrow') && !ar)
        setManual((v) => ({
          ...v,
          az: wrap(v.az + (e.key === 'ArrowRight' ? 4 : e.key === 'ArrowLeft' ? -4 : 0)),
          alt: clamp(v.alt + (e.key === 'ArrowUp' ? 4 : e.key === 'ArrowDown' ? -4 : 0), -90, 90),
        }))
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [panel, explore, active, ar])
  const search = useMemo(() => {
    const clean = (a: string) => a.toLowerCase().replace(/\s/g, '')
    const term = clean(q.trim())
    if (!term)
      return [
        f.bodies.find((t) => t.id === 'Saturn')!,
        stars[0],
        groups.find((t) => t.id === 'Ori')!,
        f.bodies.find((t) => t.id === 'Jupiter')!,
        ...deep.filter((t) => ['M31', 'M42', 'M45'].includes(t.id)),
        ...stars.slice(1, 6),
      ]
    return all
      .filter((t) => clean([t.name, t.en, t.id, t.kind, t.code].join('|')).includes(term))
      .slice(0, 100)
  }, [q, all])
  const rise = useMemo(
    () =>
      selected && pos && pos.alt < 0 && !['위성', '혜성'].includes(selected.kind) && selected.id !== 'Earth'
        ? transit(selected, f)[0]
        : undefined,
    [selected?.id, pos && pos.alt < 0, site, Math.floor(time / 60000)],
  )
  function zoom(k: number) {
    setManual((v) => ({ ...v, fov: clamp(v.fov * k, 12, 101) }))
  }
  const align = () => {
    if (aim && pos) {
      setBias({ az: delta(pos.az - aim.az), alt: pos.alt - aim.alt })
      close()
      notify('기준 천체에 맞춰 보정했습니다.')
    }
  }
  return (
    <main className={night ? 'night' : ''}>
      <Sky
        frame={f}
        view={view}
        options={opts}
        selected={selected}
        ar={ar}
        low={low}
        extra={extra}
        english={english}
        hand={hand}
        onSelect={setActive}
        video={video}
      />
      <header>
        <div className="brand">
          <img src="/logo.svg" alt="" />
          StarWeave
        </div>
        <div className="context">
          <button onClick={() => open('location')}>
            <MapPin />
            {site.name}
            <ChevronDown />
          </button>
          <button onClick={() => open('time')}>
            <Clock3 />
            {clock(f.date)}
            <ChevronDown />
          </button>
          {weather && (
            <button onClick={() => open('today')}>
              <CloudMoon />
              {weather.temperature_2m}°
            </button>
          )}
        </div>
        <div className="grow" />
        <button className="search" aria-label="천체 검색" onClick={() => open('search')}>
          <Search />
          <span>천체 검색</span>
          <kbd>/</kbd>
        </button>
        <button className="round" title="관측 설정" onClick={() => open('settings')}>
          <Settings2 />
        </button>
      </header>
      <button className="live" onClick={() => (ar ? stop() : open('time'))}>
        <i className={rate === 1 ? '' : 'orange'} />
        {ar
          ? 'AR · 계산 위치 ×'
          : rate === 1
            ? '실시간'
            : '시간 여행 · ' + monthDay(f.date) + ' ' + rate + '×'}
      </button>
      <div className="rail tools">
        <button title="지도 레이어" onClick={() => open('layers')}>
          <Layers />
        </button>
        <button
          title="별자리 연결선"
          className={opts.lines ? 'active' : ''}
          onClick={() => setOpts({ ...opts, lines: !opts.lines })}
        >
          <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="m4 6 7 4 8-6-2 13-10 3 4-10" />
            {[
              [4, 6],
              [11, 10],
              [19, 4],
              [17, 17],
              [7, 20],
            ].map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="2" fill="#162542" />
            ))}
          </svg>
        </button>
        <button title="적색 야간 모드" className={night ? 'active' : ''} onClick={() => setNight(!night)}>
          {night ? <Sun /> : <Moon />}
        </button>
      </div>
      <div className="rail controls">
        {ar && (
          <button title="촬영한 사진 분석" onClick={snapshot}>
            <ScanLine />
          </button>
        )}
        {!ar && (
          <>
            <button title="확대" onClick={() => zoom(0.82)}>
              <Plus />
            </button>
            <button title="축소" onClick={() => zoom(1.22)}>
              <Minus />
            </button>
          </>
        )}
        <button
          title={ar ? '방향 보정' : '시점 초기화'}
          onClick={() => (ar ? open('settings') : selected ? choose(selected) : setManual(initialView(f)))}
        >
          <LocateFixed />
        </button>
      </div>
      {(!selected || ar) && <div className="reticle" />}
      <button className={'camera ' + (ar ? 'active' : '')} onClick={() => start()}>
        {ar ? <Globe2 /> : <Camera />}
        {busy ? '연결 중' : ar ? '가상 하늘' : 'AR 관측'}
      </button>
      {selected && pos && selected.id !== 'Earth' && !panel && !explore && (
        <section className="selection sheetIn">
          <button className="mainTarget" onClick={() => details(selected)}>
            <Icon t={selected} />
            <div>
              <strong>{nameOf(selected, english)}</strong>
              <small>
                {selected.kind} · {direction(pos.az)} {degree(pos.az)} · 고도 {degree(pos.alt)}
              </small>
            </div>
          </button>
          <button title="즐겨찾기" className="plain" onClick={() => bookmark(selected)}>
            {marks.includes(selected.id) ? <BookmarkCheck /> : <Bookmark />}
          </button>
          {ar && (
            <button className="plain" title="카메라 종료" onClick={stop}>
              <Globe2 />
            </button>
          )}
          <button title="선택 해제" className="plain" onClick={() => setActive(undefined)}>
            <X />
          </button>
          {pos.alt < 0 && (
            <small className="full">
              지평선 아래 {rise ? ' · 다음 출몰 ' + monthDay(rise) + ' ' + clock(rise) : ''}
            </small>
          )}
          {view && (
            <button className="guide" onClick={align}>
              <Navigation
                style={{
                  transform:
                    'rotate(' +
                    ((Math.atan2(delta(pos.az - view.az), pos.alt - view.alt) * 180) / Math.PI - 45) +
                    'deg)',
                }}
              />
              {delta(pos.az - view.az) > 0 ? '오른쪽' : '왼쪽'} {degree(Math.abs(delta(pos.az - view.az)))} ·{' '}
              {pos.alt > view.alt ? '위' : '아래'} {degree(Math.abs(pos.alt - view.alt))} · 중앙 정렬
            </button>
          )}
          <div className="row full">
            <button className="btn grow" onClick={() => details(selected)}>
              상세 정보
              <ChevronRight />
            </button>
            {!['혜성', '유성우', '위성'].includes(selected.kind) && (
              <button className="primary grow" onClick={() => show3d(selected)}>
                <Box />
                3D 탐험
              </button>
            )}
          </div>
        </section>
      )}
      <nav>
        {nav.map(([key, label, I]) => (
          <button
            key={key}
            className={(panel || 'sky') === key ? 'active' : ''}
            onClick={() => {
              if (key === 'sky') {
                close()
                setActive(undefined)
              } else if (key === '3d')
                show3d(
                  selected && !['혜성', '유성우', '위성'].includes(selected.kind)
                    ? selected
                    : f.bodies.find((t) => t.id === 'Saturn')!,
                )
              else open(key)
            }}
          >
            <I />
            {label}
          </button>
        ))}
      </nav>
      <Guard
        key={explore ? '3d' : panel}
        close={() => {
          close()
          setExplore(undefined)
        }}
      >
        <Suspense fallback={<div className="toast">불러오는 중…</div>}>
          {explore && (
            <Explorer
              t={explore}
              f={f}
              low={low}
              choose={setExplore}
              details={() => details(explore)}
              onClose={() => {
                setExplore(undefined)
                if (active?.id === 'Earth') setActive(undefined)
              }}
            />
          )}
          {panel && (
            <div className="shade" onClick={close}>
              <aside
                role="dialog"
                aria-label={pages[panel]}
                className="sheetIn"
                key={panel}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="title">
                  <h2>{pages[panel]}</h2>
                  <button className="round" title="닫기" onClick={close}>
                    <X />
                  </button>
                </div>
                {panel === 'search' && (
                  <>
                    <input
                      aria-label="검색어"
                      value={q}
                      autoFocus
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="천체, 별자리, 카탈로그 번호 검색"
                    />
                    <h3>{q ? '검색 결과' : '추천 천체'}</h3>
                    {!search.length && <p>검색 결과가 없습니다. 다른 이름으로 검색해 보세요.</p>}
                    {search.map((t) => (
                      <Item key={t.id} t={t} f={f} en={english} choose={choose} />
                    ))}
                  </>
                )}
                {panel === 'layers' && (
                  <>
                    {(Object.keys(labels) as (keyof Options)[]).map((k) => (
                      <Switch
                        key={k}
                        label={labels[k]}
                        on={opts[k]}
                        toggle={() => setOpts({ ...opts, [k]: !opts[k] })}
                      />
                    ))}
                    <button className="btn full" onClick={() => setOpts(flags)}>
                      기본값 복원
                    </button>
                  </>
                )}
                {panel === 'location' && (
                  <>
                    <button className="primary full" onClick={gps}>
                      <LocateFixed /> 현재 위치 사용
                    </button>
                    <p>위치는 이 기기에서 계산에 사용합니다. 처음에는 서울을 기준으로 표시합니다.</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        const data = new FormData(e.currentTarget)
                        changeSite({
                          name: '지정 위치',
                          lat: Number(data.get('lat')),
                          lon: Number(data.get('lon')),
                          height: Number(data.get('height')),
                        })
                      }}
                    >
                      <div className="row">
                        {(['lat', 'lon', 'height'] as const).map((k, i) => (
                          <label key={k}>
                            {['위도', '경도', '고도 (m)'][i]}
                            <input
                              name={k}
                              type="number"
                              step="any"
                              min={[-90, -180, -500][i]}
                              max={[90, 180, 9000][i]}
                              defaultValue={site[k]}
                              required
                            />
                          </label>
                        ))}
                      </div>
                      <button className="btn full">좌표 적용</button>
                    </form>
                    {cities.map((s) => (
                      <button className="item" key={s.name} onClick={() => changeSite(s)}>
                        <MapPin />
                        {s.name}
                      </button>
                    ))}
                  </>
                )}
                {panel === 'time' && (
                  <>
                    <p>기기 시간대 · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
                    <input
                      aria-label="관측 시간"
                      type="datetime-local"
                      min="1800-01-01T00:00"
                      max="2200-12-31T23:59"
                      defaultValue={dateInput(f.date)}
                      onChange={(e) => {
                        const d = new Date(e.target.value)
                        if (d.getFullYear() >= 1800 && d.getFullYear() <= 2200) {
                          if (ar) stop()
                          setRate(0)
                          setTime(+d)
                        }
                      }}
                    />
                    <h2>
                      {monthDay(f.date)} {clock(f.date)}
                    </h2>
                    <div className="tabs">
                      {[-3600, -60, 0, 60, 3600].map((n) => (
                        <button
                          className={rate === n ? 'active' : ''}
                          key={n}
                          onClick={() => {
                            if (ar) stop()
                            setRate(n)
                          }}
                        >
                          {n === 0 ? <Pause /> : n + '×'}
                        </button>
                      ))}
                    </div>
                    <button className="btn full" onClick={close}>
                      지도에서 보기
                    </button>
                    <button
                      className="primary full"
                      onClick={() => {
                        setRate(1)
                        setTime(Date.now())
                        close()
                      }}
                    >
                      실시간으로 돌아가기
                    </button>
                  </>
                )}
                {panel === 'settings' && (
                  <>
                    <Switch label="적색 야간 모드" on={night} toggle={() => setNight(!night)} />
                    <Switch label="배터리 절약 · 30 FPS 제한" on={low} toggle={() => setLow(!low)} />
                    <Switch
                      label="영문 천체 이름 · English labels"
                      on={english}
                      toggle={() => setEnglish(!english)}
                    />
                    <button className="item" onClick={() => open('location')}>
                      <MapPin />
                      관측 위치
                      <span className="grow" />
                      {site.name}
                      <ChevronRight />
                    </button>
                    <button className="item" onClick={() => open('account')}>
                      내 계정 및 기기 데이터
                      <ChevronRight />
                    </button>
                    <h3>AR 카메라</h3>
                    <p>
                      카메라 긴 변 화각 {cameraFov}° {view && ' · 화면 세로 ' + degree(view.fov)}
                    </p>
                    <input
                      type="range"
                      min="10"
                      max="105"
                      step=".25"
                      value={cameraFov}
                      onChange={(e) => setCameraFov(Number(e.target.value))}
                    />
                    <p>
                      화면에 표시한 천체는 예측 위치입니다. 검색으로 기준별을 선택하고 실제 별을 화면 중앙에
                      맞춘 뒤 정렬하세요.
                    </p>
                    <p>
                      나침반 방위에는 이 관측지의 자기 편각 {magnetic < 0 ? '서편' : '동편'}{' '}
                      {degree(Math.abs(magnetic))}(WMM2025)를 반영해 진북 기준으로 표시합니다.
                    </p>
                    {ar && selected && (
                      <button className="primary full" onClick={align}>
                        {selected.name}에 맞춰 정렬
                      </button>
                    )}
                    <button
                      className="btn full"
                      onClick={() => {
                        setBias({ az: 0, alt: 0 })
                        setCameraFov(67)
                        notify('보정값을 초기화했습니다.')
                      }}
                    >
                      방향 및 화각 초기화
                    </button>
                    <h3>데이터 안내</h3>
                    <p>
                      별과 별자리는 J2000 카탈로그, 행성은 관측지 기준 계산값입니다. 지형과 배경의 미세한
                      별빛은 연출입니다. AR에서 태양을 직접 보지 마세요.
                    </p>
                    <p>
                      Solar System Scope · D3-Celestial · Stellarium / Johan Meuris · HYG 4.1 · NASA JPL ·
                      NOAA WMM · Astronomy Engine · Open-Meteo
                    </p>
                    <a href="/credits.txt" target="_blank" rel="noreferrer">
                      출처 및 라이선스 ↗
                    </a>
                  </>
                )}
                {panel === 'today' && (
                  <Tonight
                    f={f}
                    choose={choose}
                    weather={weather}
                    loadWeather={loadWeather}
                    time={travel}
                    notify={notify}
                  />
                )}
                {panel === 'account' && (
                  <Account
                    clear={async () => {
                      if (await update([])) {
                        setMarks([])
                        setSite(seoul)
                        setManual(initialView(frame(f.date, seoul)))
                        setOpts(flags)
                        setWeather(undefined)
                        setActive(undefined)
                        setCapture(undefined)
                        notify('기기 관측 데이터를 삭제했습니다.')
                      }
                    }}
                  />
                )}
                {panel === 'photo' && (
                  <Photo
                    capture={capture}
                    shot={capture ? shot.current : undefined}
                    calibrate={(fov, offset) => {
                      setCameraFov(fov)
                      close()
                      start(offset)
                    }}
                    choose={choose}
                    save={(t, photo) => save(t, '사진 분석 결과', photo)}
                  />
                )}
                {panel === 'book' && (
                  <Journal all={all} marks={marks} entries={entries} f={f} choose={choose} update={update} />
                )}
                {panel === 'detail' && selected && (
                  <Detail
                    t={selected}
                    f={f}
                    explore={() => show3d(selected)}
                    choose={choose}
                    saved={marks.includes(selected.id)}
                    bookmark={() => bookmark(selected)}
                    add={(note) => save(selected, note)}
                    signIn={() => open('account')}
                  />
                )}
              </aside>
            </div>
          )}
        </Suspense>
      </Guard>
      {note && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
// The offline copy is over a hundred files. It waits until the visitor had some time with the map.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator)
  window.addEventListener('load', () =>
    setTimeout(async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js')
        await registration.update()
        const { installing, waiting, active } = registration
        ;(installing ?? waiting ?? active)?.postMessage('save')
      } catch (error) {
        console.warn(error)
      }
    }, 6000),
  )
