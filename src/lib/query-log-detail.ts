import type { AIQueryLog } from '@/api/types'

/** 錯誤訊息只留第一行並截斷，避免把例外堆疊或夾帶的請求內容整段攤在畫面上 */
export const ERROR_MESSAGE_MAX_CHARS = 200

export interface QueryLogDetailField {
  label: string
  value: string
}

function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

export function summarizeErrorMessage(message: string | null | undefined): string {
  if (!message) return '-'
  const firstLine = message.split(/\r?\n/, 1)[0].trim()
  const truncatedLine = firstLine !== message.trim()
  if (firstLine.length > ERROR_MESSAGE_MAX_CHARS) {
    return `${firstLine.slice(0, ERROR_MESSAGE_MAX_CHARS)}…`
  }
  return truncatedLine ? `${firstLine} …` : firstLine
}

/**
 * 查詢日誌詳情只顯示白名單欄位（#51）。
 * 不顯示 usage_detail 等內部路由／計價細節，新欄位要明確加進這裡才會出現。
 */
export function toQueryLogDetailFields(log: AIQueryLog): QueryLogDetailField[] {
  return [
    { label: 'ID', value: display(log.id) },
    { label: 'Request ID', value: display(log.request_id) },
    { label: '時間', value: display(log.created_at) },
    { label: 'Backend', value: display(log.backend) },
    { label: 'Model', value: display(log.model_name) },
    { label: 'Context', value: display(log.context) },
    { label: 'User', value: display(log.user_id) },
    { label: 'Status', value: display(log.status) },
    { label: 'Finish', value: display(log.finish_reason) },
    { label: 'Input tokens', value: display(log.input_tokens) },
    { label: 'Output tokens', value: display(log.output_tokens) },
    { label: 'Total tokens', value: display(log.total_tokens) },
    { label: 'Cost (USD)', value: display(log.cost_usd) },
    { label: 'Latency (ms)', value: display(log.latency_ms) },
    { label: 'Prompt 字數', value: display(log.prompt_chars) },
    { label: '錯誤訊息', value: summarizeErrorMessage(log.error_message) },
  ]
}
