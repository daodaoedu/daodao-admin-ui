import { expect, it } from 'vitest'
import { mapAuditLog } from '../audit-log'

const entry = {
  id: 42,
  adminId: 9,
  adminName: '審核員',
  actionType: 'feature_flag.update',
  targetResource: 'feature_flags',
  targetId: 'futureLetterEntry',
  oldValue: { stage: 'off', secret: 'do-not-show' },
  newValue: { stage: 'beta', secret: 'do-not-show' },
  ipAddress: '127.0.0.1',
  userAgent: null,
  createdAt: '2026-12-06T08:00:00Z',
}
it('maps real audit DTO fields and displays only allowlisted feature stage changes', () => {
  const view = mapAuditLog(entry)
  expect(view).toMatchObject({
    time: entry.createdAt,
    admin: '審核員（#9）',
    target: 'feature_flags / futureLetterEntry',
    ip: '127.0.0.1',
    detail: 'Off → Beta',
  })
  expect(JSON.stringify(view)).not.toContain('do-not-show')
})
it('does not expose arbitrary JSON or unknown stage values', () => {
  expect(mapAuditLog({ ...entry, targetResource: 'settings' }).detail).toBe('—')
  expect(
    mapAuditLog({ ...entry, oldValue: { stage: 'secret' }, adminName: null, ipAddress: null }),
  ).toMatchObject({ admin: '#9', ip: '—', detail: '—' })
})
