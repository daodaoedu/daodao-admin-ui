import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFeatureFlag, listFeatureFlags, updateFeatureFlag } from '@/api/admin-feature-flags'
import type { FeatureFlagCreate, FeatureFlagUpdate } from '@/api/types'

const queryKey = ['admin', 'feature-flags']

export function useFeatureFlags() {
  return useQuery({
    queryKey,
    queryFn: async () => {
      const response = await listFeatureFlags()
      if (!response.data.success || !Array.isArray(response.data.data))
        throw new Error('無法讀取功能設定')
      return response.data.data
    },
  })
}

export function useUpdateFeatureFlag() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ key, body }: { key: string; body: FeatureFlagUpdate }) => {
      const response = await updateFeatureFlag(key, body)
      if (!response.data.success) throw new Error('儲存失敗')
      return response.data.data
    },
    onSuccess: () => client.invalidateQueries({ queryKey }, { throwOnError: true }),
  })
}

export function useCreateFeatureFlag() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (body: FeatureFlagCreate) => {
      const response = await createFeatureFlag(body)
      if (!response.data.success) throw new Error('登錄失敗')
      return response.data.data
    },
    onSuccess: () => client.invalidateQueries({ queryKey }, { throwOnError: true }),
  })
}
