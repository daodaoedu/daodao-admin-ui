import { useOrganizationInvitations } from '@/hooks/useOrganizations'
import {
  ORGANIZATION_INVITATION_STATUS_LABEL,
  summarizeOrganizationInvitations,
} from '@/lib/organization-invitation'
import { Badge } from './ui/badge'

export function OrganizationInvitationStatus({ organizationId }: { organizationId: number }) {
  const { data, isPending, isError, refetch, isFetching } =
    useOrganizationInvitations(organizationId)

  if (isError) {
    return (
      <button
        type="button"
        aria-label="重新載入 Owner 邀請"
        className="text-xs text-destructive underline"
        disabled={isFetching}
        onClick={(event) => {
          event.stopPropagation()
          void refetch()
        }}
      >
        載入失敗，重試
      </button>
    )
  }
  if (isPending) {
    return <span className="text-xs text-muted-foreground">載入中…</span>
  }
  if (data.length === 0) {
    return <span className="text-xs text-muted-foreground">無邀請紀錄</span>
  }
  const summary = summarizeOrganizationInvitations(data)
  if (summary.length === 0) {
    return <span className="text-xs text-muted-foreground">無待處理邀請</span>
  }

  return (
    <div className="flex flex-wrap gap-1">
      {summary.map(({ status, count }) => (
        <Badge key={status} className="whitespace-nowrap" variant="warning">
          {ORGANIZATION_INVITATION_STATUS_LABEL[status]} {count}
        </Badge>
      ))}
    </div>
  )
}
