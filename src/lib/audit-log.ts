import type { AuditLogItem } from '@/api/admin-audit'

const STAGES = new Map([
  ['off', 'Off'],
  ['alpha', 'Alpha'],
  ['beta', 'Beta'],
  ['ga', 'GA'],
])
function safeStage(value: unknown): string | undefined {
  return typeof value === 'string' ? STAGES.get(value) : undefined
}

/** Project only known safe fields; audit JSON can contain credentials in other domains. */
export function mapAuditLog(entry: AuditLogItem) {
  const before = safeStage(entry.oldValue?.stage)
  const after = safeStage(entry.newValue?.stage)
  const featureChange = entry.targetResource === 'feature_flags'
  return {
    id: entry.id,
    time: entry.createdAt,
    admin: entry.adminName ? `${entry.adminName}（#${entry.adminId}）` : `#${entry.adminId}`,
    actionType: entry.actionType,
    target: [entry.targetResource, entry.targetId].filter(Boolean).join(' / '),
    detail: featureChange && before && after ? `${before} → ${after}` : '—',
    ip: entry.ipAddress ?? '—',
  }
}
