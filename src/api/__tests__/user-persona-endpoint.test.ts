import type { InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getUserPersonaProfile } from '../admin-community'
import apiClient from '../client'

// daodao-admin-ui#52：後台看使用者人物誌要走 admin 專用端點（需管理員），不借用一般使用者的公開端點
describe('getUserPersonaProfile', () => {
  const originalAdapter = apiClient.defaults.adapter
  let sent: InternalAxiosRequestConfig | undefined

  beforeEach(() => {
    sent = undefined
    apiClient.defaults.adapter = async (config) => {
      sent = config
      return {
        data: { success: true, data: { questions: [] } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
  })

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter
  })

  it('打 /api/v1/admin/users/:uuid/persona，不打公開的 /persona/profile', async () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440099'
    const res = await getUserPersonaProfile(uuid)

    expect(sent?.method).toBe('get')
    expect(sent?.url).toBe(`/daodao-server/api/v1/admin/users/${uuid}/persona`)
    expect(sent?.url).not.toContain('/persona/profile/')
    // 憑證走 server 設定的 httpOnly admin session Cookie（#18），不帶 Bearer
    expect(sent?.withCredentials).toBe(true)
    expect(sent?.headers.Authorization).toBeUndefined()
    expect(res.data.data.questions).toEqual([])
  })
})
