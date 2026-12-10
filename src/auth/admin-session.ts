/**
 * Admin session 建立與遷移（daodao-admin-ui#18）
 *
 * admin JWT 不再存 localStorage：由 daodao-server 的 POST /api/v1/admin/session 設定
 * httpOnly＋Secure＋SameSite=Strict 的 admin session Cookie 與可讀的 CSRF Cookie。
 * - 舊版留下的 localStorage token：用它當 Bearer 換 Cookie，成功或明確失效（4xx）後刪除；
 *   網路錯誤／5xx 先保留，下次載入再試，避免把已登入的 admin 卡在登出狀態。
 * - Google 登入後只有 f2e Cookie：沒有 CSRF Cookie 時以 Cookie 建立 admin session。
 */

/** 舊版存放 admin JWT 的 localStorage key；只用於遷移與清除，不再寫入 */
export const LEGACY_TOKEN_KEY = 'daodao_admin_token'

type SessionStorageLike = Pick<Storage, 'getItem' | 'removeItem'>

export interface AdminSessionDeps {
  storage: SessionStorageLike
  hasCsrfCookie: () => boolean
  /** 呼叫 POST /api/v1/admin/session；有 bearer 時以 Authorization: Bearer 送出 */
  createSession: (bearer?: string) => Promise<unknown>
}

export type EnsureSessionResult = 'migrated' | 'established' | 'existing' | 'none'

function isDefinitiveRejection(error: unknown) {
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  return typeof status === 'number' && status >= 400 && status < 500
}

export async function ensureAdminSession(
  deps: AdminSessionDeps,
  options: { renew?: boolean } = {},
): Promise<EnsureSessionResult> {
  const legacy = deps.storage.getItem(LEGACY_TOKEN_KEY)
  if (legacy) {
    try {
      await deps.createSession(legacy)
      deps.storage.removeItem(LEGACY_TOKEN_KEY)
      return 'migrated'
    } catch (error) {
      if (!isDefinitiveRejection(error)) return 'none'
      // 舊 token 已失效：刪掉，繼續嘗試用 Cookie 建立
      deps.storage.removeItem(LEGACY_TOKEN_KEY)
    }
  }

  if (!options.renew && deps.hasCsrfCookie()) return 'existing'

  try {
    await deps.createSession()
    return 'established'
  } catch {
    return 'none'
  }
}

/** 本機 dev「貼上 JWT」登入：交給 server 換 Cookie，不寫 localStorage */
export async function loginWithPastedToken(
  token: string,
  deps: Pick<AdminSessionDeps, 'createSession'> & { storage?: SessionStorageLike },
) {
  await deps.createSession(token.trim())
}
