import { expect, it, vi } from 'vitest'
import { listLLMModels } from '../admin'
import apiClient from '../client'

it('excludes retired providers from model options even when legacy rows are still active', async () => {
  const retained = ['openai', 'anthropic', 'gemini', 'cloudflare', 'nvidia', 'openrouter']
  const legacy = ['groq', 'cerebras', 'ollama_cloud', 'ollama']
  const models = [...legacy, ...retained].map((provider, id) => ({
    id,
    provider,
    is_active: provider !== 'nvidia',
  }))
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { data: models } })
  const result = await listLLMModels()
  expect(result.data.data.map((m) => m.provider)).toEqual(retained)
})
