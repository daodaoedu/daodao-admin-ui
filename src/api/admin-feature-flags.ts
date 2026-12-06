import apiClient from './client'
import type { AdminFeatureFlag, ApiResponse, FeatureFlagCreate, FeatureFlagUpdate } from './types'

const BASE = '/daodao-server/api/v1/admin/feature-flags'
export const listFeatureFlags = () => apiClient.get<ApiResponse<AdminFeatureFlag[]>>(BASE)
export const createFeatureFlag = (body: FeatureFlagCreate) =>
  apiClient.post<ApiResponse<AdminFeatureFlag>>(BASE, body)
export const updateFeatureFlag = (key: string, body: FeatureFlagUpdate) =>
  apiClient.patch<ApiResponse<AdminFeatureFlag>>(`${BASE}/${encodeURIComponent(key)}`, body)
