import { useState, useEffect } from 'react'
const base = import.meta.env.VITE_API_URL || ''
async function call(action: string, data: unknown = {}) {
  const res = await fetch(base + '/api/' + action, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.headers.get('Content-Type')?.includes('application/json'))
    throw Error('계정 서버에 연결할 수 없습니다.')
  const result = await res.json()
  if (!res.ok) throw Error(result.error)
  return result
}
export default function Account({ clear }: { clear: () => void }) {
  const [user, setUser] = useState(''),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(action: string, data?: unknown) {
    setBusy(true)
    setMsg('')
    try {
      const r = await call(action, data)
      setUser(r.user || '')
      if (action === 'delete') {
        clear()
        setMsg('계정을 삭제했습니다.')
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '서버에 연결할 수 없습니다.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    submit('me')
  }, [])
  return (
    <>
      <p>
        회원 정보는 계정 서버에, 사진과 관측 기록은 이 기기에만 저장됩니다. 공용 기기에서는 사용 후 기록을
        삭제하세요.
      </p>
      {user ? (
        <>
          <h3>{user}</h3>
          <button className="btn full" onClick={() => submit('logout')}>
            로그아웃
          </button>
          <button
            className="btn full"
            onClick={() => {
              if (confirm('계정과 이 기기의 관측 기록을 삭제할까요?')) submit('delete')
            }}
          >
            계정 및 기기 데이터 삭제
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit(
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'login',
              Object.fromEntries(new FormData(e.currentTarget)),
            )
          }}
        >
          <input
            name="user"
            placeholder="아이디 (영문, 숫자, 밑줄 3~32자)"
            required
            pattern="[A-Za-z0-9_]{3,32}"
            autoComplete="username"
          />
          <input
            name="password"
            type="password"
            minLength={12}
            maxLength={128}
            required
            autoComplete="current-password"
            placeholder="비밀번호 (12자 이상)"
          />
          <div className="row">
            <button className="primary grow" value="login" disabled={busy}>
              로그인
            </button>
            <button className="btn grow" value="signup" disabled={busy}>
              가입하기
            </button>
          </div>
        </form>
      )}
      <p role="status">{msg}</p>
      <button
        className="btn full"
        onClick={() => {
          if (confirm('위치, 관측 사진, 일지와 즐겨찾기를 이 기기에서 삭제할까요?')) clear()
        }}
      >
        기기 관측 데이터 삭제
      </button>
    </>
  )
}
