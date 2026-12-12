import { isAxiosError } from 'axios'
import type { OrganizationInvitation } from '@/api/types'

export const ORGANIZATION_INVITATION_STATUS_LABEL = {
  pending: '待加入',
  accepted: '已加入',
  expired: '已過期',
  revoked: '已撤銷',
} as const

/** Use the same expiry rule in both the organization list and invitation details. */
export function getOrganizationInvitationStatus(
  invitation: Pick<OrganizationInvitation, 'status' | 'expiresAt'>,
  now = Date.now(),
): OrganizationInvitation['status'] {
  if (invitation.status === 'pending' && !(Date.parse(invitation.expiresAt) > now)) {
    return 'expired'
  }
  return invitation.status
}

export function summarizeOrganizationInvitations(
  invitations: OrganizationInvitation[],
  now = Date.now(),
) {
  const counts = { pending: 0, expired: 0, revoked: 0 }
  for (const invitation of invitations) {
    const status = getOrganizationInvitationStatus(invitation, now)
    if (status !== 'accepted') counts[status] += 1
  }
  return (['pending', 'expired', 'revoked'] as const).flatMap((status) =>
    counts[status] > 0 ? [{ status, count: counts[status] }] : [],
  )
}

/** An expired invitation must not expose approval even before the next server refresh. */
export function canApproveOrganizationInvitation(
  invitation: Pick<OrganizationInvitation, 'status' | 'expiresAt'>,
  now = Date.now(),
): boolean {
  return getOrganizationInvitationStatus(invitation, now) === 'pending'
}

/** Preserve server rejection details while keeping non-API errors understandable. */
export function organizationOperationError(error: unknown, fallback: string): string {
  if (!isAxiosError<{ error?: { message?: unknown } }>(error)) return fallback
  const message = error.response?.data?.error?.message
  return typeof message === 'string' && message.trim() ? message : fallback
}
