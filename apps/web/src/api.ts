import { Capacitor } from '@capacitor/core'

// The website is served from the same host as its API and signs in with a cookie that scripts cannot
// read. The app's pages come from the device itself, so it names the server and keeps a token instead.
const native = Capacitor.isNativePlatform()
const server = (native && import.meta.env.VITE_API_URL) || ''

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message)
  }
}

export async function call(action: string, data: unknown = {}) {
  const token = native && localStorage.getItem('session')
  const response = await fetch(server + '/api/' + action, {
    method: 'POST',
    credentials: native ? 'omit' : 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(data),
  }).catch(() => undefined)
  if (!response) throw new ApiError('서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.')
  const result = await response.json().catch(() => undefined)
  if (!response.ok || !result)
    throw new ApiError(result?.error || '서버가 요청을 처리하지 못했습니다.', response.status)
  if (result.token) localStorage.setItem('session', result.token)
  else if (action === 'logout' || action === 'delete') localStorage.removeItem('session')
  return result
}
