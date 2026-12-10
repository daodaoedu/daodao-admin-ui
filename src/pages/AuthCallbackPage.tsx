import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { peekPostLoginPath } from '@/lib/post-login-redirect'

const CALLBACK_ERRORS = {
  not_admin: '此帳號沒有管理員權限',
  error: '驗證失敗，請重新登入',
} as const

export function AuthCallbackPage() {
  const navigate = useNavigate()
  const { refreshSession } = useAuth()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    // 統一走 AuthContext 判斷管理員身分並更新登入狀態，不再整頁重新載入（#35）
    // renew：以這次 Google 登入的 Cookie 重新換發 admin session（#18）
    refreshSession({ renew: true }).then((result) => {
      if (cancelled) return
      if (result === 'ok') {
        navigate(peekPostLoginPath(), { replace: true })
        return
      }
      setError(CALLBACK_ERRORS[result])
    })
    return () => {
      cancelled = true
    }
  }, [navigate, refreshSession])

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <p className="mb-4 text-destructive">{error}</p>
          <a
            href={`${import.meta.env.BASE_URL}login`}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            返回登入頁
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex items-center gap-3 text-muted-foreground">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        驗證中...
      </div>
    </div>
  )
}
