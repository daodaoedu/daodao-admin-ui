import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { authLogout, createAdminSession, getAuthMe, logoutAdminSession } from '@/api/admin'
import { readCsrfToken } from '@/api/csrf'
import type { AuthMeData } from '@/api/types'
import { USE_PREVIEW_MOCK } from '@/config'
import { ensureAdminSession, loginWithPastedToken } from './admin-session'
import { isAdminRole } from './roles'

const sessionDeps = () => ({
  storage: localStorage,
  hasCsrfCookie: () => !!readCsrfToken(),
  createSession: (bearer?: string) => createAdminSession(bearer),
})

export interface AdminInfo {
  userId: string
  nickname: string | null
  email: string | null
  photoUrl: string | null
  roles: string[]
  permissions: string[]
}

/** refreshSession 的結果：callback 頁依此決定導向或顯示哪個錯誤 */
export type SessionResult = 'ok' | 'not_admin' | 'error'

interface AuthContextValue {
  isAuthenticated: boolean
  isLoading: boolean
  adminInfo: AdminInfo | null
  login: (token: string) => Promise<boolean>
  /** 確保 admin session Cookie 存在後向 /auth/me 確認身分（renew：OAuth callback 重新換發） */
  refreshSession: (options?: { renew?: boolean }) => Promise<SessionResult>
  loginWithGoogle: () => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** /auth/me 的結果轉成管理員資訊；臨時帳號或非管理員回 null */
export function toAdminSession(data: AuthMeData): AdminInfo | null {
  const { user, isTemporary } = data
  if (isTemporary || !isAdminRole(user.roles)) return null
  return {
    userId: user.id,
    nickname: user.nickname ?? user.name,
    email: user.email,
    photoUrl: user.photo_url,
    roles: user.roles,
    permissions: user.permissions,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [adminInfo, setAdminInfo] = useState<AdminInfo | null>(null)

  const refreshSession = useCallback(
    async (options?: { renew?: boolean }): Promise<SessionResult> => {
      // 舊 localStorage token 遷移成 httpOnly Cookie、或以 Google 登入後的 Cookie 建立 admin session（#18）
      await ensureAdminSession(sessionDeps(), options)
      try {
        const res = await getAuthMe()
        const session = toAdminSession(res.data.data)
        if (!session) {
          setAdminInfo(null)
          return 'not_admin'
        }
        setAdminInfo(session)
        return 'ok'
      } catch {
        setAdminInfo(null)
        return 'error'
      }
    },
    [],
  )

  useEffect(() => {
    // 預覽模式不打 /auth/me：後端可達時會回 401，且預覽本來就不需要登入狀態
    if (USE_PREVIEW_MOCK) {
      setIsLoading(false)
      return
    }
    refreshSession().finally(() => setIsLoading(false))
  }, [refreshSession])

  // 貼上 JWT 登入只在本機 dev build 提供（見 LoginPage，#49）
  const login = useCallback(
    async (token: string): Promise<boolean> => {
      try {
        await loginWithPastedToken(token, sessionDeps())
      } catch {
        return false
      }
      return (await refreshSession()) === 'ok'
    },
    [refreshSession],
  )

  const loginWithGoogle = useCallback(() => {
    window.location.href = '/daodao-server/api/v1/auth/google?redirectUrl=/dashboard&source=admin'
  }, [])

  const logout = useCallback(async () => {
    // 先由 server 撤銷 admin token 並清 admin Cookie，再登出 f2e 共用 Cookie（順序不可反：
    // /auth/logout 會優先讀 admin Cookie）
    try {
      await logoutAdminSession()
    } catch {
      // ignore
    }
    try {
      await authLogout()
    } catch {
      // ignore
    }
    setAdminInfo(null)
  }, [])

  const value = useMemo(
    () => ({
      isAuthenticated: adminInfo !== null,
      isLoading,
      adminInfo,
      login,
      refreshSession,
      loginWithGoogle,
      logout,
    }),
    [isLoading, adminInfo, login, refreshSession, loginWithGoogle, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
