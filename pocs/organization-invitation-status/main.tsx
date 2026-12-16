import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type AxiosAdapter, AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/auth/AuthContext'
import apiClient, { sessionClient } from '@/api/client'
import type { Organization, OrganizationInvitation, OrganizationMember } from '@/api/types'
import { AppShell } from '@/components/layout/AppShell'
import { USE_PREVIEW_MOCK } from '@/config'
import { OrganizationManagementPage } from '@/pages/OrganizationManagementPage'
import '@/index.css'

// This standalone entry uses an in-memory adapter for every request.
// It never connects to a real backend or persists sample changes.
const now = Date.now()
const date = (days: number) => new Date(now + days * 86400000).toISOString()
let nextId = 100
const organizations: Organization[] = [
  { id: 1, name: '晨光學習社', bio: '舉辦讀書會與共學活動。', status: 'active' },
  { id: 2, name: '島嶼共學所', bio: 'Owner 已接受邀請並加入組織。', status: 'active' },
  { id: 3, name: '慢慢練習室', bio: '邀請已超過有效期限，可以重寄。', status: 'active' },
  { id: 4, name: '向海工作坊', bio: '邀請已由管理員撤銷。', status: 'active' },
  { id: 5, name: '森林讀書會', bio: '已有一位 owner，另一位仍待加入。', status: 'active' },
  {
    id: 6,
    name: '週末創作社',
    bio: '組織已停權，現有 owner 可在成員列表查看。',
    status: 'suspended',
  },
  { id: 7, name: '新芽計畫', bio: '尚未建立任何邀請紀錄。', status: 'active' },
].map((organization) => ({
  ...organization,
  status: organization.status as Organization['status'],
  externalLink: null,
  approvedBy: 6,
  approvedAt: date(-1),
  createdAt: date(-2),
}))

function makeInvitation(
  organizationId: number,
  status: OrganizationInvitation['status'],
  email: string,
) {
  return {
    id: nextId++,
    organizationId,
    email,
    status,
    expiresAt: status === 'expired' ? date(-1) : date(7),
    createdAt: date(-2),
    deliveryStatus: 'sent' as const,
    requests: [],
  }
}

const invitations: OrganizationInvitation[] = [
  makeInvitation(1, 'pending', 'owner@morning.example'),
  makeInvitation(2, 'accepted', 'owner@island.example'),
  makeInvitation(3, 'expired', 'owner@practice.example'),
  makeInvitation(4, 'revoked', 'owner@ocean.example'),
  makeInvitation(5, 'accepted', 'first@forest.example'),
  makeInvitation(5, 'pending', 'second@forest.example'),
  makeInvitation(6, 'accepted', 'owner@weekend.example'),
]
const members = new Map<number, OrganizationMember[]>()
for (const invitation of invitations.filter((item) => item.status === 'accepted')) {
  members.set(invitation.organizationId, [
    {
      id: invitation.id,
      userId: invitation.id,
      nickname: '示範 Owner',
      email: invitation.email,
      role: 'owner',
      createdAt: date(-1),
    },
  ])
}

function response(config: InternalAxiosRequestConfig, data: unknown) {
  return {
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data: { success: true, data: structuredClone(data), error: null, pagination: null },
  }
}

const mockAdapter: AxiosAdapter = async (config) => {
  const path = config.url ?? ''
  const method = config.method ?? 'get'
  const input = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {})
  const match = path.match(/\/admin\/organizations(?:\/(\d+))?(.*)$/)
  if (!match) throw new AxiosError('此頁僅提供組織設定原型', 'ERR_BAD_REQUEST', config)
  const organizationId = Number(match[1])
  const suffix = match[2]
  if (!organizationId && method === 'get') return response(config, organizations)
  if (!organizationId && method === 'post') {
    const organization = {
      id: nextId++,
      name: input.name,
      bio: input.bio ?? null,
      externalLink: input.externalLink ?? null,
      status: 'active' as const,
      approvedBy: 6,
      approvedAt: date(0),
      createdAt: date(0),
    }
    organizations.unshift(organization)
    invitations.unshift(makeInvitation(organization.id, 'pending', input.ownerEmail))
    return response(config, organization)
  }
  const organization = organizations.find((item) => item.id === organizationId)
  if (!organization) throw new AxiosError('找不到示範組織', 'ERR_BAD_REQUEST', config)
  if (!suffix && method === 'patch') {
    Object.assign(organization, input)
    return response(config, organization)
  }
  if (suffix === '/members' && method === 'get') {
    return response(config, members.get(organizationId) ?? [])
  }
  if (suffix.startsWith('/members/') && method === 'delete') {
    const userId = Number(suffix.split('/')[2])
    members.set(
      organizationId,
      (members.get(organizationId) ?? []).filter((member) => member.userId !== userId),
    )
    return response(config, null)
  }
  if (suffix === '/invitations' && method === 'get') {
    return response(
      config,
      invitations.filter((item) => item.organizationId === organizationId),
    )
  }
  if (suffix === '/invitations' && method === 'post') {
    const invitation = makeInvitation(organizationId, 'pending', input.email)
    invitations.unshift(invitation)
    return response(config, invitation)
  }
  const action = suffix.match(/^\/invitations\/(\d+)\/(resend|revoke)$/)
  if (action && method === 'post') {
    const invitation = invitations.find(
      (item) => item.id === Number(action[1]) && item.organizationId === organizationId,
    )
    if (invitation) {
      invitation.status = action[2] === 'resend' ? 'pending' : 'revoked'
      invitation.expiresAt = date(7)
      return response(config, invitation)
    }
  }
  throw new AxiosError('此操作未包含於原型', 'ERR_BAD_REQUEST', config)
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: false } },
})

function Prototype() {
  function acceptFirstInvitation() {
    const invitation = invitations.find((item) => item.organizationId === 1)
    if (!invitation || invitation.status !== 'pending') return
    invitation.status = 'accepted'
    members.set(1, [
      {
        id: invitation.id,
        userId: invitation.id,
        nickname: '晨光 Owner',
        email: invitation.email,
        role: 'owner',
        createdAt: date(0),
      },
    ])
    void queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] })
  }
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 16,
          padding: '8px 12px',
          borderRadius: 8,
          background: '#e9f7f5',
          color: '#143e3b',
          fontSize: 13,
        }}
      >
        <strong>互動原型 · 示範資料</strong>
        <button
          type="button"
          onClick={acceptFirstInvitation}
          style={{ background: '#c4f0e8', padding: '6px 10px', borderRadius: 6, fontWeight: 600 }}
        >
          模擬晨光 Owner 接受邀請
        </button>
      </div>
      <OrganizationManagementPage />
    </>
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

if (USE_PREVIEW_MOCK) {
  apiClient.defaults.adapter = mockAdapter
  sessionClient.defaults.adapter = mockAdapter
  // Only the demo client bypasses the write guard, with all requests handled in memory.
  apiClient.interceptors.request.clear()
  createRoot(root).render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/organizations']}>
        <AuthProvider>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="*" element={<Prototype />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
} else {
  root.textContent = '請使用 VITE_USE_PREVIEW_MOCK=true 啟動本機預覽。'
}
