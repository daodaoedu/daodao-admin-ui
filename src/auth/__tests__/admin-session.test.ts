import { describe, expect, it, vi } from 'vitest'
import { ADMIN_CSRF_COOKIE_NAME, readCsrfToken } from '@/api/csrf'
import { ensureAdminSession, LEGACY_TOKEN_KEY, loginWithPastedToken } from '../admin-session'

// daodao-admin-ui#18：admin JWT 不再放 localStorage。舊版留下的 token 要換成 server 發的
// httpOnly Cookie 後刪掉；已用 Google 登入（只有 f2e Cookie）的 admin 也要升級，不能被登出。

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
    removeItem: vi.fn((key: string) => void data.delete(key)),
    has: (key: string) => data.has(key),
  }
}

const httpError = (status: number) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status } })

describe('ensureAdminSession', () => {
  it('有舊的 localStorage token：用它換 Cookie，成功後刪除 localStorage', async () => {
    const storage = memoryStorage({ [LEGACY_TOKEN_KEY]: 'legacy-jwt' })
    const createSession = vi.fn().mockResolvedValue(undefined)

    const result = await ensureAdminSession({ storage, hasCsrfCookie: () => false, createSession })

    expect(result).toBe('migrated')
    expect(createSession).toHaveBeenCalledTimes(1)
    expect(createSession).toHaveBeenCalledWith('legacy-jwt')
    expect(storage.has(LEGACY_TOKEN_KEY)).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('舊 token 已失效（401）：刪掉它，改用既有 Cookie 嘗試建立 session', async () => {
    const storage = memoryStorage({ [LEGACY_TOKEN_KEY]: 'expired-jwt' })
    const createSession = vi
      .fn()
      .mockRejectedValueOnce(httpError(401))
      .mockResolvedValueOnce(undefined)

    const result = await ensureAdminSession({ storage, hasCsrfCookie: () => false, createSession })

    expect(result).toBe('established')
    expect(createSession.mock.calls).toEqual([['expired-jwt'], []])
    expect(storage.has(LEGACY_TOKEN_KEY)).toBe(false)
  })

  it('網路錯誤或 5xx：保留舊 token 下次再遷移，不把 admin 卡在登出狀態', async () => {
    const storage = memoryStorage({ [LEGACY_TOKEN_KEY]: 'legacy-jwt' })
    const createSession = vi.fn().mockRejectedValue(httpError(503))

    const result = await ensureAdminSession({ storage, hasCsrfCookie: () => false, createSession })

    expect(result).toBe('none')
    expect(storage.has(LEGACY_TOKEN_KEY)).toBe(true)
  })

  it('沒有舊 token、也沒有 CSRF Cookie（Google 登入後只有 f2e Cookie）：以 Cookie 建立 admin session', async () => {
    const storage = memoryStorage()
    const createSession = vi.fn().mockResolvedValue(undefined)

    const result = await ensureAdminSession({ storage, hasCsrfCookie: () => false, createSession })

    expect(result).toBe('established')
    expect(createSession).toHaveBeenCalledWith()
  })

  it('已有 admin session（CSRF Cookie 在）：不重複建立', async () => {
    const createSession = vi.fn()

    const result = await ensureAdminSession({
      storage: memoryStorage(),
      hasCsrfCookie: () => true,
      createSession,
    })

    expect(result).toBe('existing')
    expect(createSession).not.toHaveBeenCalled()
  })

  it('OAuth callback（renew）：即使已有 CSRF Cookie 也重新建立，換成這次登入的帳號', async () => {
    const createSession = vi.fn().mockResolvedValue(undefined)

    const result = await ensureAdminSession(
      { storage: memoryStorage(), hasCsrfCookie: () => true, createSession },
      { renew: true },
    )

    expect(result).toBe('established')
    expect(createSession).toHaveBeenCalledTimes(1)
  })

  it('沒登入（Cookie 建立回 401）：回 none，交給 /auth/me 決定導向', async () => {
    const createSession = vi.fn().mockRejectedValue(httpError(401))

    const result = await ensureAdminSession({
      storage: memoryStorage(),
      hasCsrfCookie: () => false,
      createSession,
    })

    expect(result).toBe('none')
  })
})

describe('loginWithPastedToken（本機 dev 貼 JWT 登入）', () => {
  it('把 token 以 Bearer 交給 server 換 Cookie，不寫 localStorage', async () => {
    const storage = memoryStorage()
    const createSession = vi.fn().mockResolvedValue(undefined)

    await loginWithPastedToken('  pasted-jwt  ', { storage, createSession })

    expect(createSession).toHaveBeenCalledWith('pasted-jwt')
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})

describe('readCsrfToken', () => {
  it('從 document.cookie 字串讀出 CSRF Cookie', () => {
    expect(readCsrfToken(`a=1; ${ADMIN_CSRF_COOKIE_NAME}=tok%2Dval; b=2`)).toBe('tok-val')
  })

  it('沒有時回 undefined', () => {
    expect(readCsrfToken('a=1; b=2')).toBeUndefined()
    expect(readCsrfToken('')).toBeUndefined()
  })
})
