import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OrganizationInvitation } from '@/api/types'
import { OrganizationManagementPage } from '../OrganizationManagementPage'

const api = vi.hoisted(() => ({
  listOrganizations: vi.fn(),
  listOrganizationMembers: vi.fn(),
  listOrganizationInvitations: vi.fn(),
}))

vi.mock('@/api/admin-organization', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/admin-organization')>()),
  ...api,
}))

const clients: QueryClient[] = []
const firstOrganization = {
  id: 1,
  name: 'Test organization',
  bio: null,
  externalLink: null,
  status: 'active',
  approvedBy: 6,
  approvedAt: null,
  createdAt: '2026-12-12T00:00:00Z',
} as const

afterEach(() => {
  cleanup()
  for (const client of clients) client.clear()
  clients.length = 0
  vi.clearAllMocks()
})

function invitation(status: OrganizationInvitation['status']): OrganizationInvitation {
  return {
    id: 1,
    organizationId: 1,
    email: 'owner@example.com',
    status,
    expiresAt: '2099-12-19T00:00:00Z',
    createdAt: '2026-12-12T00:00:00Z',
    deliveryStatus: 'sent',
    requests: [],
  }
}

function renderPage(invitations: OrganizationInvitation[]) {
  api.listOrganizations.mockResolvedValue({
    data: {
      data: [firstOrganization, { ...firstOrganization, id: 2, name: 'Another organization' }],
    },
  })
  api.listOrganizationMembers.mockResolvedValue({ data: { data: [] } })
  api.listOrganizationInvitations.mockImplementation(async (organizationId: number) => ({
    data: { data: invitations.filter((item) => item.organizationId === organizationId) },
  }))
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <OrganizationManagementPage />
    </QueryClientProvider>,
  )
}

async function organizationRow() {
  return within(await screen.findByRole('row', { name: /Test organization/ }))
}

describe('organization search', () => {
  it('filters by part of the name regardless of case and restores the list when cleared', async () => {
    renderPage([])
    const search = await screen.findByRole('searchbox', { name: '搜尋組織名稱或 Email' })
    fireEvent.change(search, { target: { value: '  ANOTHER ' } })
    expect(screen.getByRole('button', { name: 'Another organization' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Test organization' })).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'no-match' } })
    expect(await screen.findByText('找不到符合的組織。')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByRole('button', { name: 'Test organization' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Another organization' })).toBeInTheDocument()
  })

  it('finds invited and joined owners by email without expanding their rows', async () => {
    renderPage([invitation('pending')])
    api.listOrganizationMembers.mockImplementation(async (organizationId: number) => ({
      data: {
        data:
          organizationId === 2
            ? [{ id: 10, userId: 100, email: 'joined@example.net', role: 'owner' }]
            : [],
      },
    }))
    const search = await screen.findByRole('searchbox', { name: '搜尋組織名稱或 Email' })

    fireEvent.change(search, { target: { value: 'OWNER@EXAMPLE' } })
    expect(await screen.findByRole('button', { name: 'Test organization' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByRole('button', { name: 'Another organization' })).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'joined@example' } })
    expect(await screen.findByRole('button', { name: 'Another organization' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByRole('button', { name: 'Test organization' })).not.toBeInTheDocument()
  })

  it('keeps a collapsed email match when polling discovers the owner joined', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      renderPage([invitation('pending')])
      const row = await organizationRow()
      expect(await row.findByText('待加入 1')).toBeInTheDocument()
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'OWNER@EXAMPLE' } })
      await waitFor(() => expect(screen.queryByText(/正在搜尋 Email/)).not.toBeInTheDocument())
      expect(row.getByRole('button', { name: 'Test organization' })).toHaveAttribute(
        'aria-expanded',
        'false',
      )
      api.listOrganizationMembers.mockImplementation(async (id: number) => ({
        data: {
          data:
            id === 1 ? [{ id: 10, userId: 100, email: 'owner@example.com', role: 'owner' }] : [],
        },
      }))
      api.listOrganizationInvitations.mockImplementation(async (id: number) => ({
        data: { data: id === 1 ? [invitation('accepted')] : [] },
      }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000)
      })
      expect(await screen.findByText('無待處理邀請')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Test organization' }))
      expect(await screen.findByText('owner@example.com')).toBeInTheDocument()
      expect(screen.getByText('目前沒有待處理的邀請。')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('discards a stale first member response when acceptance wins the race', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      renderPage([invitation('pending')])
      const row = await organizationRow()
      expect(await row.findByText('待加入 1')).toBeInTheDocument()
      let finish = () => {}
      let start = () => {}
      const started = new Promise<void>((resolve) => {
        start = resolve
      })
      const pending = new Promise<void>((resolve) => {
        finish = resolve
      })
      api.listOrganizationMembers.mockImplementation(async (id: number) => {
        if (id === 1) {
          start()
          await pending
        }
        return { data: { data: [] } }
      })
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'OWNER@EXAMPLE' } })
      await started
      api.listOrganizationMembers.mockResolvedValue({
        data: { data: [{ id: 10, userId: 100, email: 'owner@example.com', role: 'owner' }] },
      })
      api.listOrganizationInvitations.mockImplementation(async (id: number) => ({
        data: { data: id === 1 ? [invitation('accepted')] : [] },
      }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000)
        finish()
      })
      expect(await screen.findByText('無待處理邀請')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Test organization' }))
      expect(await screen.findByText('owner@example.com')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports incomplete email results when a lookup fails', async () => {
    renderPage([])
    api.listOrganizationMembers.mockRejectedValue(new Error('Unavailable'))
    const search = await screen.findByRole('searchbox', { name: '搜尋組織名稱或 Email' })
    fireEvent.change(search, { target: { value: 'someone@example.com' } })
    expect(
      await screen.findByText('部分 Email 資料無法載入，請重新整理後再搜尋。'),
    ).toBeInTheDocument()
    expect(screen.queryByText('找不到符合的組織。')).not.toBeInTheDocument()
  })
})

describe('organization list invitation status', () => {
  it('shows pending owner invitations separately from organization access status', async () => {
    renderPage([invitation('pending')])
    const row = await organizationRow()
    expect(screen.getByRole('columnheader', { name: '組織狀態' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Owner 邀請' })).toBeInTheDocument()
    expect(row.getByText('啟用中')).toBeInTheDocument()
    expect(await row.findByText('待加入 1')).toBeInTheDocument()
  })

  it('skips periodic reads for settled invitations but still supports manual refresh', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      renderPage([invitation('revoked')])
      const row = await organizationRow()
      expect(await row.findByText('已撤銷 1')).toBeInTheDocument()
      api.listOrganizationInvitations.mockClear()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000)
      })
      expect(api.listOrganizationInvitations).not.toHaveBeenCalled()
      api.listOrganizationInvitations.mockResolvedValue({ data: { data: [] } })
      fireEvent.click(screen.getByRole('button', { name: '重新整理' }))
      expect(await row.findByText('無邀請紀錄')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('refreshes owner invitation status from the list refresh button', async () => {
    renderPage([invitation('pending')])
    const row = await organizationRow()
    expect(await row.findByText('待加入 1')).toBeInTheDocument()
    api.listOrganizationInvitations.mockImplementation(async (organizationId: number) => ({
      data: { data: organizationId === 1 ? [invitation('expired')] : [] },
    }))
    fireEvent.click(screen.getByRole('button', { name: '重新整理' }))
    await waitFor(() => expect(row.getByText('已過期 1')).toBeInTheDocument())
    expect(row.queryByText('待加入 1')).not.toBeInTheDocument()
  })

  it('moves a joined owner from invitations into members after refreshing invitations', async () => {
    const otherInvitation = { ...invitation('pending'), id: 2, email: 'waiting@example.com' }
    renderPage([invitation('pending'), otherInvitation])
    const row = await organizationRow()
    fireEvent.click(row.getByRole('button', { name: 'Test organization' }))
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument()
    expect(await screen.findByText('目前沒有成員。')).toBeInTheDocument()
    expect(await row.findByText('待加入 2')).toBeInTheDocument()

    api.listOrganizationMembers.mockResolvedValue({
      data: {
        data: [
          {
            id: 10,
            userId: 100,
            nickname: 'Joined owner',
            email: 'owner@example.com',
            role: 'owner',
            createdAt: '2026-12-12T00:00:00Z',
          },
        ],
      },
    })
    api.listOrganizationInvitations.mockImplementation(async (organizationId: number) => ({
      data: { data: organizationId === 1 ? [invitation('accepted'), otherInvitation] : [] },
    }))
    fireEvent.click(screen.getByRole('button', { name: '重新整理邀請' }))

    const removeMember = await screen.findByRole('button', { name: '移除 Joined owner' })
    expect(removeMember.closest('tr')).toHaveTextContent('owner@example.com')
    expect(screen.getAllByText('owner@example.com')).toHaveLength(1)
    expect(screen.getByText('waiting@example.com')).toBeInTheDocument()
    expect(row.getByText('待加入 1')).toBeInTheDocument()
    expect(row.queryByText('已加入 1')).not.toBeInTheDocument()
  })

  it('does not present an invitation loading failure as no invitations', async () => {
    renderPage([])
    api.listOrganizationInvitations.mockRejectedValue(new Error('Unavailable'))
    const row = await organizationRow()
    expect(await row.findByRole('button', { name: '重新載入 Owner 邀請' })).toBeInTheDocument()
    expect(row.queryByText('無邀請紀錄')).not.toBeInTheDocument()
  })

  it('opens details immediately below the chosen organization and collapses on a second click', async () => {
    renderPage([invitation('pending')])
    const first = await screen.findByRole('button', { name: 'Test organization' })
    const second = screen.getByRole('button', { name: 'Another organization' })
    expect(first).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('heading', { name: '組織成員' })).not.toBeInTheDocument()

    fireEvent.click(first)
    const firstDetails = first.closest('tr')?.nextElementSibling as HTMLElement
    expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(within(firstDetails).getByRole('heading', { name: '組織成員' })).toBeInTheDocument()
    expect(within(firstDetails).getByRole('heading', { name: 'Owner 邀請' })).toBeInTheDocument()
    expect(firstDetails.nextElementSibling).toBe(second.closest('tr'))

    fireEvent.click(second)
    const secondDetails = second.closest('tr')?.nextElementSibling as HTMLElement
    expect(first).toHaveAttribute('aria-expanded', 'false')
    expect(second).toHaveAttribute('aria-expanded', 'true')
    expect(firstDetails).not.toBeInTheDocument()
    expect(within(secondDetails).getByRole('heading', { name: '組織成員' })).toBeInTheDocument()

    fireEvent.click(second)
    expect(second).toHaveAttribute('aria-expanded', 'false')
    expect(secondDetails).not.toBeInTheDocument()
  })
})
