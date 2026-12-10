/**
 * CSRF double-submit（daodao-admin-ui#20）
 * daodao-server 建立 admin session 時同時設定可讀的 CSRF Cookie；
 * 寫入請求把它的值放進 X-CSRF-Token，server／ai-backend 比對 header、Cookie 與 session 的 HMAC。
 */

export const ADMIN_CSRF_COOKIE_NAME = '__Host-daodao_admin_csrf'
export const CSRF_HEADER = 'X-CSRF-Token'

const SAFE_METHODS = new Set(['get', 'head', 'options'])

export function isUnsafeMethod(method?: string) {
  return !SAFE_METHODS.has((method ?? 'get').toLowerCase())
}

export function readCookie(name: string, cookieString: string): string | undefined {
  for (const part of cookieString.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim()
      if (!value) return undefined
      try {
        return decodeURIComponent(value)
      } catch {
        return value
      }
    }
  }
  return undefined
}

export function readCsrfToken(
  cookieString: string = typeof document === 'undefined' ? '' : document.cookie,
) {
  return readCookie(ADMIN_CSRF_COOKIE_NAME, cookieString)
}

/** 後端以 CSRF 理由拒絕（server：error.code；ai-backend：detail.code） */
export function isCsrfRejection(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const record = data as { error?: { code?: unknown }; detail?: { code?: unknown } }
  const code = record.error?.code ?? record.detail?.code
  return typeof code === 'string' && code.startsWith('CSRF_')
}
