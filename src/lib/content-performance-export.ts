/**
 * 內容分析匯出欄位（#54）。
 * 匯出檔會離開後台被轉寄、留存，不放建立者 Email 等個資；需要聯絡建立者時從用戶管理查詢。
 */
export const CONTENT_PERFORMANCE_EXPORT_COLUMNS = [
  { key: 'title', header: '標題' },
  { key: 'creatorName', header: '建立者' },
  { key: 'copyCount', header: '被複製次數' },
  { key: 'copiedFromTitle', header: '複製來源' },
  { key: 'views', header: '瀏覽數' },
  { key: 'uniqueViews', header: '不重複瀏覽者' },
  { key: 'depth', header: '閱讀深度%' },
  { key: 'avgTime', header: '平均停留(分)' },
  { key: 'interactionRate', header: '互動率%' },
  { key: 'featured', header: '精選' },
] as const
