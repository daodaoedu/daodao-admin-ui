import { describe, expect, it } from 'vitest'
import type { AuthMeData } from '@/api/types'
import { toAdminSession } from '../AuthContext'
import { canAccessPath, filterNavGroupsByRole, isAdminRole, isSuperAdminRole } from '../roles'

const authMe = (roles: string[], isTemporary = false): AuthMeData => ({
  isTemporary,
  user: {
    id: 'u-1',
    nickname: '小島',
    email: 'admin@example.com',
    name: null,
    photo_url: null,
    is_active: true,
    email_verified: true,
    email_verified_at: null,
    roles,
    permissions: [],
  },
})

describe('isAdminRole', () => {
  it('accepts the role names stored in DB and the server constants', () => {
    expect(isAdminRole(['Admin'])).toBe(true)
    expect(isAdminRole(['admin'])).toBe(true)
    expect(isAdminRole(['SuperAdmin'])).toBe(true)
    // server 常數是 super_admin，server 端視為超級管理員，前端也要放行
    expect(isAdminRole(['super_admin'])).toBe(true)
  })

  it('rejects non-admin roles and empty input', () => {
    expect(isAdminRole(['User', 'Mentor', 'moderator'])).toBe(false)
    expect(isAdminRole([])).toBe(false)
    expect(isAdminRole(undefined)).toBe(false)
  })
})

describe('isSuperAdminRole', () => {
  it('only matches super admin spellings', () => {
    expect(isSuperAdminRole(['SuperAdmin'])).toBe(true)
    expect(isSuperAdminRole(['super_admin'])).toBe(true)
    expect(isSuperAdminRole(['Admin'])).toBe(false)
  })
})

describe('toAdminSession', () => {
  it('returns admin info for an admin account', () => {
    expect(toAdminSession(authMe(['Admin']))).toMatchObject({ userId: 'u-1', roles: ['Admin'] })
  })

  it('rejects temporary accounts even with an admin role', () => {
    expect(toAdminSession(authMe(['Admin'], true))).toBeNull()
  })

  it('rejects non-admin accounts', () => {
    expect(toAdminSession(authMe(['User']))).toBeNull()
  })
})

describe('page-level role guard', () => {
  it('limits role management to super admins', () => {
    expect(canAccessPath(['SuperAdmin'], '/roles-permissions')).toBe(true)
    expect(canAccessPath(['Admin'], '/roles-permissions')).toBe(false)
  })

  it('keeps ordinary admin pages open to admins', () => {
    expect(canAccessPath(['Admin'], '/dashboard')).toBe(true)
    expect(canAccessPath(['Admin'], '/user-management')).toBe(true)
  })

  it('hides super-admin-only nav items from admins', () => {
    const groups = [
      { title: '用戶', items: [{ to: '/user-management' }, { to: '/roles-permissions' }] },
      { title: '只有角色', items: [{ to: '/roles-permissions' }] },
    ]
    expect(filterNavGroupsByRole(groups, ['Admin'])).toEqual([
      { title: '用戶', items: [{ to: '/user-management' }] },
    ])
    expect(filterNavGroupsByRole(groups, ['SuperAdmin'])).toEqual(groups)
  })
})
