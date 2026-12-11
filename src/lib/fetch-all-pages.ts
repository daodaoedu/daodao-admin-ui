/** 匯出時逐頁抓取的上限：100 筆 × 200 頁 = 20,000 筆，避免一次匯出拖垮瀏覽器與 API */
export const EXPORT_PER_PAGE = 100
export const EXPORT_MAX_PAGES = 200

export interface PageResult<T> {
  items: T[]
  hasNext: boolean
}

export interface FetchAllResult<T> {
  items: T[]
  /** 抓到上限時伺服器還有下一頁：匯出檔不完整，要提示使用者縮小篩選範圍（#71） */
  truncated: boolean
}

export async function fetchAllPages<T>(
  fetchPage: (page: number, perPage: number) => Promise<PageResult<T>>,
  { perPage = EXPORT_PER_PAGE, maxPages = EXPORT_MAX_PAGES } = {},
): Promise<FetchAllResult<T>> {
  const items: T[] = []
  let page = 1
  let hasNext = true
  while (hasNext && page <= maxPages) {
    const result = await fetchPage(page, perPage)
    items.push(...result.items)
    hasNext = result.hasNext
    page++
  }
  return { items, truncated: hasNext }
}

/** ExportButton 的 fetchAll 可以直接回資料列，或附上是否被截斷 */
export type ExportRowsResult =
  | Record<string, unknown>[]
  | { rows: Record<string, unknown>[]; truncated: boolean }

export function normalizeExportRows(result: ExportRowsResult) {
  return Array.isArray(result) ? { rows: result, truncated: false } : result
}

export function truncatedExportMessage(count: number) {
  return `已匯出 ${count.toLocaleString()} 筆，已達單次匯出上限，資料可能不完整，請縮小篩選範圍後分批匯出。`
}
