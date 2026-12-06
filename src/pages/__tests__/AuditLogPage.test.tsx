import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AuditLogPage } from '../AuditLogPage'

const api = vi.hoisted(() => ({ listAuditLogs: vi.fn() }))
vi.mock('@/api/admin-audit', () => ({ ...api, createComplianceHold: vi.fn() }))
afterEach(cleanup)
it('renders server-filtered targetId matches using real DTO without exposing arbitrary audit data', async () => {
  api.listAuditLogs.mockResolvedValue({
    data: {
      data: {
        total: 12,
        items: [
          {
            id: 1,
            createdAt: '2026-12-06T08:00:00Z',
            adminId: 7,
            adminName: '操作員',
            actionType: 'feature_flag.update',
            targetResource: 'feature_flags',
            targetId: 'futureLetterEntry',
            oldValue: { stage: 'off', token: 'hidden-secret' },
            newValue: { stage: 'ga', token: 'hidden-secret' },
            ipAddress: '127.0.0.1',
          },
        ],
      },
    },
  })
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuditLogPage />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('feature_flags / futureLetterEntry')).toBeInTheDocument()
  expect(screen.getByText('操作員（#7）')).toBeInTheDocument()
  expect(screen.getByText('Off → GA')).toBeInTheDocument()
  expect(screen.getByText('127.0.0.1')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('搜尋操作類型或目標'), {
    target: { value: 'futureLetterEntry' },
  })
  expect(await screen.findByText('feature_flags / futureLetterEntry')).toBeInTheDocument()
  expect(screen.queryByText(/hidden-secret/)).not.toBeInTheDocument()
  expect(screen.getByText('共 12 筆日誌，第 1/3 頁')).toBeInTheDocument()
})
