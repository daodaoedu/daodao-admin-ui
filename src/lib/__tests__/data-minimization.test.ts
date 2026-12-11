import { describe, expect, it } from 'vitest'
import type { AIQueryLog } from '@/api/types'
import { CONTENT_PERFORMANCE_EXPORT_COLUMNS } from '../content-performance-export'
import {
  ERROR_MESSAGE_MAX_CHARS,
  summarizeErrorMessage,
  toQueryLogDetailFields,
} from '../query-log-detail'

const log = (overrides: Partial<AIQueryLog> = {}): AIQueryLog => ({
  id: 42,
  request_id: 'req-1',
  backend: 'openai',
  model_name: 'gpt-x',
  context: 'playground',
  user_id: 7,
  input_tokens: 10,
  output_tokens: 20,
  total_tokens: 30,
  cost_usd: '0.00010',
  latency_ms: 1200,
  status: 'error',
  error_message: null,
  prompt_chars: 99,
  output_chars: 120,
  finish_reason: 'stop',
  http_status_code: 500,
  retry_count: 1,
  is_stream: false,
  service_config_id: 3,
  created_at: '2026-12-08T10:00:00Z',
  ...overrides,
})

describe('query log detail (#51)', () => {
  it('never renders usage_detail or other non-allowlisted fields', () => {
    const fields = toQueryLogDetailFields(
      log({ usage_detail: { routing: 'internal-secret-route', api_key_suffix: 'sk-abc' } }),
    )
    const rendered = JSON.stringify(fields)
    expect(rendered).not.toContain('internal-secret-route')
    expect(rendered).not.toContain('sk-abc')
    expect(fields.map((f) => f.label)).not.toContain('usage_detail')
  })

  it('shows the fields admins use to diagnose a call', () => {
    const values = Object.fromEntries(toQueryLogDetailFields(log()).map((f) => [f.label, f.value]))
    expect(values).toMatchObject({ ID: '42', Model: 'gpt-x', User: '7', Status: 'error' })
  })

  it('shows only the first line of an error message', () => {
    const message =
      'Upstream 500: bad gateway\n  at callModel (llm.py:120)\n  prompt="我的電話是 0912..."'
    expect(summarizeErrorMessage(message)).toBe('Upstream 500: bad gateway …')
    expect(summarizeErrorMessage(message)).not.toContain('0912')
  })

  it('caps a single long error line', () => {
    const summary = summarizeErrorMessage('x'.repeat(ERROR_MESSAGE_MAX_CHARS + 50))
    expect(summary).toHaveLength(ERROR_MESSAGE_MAX_CHARS + 1)
    expect(summary.endsWith('…')).toBe(true)
  })

  it('shows a dash when there is no error', () => {
    expect(summarizeErrorMessage(null)).toBe('-')
  })
})

describe('content performance export (#54)', () => {
  it('does not export creator email', () => {
    const keys = CONTENT_PERFORMANCE_EXPORT_COLUMNS.map((c) => c.key)
    expect(keys).not.toContain('creatorEmail')
    expect(keys).toContain('creatorName')
  })
})
