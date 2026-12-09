import axios from 'axios'
import { USE_PREVIEW_MOCK } from '@/config'
import { CSRF_HEADER, isCsrfRejection, isUnsafeMethod, readCsrfToken } from './csrf'

/** 預覽模式下畫面顯示的是 mock ID，寫入請求若打到真實後端會誤改無關資料，一律擋下 */
export function isBlockedInPreviewMode(previewMock: boolean, method?: string) {
  return previewMock && isUnsafeMethod(method)
}

type Client = ReturnType<typeof axios.create>

/**
 * 憑證只走 daodao-server 設定的 httpOnly admin session Cookie（daodao-admin-ui#18），
 * 不再從 localStorage 帶 Authorization: Bearer；寫入請求附上 CSRF double-submit token（#20）。
 */
function attachRequestInterceptor(client: Client) {
  client.interceptors.request.use((config) => {
    if (isBlockedInPreviewMode(USE_PREVIEW_MOCK, config.method)) {
      return Promise.reject(new Error('預覽模式（VITE_USE_PREVIEW_MOCK）不會寫入真實後端'))
    }
    if (isUnsafeMethod(config.method)) {
      const csrfToken = readCsrfToken()
      if (csrfToken) {
        config.headers.set(CSRF_HEADER, csrfToken)
      }
    }
    return config
  })
}

function attachInterceptors(client: Client) {
  attachRequestInterceptor(client)

  client.interceptors.response.use(
    (res) => res,
    (err) => {
      const status = err.response?.status
      // CSRF 拒絕不是登出：保留登入狀態，讓頁面顯示錯誤（重新整理會重建 CSRF Cookie）
      if (status === 403 && isCsrfRejection(err.response?.data)) {
        return Promise.reject(err)
      }
      // 預覽模式沒有登入狀態，401 不可導回 /login，否則 /login → /dashboard → 401 會無限循環
      if (!USE_PREVIEW_MOCK && (status === 401 || status === 403)) {
        if (!window.location.pathname.endsWith('/login')) {
          window.location.href = `${import.meta.env.BASE_URL}login`
        }
      }
      return Promise.reject(err)
    },
  )
}

const apiClient = axios.create({ baseURL: '/', timeout: 30000, withCredentials: true })
attachInterceptors(apiClient)

// Playground / LLM calls can take up to 2 minutes
export const slowApiClient = axios.create({ baseURL: '/', timeout: 120000, withCredentials: true })
attachInterceptors(slowApiClient)

/**
 * 建立／登出 admin session 專用：失敗由呼叫端判斷（例如非管理員要顯示錯誤），
 * 不經 401/403 自動導回登入頁。
 */
export const sessionClient = axios.create({ baseURL: '/', timeout: 30000, withCredentials: true })
attachRequestInterceptor(sessionClient)

export default apiClient
