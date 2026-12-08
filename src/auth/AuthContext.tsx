import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { authLogout, getAuthMe } from '@/api/admin'
import { TOKEN_KEY } from '@/api/client'
import type { AuthMeData } from '@/api/types'
import { USE_PREVIEW_MOCK } from '@/config'
import { isAdminRole } from './roles'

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
  /** 以目前 cookie／token 重新向 /auth/me 確認身分並更新登入狀態（OAuth callback 用） */
  refreshSession: () => Promise<SessionResult>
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

  const refreshSession = useCallback(async (): Promise<SessionResult> => {
    try {
      const res = await getAuthMe()
      const session = toAdminSession(res.data.data)
      if (!session) {
        localStorage.removeItem(TOKEN_KEY)
        setAdminInfo(null)
        return 'not_admin'
      }
      setAdminInfo(session)
      return 'ok'
    } catch {
      localStorage.removeItem(TOKEN_KEY)
      setAdminInfo(null)
      return 'error'
    }
  }, [])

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
      localStorage.setItem(TOKEN_KEY, token)
      return (await refreshSession()) === 'ok'
    },
    [refreshSession],
  )

  const loginWithGoogle = useCallback(() => {
    window.location.href = '/daodao-server/api/v1/auth/google?redirectUrl=/dashboard&source=admin'
  }, [])

  const logout = useCallback(async () => {
    try {
      await authLogout()
    } catch {
      // ignore
    }
    localStorage.removeItem(TOKEN_KEY)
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
