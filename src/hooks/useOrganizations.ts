import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  addOrganizationMember,
  approveOrganizationInvitation,
  createOrganization,
  inviteOrganizationOwner,
  listOrganizationInvitations,
  listOrganizationMembers,
  listOrganizations,
  removeOrganizationMember,
  resendOrganizationInvitation,
  revokeOrganizationInvitation,
  updateOrganization,
} from '@/api/admin-organization'
import type {
  Organization,
  OrganizationCreate,
  OrganizationInvitation,
  OrganizationUpdate,
} from '@/api/types'

import { waitForOrganizationRead } from '@/lib/organization-reads'

const ORGANIZATION_QUERY_KEY = ['admin', 'organizations'] as const

function organizationMembersOptions(organizationId: number) {
  return queryOptions({
    queryKey: [...ORGANIZATION_QUERY_KEY, organizationId, 'members'],
    queryFn: async ({ client, signal }) => {
      await waitForOrganizationRead(client, signal)
      return (await listOrganizationMembers(organizationId)).data.data
    },
  })
}

function organizationInvitationsOptions(organizationId: number) {
  return queryOptions<OrganizationInvitation[]>({
    queryKey: [...ORGANIZATION_QUERY_KEY, organizationId, 'invitations'],
    refetchInterval: (query) =>
      query.state.data?.some(({ status }) => status === 'pending') ? 30_000 : false,
    queryFn: async ({ client, queryKey, signal }) => {
      await waitForOrganizationRead(client, signal)
      const { data } = await listOrganizationInvitations(organizationId)
      const previous = client.getQueryData<OrganizationInvitation[]>(queryKey)
      // Search also observes members while the details row is collapsed.
      if (previous) {
        const accepted = new Set(
          previous.filter((item) => item.status === 'accepted').map((item) => item.id),
        )
        if (data.data.some((item) => item.status === 'accepted' && !accepted.has(item.id))) {
          const members = {
            queryKey: organizationMembersOptions(organizationId).queryKey,
            exact: true,
          }
          // Invalidation alone reuses an in-flight first read from before acceptance.
          await client.cancelQueries(members)
          await client.invalidateQueries(members)
        }
      }
      return data.data
    },
  })
}

export function useOrganizations() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ORGANIZATION_QUERY_KEY,
    queryFn: () => listOrganizations().then((response) => response.data.data),
  })
  return {
    ...query,
    refetch: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  }
}

export function useOrganizationMembers(organizationId: number) {
  return useQuery(organizationMembersOptions(organizationId))
}

export function useOrganizationSearch(organizations: Organization[], search: string) {
  const term = search.trim().toLowerCase()
  const organizationsToSearch = term ? organizations : []
  const members = useQueries({
    queries: organizationsToSearch.map(({ id }) => organizationMembersOptions(id)),
  })
  const invitations = useQueries({
    queries: organizationsToSearch.map(({ id }) => organizationInvitationsOptions(id)),
  })

  function matches(value: string | null) {
    return value?.toLowerCase().includes(term) ?? false
  }

  return {
    organizations: term
      ? organizationsToSearch.filter(
          (organization, index) =>
            matches(organization.name) ||
            members[index].data?.some(({ email }) => matches(email)) ||
            invitations[index].data?.some(
              ({ status, email }) => status !== 'accepted' && matches(email),
            ),
        )
      : organizations,
    isSearching:
      members.some((query) => query.isPending) || invitations.some((query) => query.isPending),
    hasEmailError:
      members.some((query) => query.isError) || invitations.some((query) => query.isError),
  }
}

export function useCreateOrganization() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: OrganizationCreate) => createOrganization(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}

export function useUpdateOrganization() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ organizationId, data }: { organizationId: number; data: OrganizationUpdate }) =>
      updateOrganization(organizationId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}

export function useAddOrganizationMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ organizationId, userId }: { organizationId: number; userId: number }) =>
      addOrganizationMember(organizationId, userId),
    onSuccess: (_response, variables) =>
      queryClient.invalidateQueries({
        queryKey: [...ORGANIZATION_QUERY_KEY, variables.organizationId, 'members'],
      }),
  })
}

export function useRemoveOrganizationMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ organizationId, userId }: { organizationId: number; userId: number }) =>
      removeOrganizationMember(organizationId, userId),
    onSuccess: (_response, variables) =>
      queryClient.invalidateQueries({
        queryKey: [...ORGANIZATION_QUERY_KEY, variables.organizationId, 'members'],
      }),
  })
}

export function useOrganizationInvitations(organizationId: number) {
  return useQuery(organizationInvitationsOptions(organizationId))
}

export function useInviteOrganizationOwner() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ organizationId, email }: { organizationId: number; email: string }) =>
      inviteOrganizationOwner(organizationId, email),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}

export function useResendOrganizationInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      organizationId,
      invitationId,
    }: {
      organizationId: number
      invitationId: number
    }) => resendOrganizationInvitation(organizationId, invitationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}

export function useRevokeOrganizationInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      organizationId,
      invitationId,
    }: {
      organizationId: number
      invitationId: number
    }) => revokeOrganizationInvitation(organizationId, invitationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}

export function useApproveOrganizationInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      organizationId,
      invitationId,
      requestId,
    }: {
      organizationId: number
      invitationId: number
      requestId: number
    }) => approveOrganizationInvitation(organizationId, invitationId, requestId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ORGANIZATION_QUERY_KEY }),
  })
}
