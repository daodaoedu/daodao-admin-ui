import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { USE_PREVIEW_MOCK } from '@/config'
import { clearPostLoginPath, rememberPostLoginPath } from '@/lib/post-login-redirect'
import { useAuth } from './AuthContext'
import { canAccessPath } from './roles'

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  // 僅在明確開啟本機預覽模式（VITE_USE_PREVIEW_MOCK=true）時略過登入
  if (USE_PREVIEW_MOCK) return <Outlet />

  if (isLoading) return null
  if (!isAuthenticated) {
    // 記住原本要開的頁（例如通知信的 /feedback?id=），登入後回到這裡
    rememberPostLoginPath(`${location.pathname}${location.search}`)
    return <Navigate to="/login" replace />
  }
  clearPostLoginPath()
  return <Outlet />
}

/**
 * 頁面層級的角色守門（#50）：放在 AppShell 內，沒有權限時保留側欄、內容區顯示說明。
 * 角色來自 /auth/me；server 端仍以 requireSuperAdmin 擋 API，這裡只避免一般管理員進到操作不了的頁面。
 */
export function RoleGuard() {
  const { adminInfo } = useAuth()
  const location = useLocation()

  if (USE_PREVIEW_MOCK || canAccessPath(adminInfo?.roles, location.pathname)) return <Outlet />

  return (
    <div className="rounded-xl border border-[var(--admin-card-border)] bg-card/95 p-8 text-center shadow-sm">
      <h1 className="text-lg font-semibold text-foreground">需要超級管理員權限</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        這個頁面只開放超級管理員使用；如需調整角色權限，請聯絡超級管理員。
      </p>
    </div>
  )
}
