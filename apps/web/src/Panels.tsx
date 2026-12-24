import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Bookmark,
  BookmarkCheck,
  Box,
  ChevronRight,
  Star,
  Share2,
  Trash2,
  Plus,
  Bell,
  CalendarDays,
  Navigation,
  CloudMoon,
} from 'lucide-react'
import {
  type Target,
  type Frame,
  groupName,
  stars,
  physical,
  degree,
  clock,
  direction,
  distance,
  forecast,
  transit,
  monthDay,
  eclipseDates,
} from '../../../packages/astronomy'
import { type Entry } from './storage'
import { Capacitor } from '@capacitor/core'
import { stellar } from '../../../packages/astronomy/stellar'
import { localGuide, temperature } from '../../../packages/astronomy/guide'
import SkyPhotos from './SkyPhotos'
import { call, type ApiError } from './api'
import { closeApproaches, evolution } from '../../../packages/astronomy/observing'
export const nameOf = (t: Target, en = false) => (en ? t.en || t.id : t.name)
export function Icon({ t }: { t: Target }) {
  return physical[t.id] ? (
    <span className="orb" style={{ backgroundImage: 'url(/maps/' + t.id + '.webp)' }} />
  ) : (
    <span className="objectIcon">
      {t.kind === '별자리' ? '✧' : t.kind === '항성' ? '✦' : t.kind === '은하' ? '◎' : '◌'}
    </span>
  )
}
export function Item({
  t,
  f,
  choose,
  en = false,
}: {
  t: Target
  f: Frame
  choose: (t: Target) => void
  en?: boolean
}) {
  const { az, alt } = f.position(t)
  return (
    <button className="item" onClick={() => choose(t)}>
      <Icon t={t} />
      <span className="grow">
        <strong>{nameOf(t, en)}</strong>
        <small>
          {t.kind} · {t.en || t.id}
        </small>
      </span>
      {t.id !== 'Earth' && (
        <small className={alt > 0 ? 'bright' : ''}>
          {alt > 0 ? direction(az) : '지평선 아래'} {degree(alt)}
        </small>
      )}
      <ChevronRight size={16} />
    </button>
  )
}
export function Detail({
  t,
  f,
  explore,
  choose,
  add,
  saved,
  bookmark,
  signIn,
}: {
  t: Target
  f: Frame
  explore: () => void
  choose: (t: Target) => void
  add: (note: string) => void
  saved: boolean
  bookmark: () => void
  signIn: () => void
}) {
  const [online, setOnline] = useState(false)
  const [note, setNote] = useState(''),
    [question, ask] = useState(''),
    [answer, setAnswer] = useState(''),
    [level, setLevel] = useState('입문'),
    [signedOut, setSignedOut] = useState(false),
    [busy, setBusy] = useState(false)
  const reply = useRef<HTMLDivElement>(null)
  // The answer comes below the button, which is often at the end of a phone screen.
  useEffect(() => {
    if (answer && !busy) reply.current?.scrollIntoView({ block: 'nearest' })
  }, [answer, busy])
  const { az, alt } = f.position(t)
  const data = physical[t.id],
    earth = t.id === 'Earth'
  const stable = t.kind !== '위성' && t.kind !== '혜성' && !earth
  const times = useMemo(() => (stable ? transit(t, f) : []), [t.id, f.site, Math.floor(+f.date / 60000)])
  const light = t.ly ? t.ly.toFixed(2) + '년' : t.km ? (t.km / 299792.458 / 60).toFixed(2) + '분' : ''
  const fact =
    data?.[6] ||
    (t.kind === '별자리'
      ? '하늘에서 가까이 보이는 별들도 실제로는 서로 다른 거리에 있을 수 있어요.'
      : t.kind === '유성우'
        ? '극대기 부근의 대표 복사점입니다. 시기에 따라 위치가 달라져요.'
        : '')
  const items = [
    ['분류', t.kind],
    ['카탈로그', data ? '' : t.id + ' ' + (t.code || '')],
    ['소속 별자리', !earth && t.kind !== '별자리' && groupName(t)],
    ['거리', distance(t)],
    ['빛의 이동 시간', light],
    ['겉보기 등급', t.mag?.toFixed(2)],
    ['절대 등급', t.absMag],
    ['분광형', t.spect],
    ['추정 나이', t.id === 'Sun' ? '약 46억 년' : stellar[t.id]?.age],
    ['항성 지름', stellar[t.id] && '태양의 ' + stellar[t.id].ratio + '배'],
    ['항성 질량', stellar[t.id]?.mass],
    [t.kind === '항성' ? '색지수 기반 추정 온도' : '평균 온도', temperature(t)],
    ['밝은 면', t.phase != null && Math.round(t.phase * 100) + '%'],
    ['방위각', !earth && direction(az) + ' ' + degree(az)],
    ['고도', !earth && degree(alt)],
    ['적경 · 적위 (J2000)', !earth && degree(t.ra) + ' / ' + degree(t.dec)],
    [
      '다음 출몰',
      stable && times.map((d) => (d ? monthDay(d) + ' ' + clock(d) : '48시간 내 없음')).join(' / '),
    ],
    [
      '관측 조건',
      !earth &&
        (alt < 0
          ? '지평선 아래'
          : t.id === 'Sun'
            ? '직접 관측 금지'
            : t.mag != null
              ? t.mag < 2
                ? '밝음 · 육안 후보'
                : t.mag < 6
                  ? '어두운 하늘 권장'
                  : '광학 장비 권장'
              : ''),
    ],
    ['지름', data && data[1].toLocaleString() + ' km'],
    ['반지름', data && (data[1] / 2).toLocaleString() + ' km'],
    ['질량', data && data[2] + ' × 10²⁴ kg'],
    ['자전 주기', data && Math.abs(data[3]) + '시간' + (data[3] < 0 ? ' (역행)' : '')],
    ['공전 주기', data && data[4] ? data[4] + '일' : ''],
    ['주요 성분', data?.[5]],
  ].filter((x) => x[1] || x[1] === 0)
  async function guide() {
    const local = localGuide(t, f, question, level)
    if (!online) {
      setAnswer(local)
      return
    }
    setBusy(true)
    setSignedOut(false)
    try {
      const { answer } = await call('guide', {
        id: t.id,
        name: t.name,
        facts: items.filter(([k]) => !['고도', '방위각', '다음 출몰'].includes(String(k))),
        level,
        question,
      })
      setAnswer(answer)
    } catch (e) {
      const { message, status } = e as ApiError
      setSignedOut(status === 401)
      setAnswer(message + '\n\n기기 해설 · ' + local)
    } finally {
      setBusy(false)
    }
  }
  const groupStars = t.kind === '별자리' ? stars.filter((s) => s.group === t.id).slice(0, 8) : []
  return (
    <>
      <div className="feature">
        <Icon t={t} />
        <div className="grow">
          <h2>{t.name}</h2>
          <p>
            {t.en || t.id} · {t.kind}
          </p>
        </div>
        <button className="round" title="즐겨찾기" onClick={bookmark}>
          {saved ? <BookmarkCheck /> : <Bookmark />}
        </button>
      </div>
      {fact && <p>{fact}</p>}
      <div className="row">
        {!['위성', '유성우', '혜성'].includes(t.kind) && (
          <button className="primary grow" onClick={explore}>
            <Box /> 3D 탐험
          </button>
        )}
        {!earth && (
          <button className="btn grow" onClick={() => choose(t)}>
            <Navigation /> 하늘에서 찾기
          </button>
        )}
      </div>
      <dl>
        {items.map(([k, v]) => (
          <div key={String(k)}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {groupStars.map((s) => (
        <Item key={s.id} t={s} f={f} choose={choose} />
      ))}
      <p className="muted">
        {f.date.toLocaleString('ko-KR')} ·{' '}
        {t.kind === '위성'
          ? 'CelesTrak / SGP4'
          : t.kind === '혜성'
            ? 'JPL Horizons · 지구 중심 보간'
            : t.kind === '유성우'
              ? 'IMO 2026'
              : data
                ? 'NASA · Astronomy Engine'
                : 'D3-Celestial · HYG 4.1'}
      </p>
      {stellar[t.id] && (
        <a href={'https://arxiv.org/abs/' + stellar[t.id].source} target="_blank" rel="noreferrer">
          항성 물리량 논문 ↗
        </a>
      )}
      {t.kind === '항성' || t.kind === '태양' ? (
        <>
          <h3>항성의 진화</h3>
          <p>{evolution(t)}</p>
        </>
      ) : null}
      {!data && stable && t.kind !== '유성우' && <SkyPhotos t={t} />}
      <h3>관측 일지</h3>
      <textarea
        placeholder="관측한 모습과 느낌을 기록하세요"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1500}
      />
      <button
        className="btn full"
        onClick={() => {
          add(note)
          setNote('')
        }}
      >
        <Plus /> 현재 관측 저장
      </button>
      <h3>천문 가이드</h3>
      <div className="tabs">
        <button
          className={!online ? 'active' : ''}
          onClick={() => {
            setOnline(false)
            setAnswer('')
          }}
        >
          기기 해설
        </button>
        <button
          className={online ? 'active' : ''}
          onClick={() => {
            setOnline(true)
            setAnswer('')
          }}
        >
          AI 가이드
        </button>
      </div>
      <select value={level} onChange={(e) => setLevel(e.target.value)}>
        {['입문', '일반', '전문가'].map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
      <p className="muted">
        {online
          ? '로그인한 계정에서 사용할 수 있습니다. 질문과 천체 정보가 설정한 AI 서버로 전송되며 위치와 사진은 보내지 않습니다.'
          : '기기에 있는 자료에서 거리, 방향, 온도와 특징을 찾아 설명합니다.'}
      </p>
      <textarea
        placeholder="이 천체에 대해 질문하세요"
        value={question}
        maxLength={400}
        onChange={(e) => ask(e.target.value)}
      />
      <button className="btn full" disabled={!question.trim() || busy} onClick={guide}>
        {busy ? '확인 중…' : online ? '질문 보내기' : '기기에서 확인'}
      </button>
      <div className="reply" ref={reply}>
        <p>{answer}</p>
        {online && signedOut && (
          <button className="primary full" onClick={signIn}>
            로그인하기
          </button>
        )}
      </div>
    </>
  )
}
export type Weather = { temperature_2m: number; cloud_cover: number }
export function Tonight({
  f,
  choose,
  weather,
  loadWeather,
  time,
  notify,
}: {
  f: Frame
  choose: (t: Target) => void
  weather?: Weather
  loadWeather: () => void
  time: (d: Date) => void
  notify: (m: string) => void
}) {
  const stats = useMemo(() => forecast(f), [f.site, Math.floor(+f.date / 60000)])
  const events = useMemo(
    () => [...eclipseDates(f.date, f.site), ...closeApproaches(f)].sort((a, b) => +a.date - +b.date),
    [f.site, Math.floor(+f.date / 86400000)],
  )
  const moon = f.bodies.find((b) => b.id === 'Moon')!
  const [limit, setLimit] = useState(8)
  const [darkness, setDarkness] = useState('')
  async function alarm(date: Date, title: string) {
    if (+date < Date.now()) {
      notify('미래의 이벤트만 등록할 수 있습니다.')
      return
    }
    if (Capacitor.isNativePlatform()) {
      try {
        const { LocalNotifications: n } = await import('@capacitor/local-notifications')
        if ((await n.requestPermissions()).display !== 'granted') throw Error()
        await n.schedule({
          notifications: [
            {
              id: Math.floor(+date / 60000),
              title,
              body: 'StarWeave에서 하늘을 확인하세요.',
              schedule: { at: date },
            },
          ],
        })
        notify('기기에 알림을 등록했습니다.')
      } catch {
        notify('알림 권한을 확인하세요.')
      }
      return
    }
    const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace('.000', '')
    const data = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StarWeave//KO',
      'BEGIN:VEVENT',
      'UID:' + date.getTime() + '@starweave',
      'DTSTAMP:' + fmt(Date.now()),
      'DTSTART:' + fmt(+date),
      'DTEND:' + fmt(+date + 3600000),
      'SUMMARY:' + title,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT15M',
      'DESCRIPTION:' + title,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n')
    const a = document.createElement('a')
    a.download = 'StarWeave.ics'
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  }
  return (
    <>
      <p>
        {f.site.name} · {monthDay(f.date)} · 기기 시간대 기준
      </p>
      <div className="feature">
        <Icon t={moon} />
        <div>
          <small>달의 밝은 면 {Math.round(moon.phase! * 100)}%</small>
          <h2>{stats.ideal ? clock(stats.ideal) + ' 관측 추천' : '어두운 하늘이 부족해요'}</h2>
        </div>
      </div>
      <p>
        해가 지평선 아래 18°보다 낮은 시간대에 밝은 천체가 고도 15° 위에 가장 많이 모이는 시각입니다. 구름과
        광공해는 계산에서 제외됩니다.
      </p>
      <dl>
        {[
          ['일몰', stats.sunset],
          ['천문박명 종료', stats.dark],
          ['천문박명 시작', stats.light],
          ['일출', stats.sunrise],
        ].map(([k, d]) => (
          <div key={String(k)}>
            <dt>{String(k)}</dt>
            <dd>{d ? monthDay(d as Date) + ' ' + clock(d as Date) : '—'}</dd>
          </div>
        ))}
      </dl>
      {weather ? (
        <p>
          현재 {weather.temperature_2m}°C · 구름 {weather.cloud_cover}% · Open-Meteo
        </p>
      ) : (
        <button className="btn full" onClick={loadWeather}>
          <CloudMoon /> 위치를 Open-Meteo에 보내 날씨 확인
        </button>
      )}
      <h3>관측지 광공해</h3>
      <select value={darkness} onChange={(e) => setDarkness(e.target.value)}>
        <option value="">육안으로 본 상태를 선택하세요</option>
        <option value="low">은하수의 띠와 어두운 틈이 뚜렷함</option>
        <option value="mid">은하수가 희미하고 지평선이 밝음</option>
        <option value="high">밤하늘이 밝고 밝은 별만 보임</option>
      </select>
      {darkness && (
        <p>
          자가 평가 · 광공해 {darkness === 'low' ? '낮음' : darkness === 'mid' ? '보통' : '높음'}.{' '}
          {darkness === 'high'
            ? '달이나 밝은 행성을 먼저 찾아보세요.'
            : '조명이 직접 비치지 않는 곳에서 관측하세요.'}{' '}
          달빛과 구름, 계절도 영향을 줍니다.
        </p>
      )}
      <h3>다가오는 천문 현상</h3>
      <p>
        행성 근접은 향후 90일 중 두 행성이 4° 이내로 가까워지는 시각입니다. 낮이나 지평선 아래일 수 있어요.
      </p>
      {events.map((ev) => (
        <div className="row" key={ev.name}>
          <button className="item grow" onClick={() => time(ev.date)}>
            <CalendarDays />
            <span>
              {ev.name}
              <small>{ev.date.toLocaleString('ko-KR')}</small>
            </span>
          </button>
          <button className="round" title="캘린더 알림" onClick={() => alarm(ev.date, ev.name)}>
            <Bell />
          </button>
        </div>
      ))}
      <h3>밤하늘 관측 후보</h3>
      {stats.list.slice(0, limit).map(({ t, date, alt }) => (
        <button className="item" key={t.id} onClick={() => choose(t)}>
          <Icon t={t} />
          <span className="grow">
            {t.name}
            <small>{t.kind}</small>
          </span>
          <small>
            {clock(date)} · 최고 {Math.round(alt)}°
          </small>
          <ChevronRight />
        </button>
      ))}
      {stats.list.length > limit && (
        <button className="btn full" onClick={() => setLimit(limit + 12)}>
          더 보기
        </button>
      )}
    </>
  )
}
export function Journal({
  entries,
  all,
  marks,
  f,
  choose,
  update,
}: {
  entries: Entry[]
  all: Target[]
  marks: string[]
  f: Frame
  choose: (t: Target) => void
  update: (next: Entry[]) => void
}) {
  const unique = new Set(entries.map((e) => e.id))
  const find = (id: string) => all.find((t) => t.id === id)
  const seen = new Set(
    entries
      .map((e) => find(e.id))
      .filter(Boolean)
      .map((t) => (t!.kind === '별자리' ? t!.name : groupName(t!)))
      .filter(Boolean),
  )
  const [message, setMessage] = useState('')
  async function share(entry: Entry) {
    const text = [
      find(entry.id)?.name || entry.id,
      new Date(entry.when).toLocaleString('ko-KR'),
      entry.note,
    ].join('\n')
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setMessage('관측 내용을 복사했습니다.')
      }
    } catch {
      setMessage('공유가 취소되었습니다.')
    }
  }
  return (
    <>
      <div className="feature">
        <Star />
        <div>
          <h2>{unique.size}개 천체 관측</h2>
          <small>
            관측한 별자리 {seen.size} / 88 ·{' '}
            {unique.size >= 10 ? '별빛 탐험가' : unique.size ? '첫 관측 배지' : '첫 관측에 도전하세요'}
          </small>
        </div>
      </div>
      <h3>즐겨찾기</h3>
      {!marks.length && <p>천체를 누르고 북마크를 선택하면 여기에 모입니다.</p>}
      {marks
        .map(find)
        .filter(Boolean)
        .map((t) => (
          <Item key={t!.id} t={t!} f={f} choose={choose} />
        ))}
      <h3>관측 기록</h3>
      {!entries.length && <p>천체 상세 화면에서 관측 일지를 작성하거나 분석한 사진을 저장해 보세요.</p>}
      <small>{message}</small>
      {entries.map((e, i) => (
        <article key={i}>
          <div className="row">
            <strong className="grow">{find(e.id)?.name || e.id}</strong>
            <button className="round" title="공유" onClick={() => share(e)}>
              <Share2 />
            </button>
            <button
              className="round"
              title="기록 삭제"
              onClick={() => {
                if (confirm('이 기록을 삭제할까요?')) update(entries.filter((_, j) => j !== i))
              }}
            >
              <Trash2 />
            </button>
          </div>
          <small>
            {new Date(e.when).toLocaleString('ko-KR')} · {e.place}
          </small>
          <p>{e.note}</p>
          {e.photo && <img src={e.photo} alt="관측 사진" />}
        </article>
      ))}
    </>
  )
}
