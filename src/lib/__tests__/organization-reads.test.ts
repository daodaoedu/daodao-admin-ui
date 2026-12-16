import { afterEach, expect, it, vi } from 'vitest'
import { waitForOrganizationRead } from '../organization-reads'

afterEach(() => {
  vi.useRealTimers()
})

it('paces list, email search and refresh together, skipping abandoned reads', async () => {
  vi.useFakeTimers()
  const client = {}
  const active = new AbortController()
  const abandoned = new AbortController()
  const started: number[] = []
  const start = Date.now()
  const reads = Array.from({ length: 138 }, (_, i) =>
    waitForOrganizationRead(client, i === 100 ? abandoned.signal : active.signal).then(() =>
      started.push(Date.now() - start),
    ),
  )
  const results = Promise.allSettled(reads)
  abandoned.abort()
  await vi.advanceTimersByTimeAsync(0)
  expect(started.length).toBeGreaterThan(0)
  expect(started.length).toBeLessThan(100)
  await vi.advanceTimersByTimeAsync(1000)
  expect(started.length).toBeLessThan(120)
  await vi.advanceTimersByTimeAsync(5000)
  expect(started).toHaveLength(137)
  expect((await results)[100].status).toBe('rejected')
  expect(vi.getTimerCount()).toBe(0)
})
