import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import apiClient, { sessionClient, slowApiClient } from '../client'
import { ADMIN_CSRF_COOKIE_NAME, CSRF_HEADER } from '../csrf'

// daodao-admin-ui#18／#20：請求不再從 localStorage 帶 Bearer；寫入請求帶 X-CSRF-Token（double-submit）。

let sent: InternalAxiosRequestConfig[] = []
const capture: AxiosAdapter = async (config) => {
  sent.push(config)
  return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
}

/** jsdom 的 document.cookie 會依 __Host- 前綴規則丟掉非 Secure 的 Cookie，這裡直接模擬讀到的字串 */
let cookieString = ''

/** Node 25 內建的 localStorage 會蓋掉 jsdom 的；用記憶體版確保測試可觀察 */
function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  }
}

describe('admin API client', () => {
  const clients = [apiClient, slowApiClient, sessionClient]
  const originalAdapters = clients.map((c) => c.defaults.adapter)

  beforeEach(() => {
    sent = []
    for (const c of clients) c.defaults.adapter = capture
    vi.stubGlobal('localStorage', memoryStorage())
    cookieString = `other=1; ${ADMIN_CSRF_COOKIE_NAME}=csrf-abc`
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => cookieString)
  })

  afterEach(() => {
    clients.forEach((c, i) => {
      c.defaults.adapter = originalAdapters[i]
    })
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('沒有 CSRF Cookie 時不送空的 X-CSRF-Token', async () => {
    cookieString = 'other=1'
    await apiClient.post('/daodao-server/api/v1/admin/users/1/status', {})
    expect(sent[0].headers.get(CSRF_HEADER)).toBeFalsy()
  })

  it.each([
    'post',
    'put',
    'patch',
    'delete',
  ] as const)('%s 帶上 CSRF Cookie 的值作為 X-CSRF-Token', async (method) => {
    await apiClient.request({ method, url: '/daodao-server/api/v1/admin/users/1/status' })
    expect(sent[0].headers.get(CSRF_HEADER)).toBe('csrf-abc')
  })

  it('打 ai-backend（/api/v1/admin）的寫入也帶 X-CSRF-Token', async () => {
    await slowApiClient.post('/api/v1/admin/playground/run', {})
    expect(sent[0].headers.get(CSRF_HEADER)).toBe('csrf-abc')
  })

  it('GET 不帶 X-CSRF-Token', async () => {
    await apiClient.get('/daodao-server/api/v1/admin/users')
    expect(sent[0].headers.get(CSRF_HEADER)).toBeFalsy()
  })

  it('localStorage 還有舊 token 時也不送 Authorization: Bearer（憑證只走 httpOnly Cookie）', async () => {
    localStorage.setItem('daodao_admin_token', 'legacy-jwt')
    await apiClient.post('/daodao-server/api/v1/admin/users/1/status', {})
    expect(sent[0].headers.get('Authorization')).toBeFalsy()
  })

  it('請求不寫入 localStorage', async () => {
    await apiClient.post('/daodao-server/api/v1/admin/users/1/status', {})
    await apiClient.get('/daodao-server/api/v1/auth/me')
    expect(localStorage.length).toBe(0)
  })

  it('同源請求帶 Cookie（withCredentials）', async () => {
    await apiClient.post('/daodao-server/api/v1/admin/users/1/status', {})
    expect(sent[0].withCredentials).toBe(true)
  })
})
