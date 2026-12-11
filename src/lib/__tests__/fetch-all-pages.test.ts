import { describe, expect, it, vi } from 'vitest'
import { fetchAllPages, normalizeExportRows, truncatedExportMessage } from '../fetch-all-pages'

const pagedSource = (total: number) =>
  vi.fn(async (page: number, perPage: number) => {
    const start = (page - 1) * perPage
    const items = Array.from(
      { length: Math.max(0, Math.min(perPage, total - start)) },
      (_, i) => start + i,
    )
    return { items, hasNext: start + perPage < total }
  })

describe('fetchAllPages (#71)', () => {
  it('returns every row and is not truncated when the data fits under the cap', async () => {
    const source = pagedSource(25)
    const result = await fetchAllPages(source, { perPage: 10, maxPages: 5 })
    expect(result.items).toHaveLength(25)
    expect(result.truncated).toBe(false)
    expect(source).toHaveBeenCalledTimes(3)
  })

  it('reports truncation when the server still has rows after the page cap', async () => {
    const source = pagedSource(1000)
    const result = await fetchAllPages(source, { perPage: 10, maxPages: 3 })
    expect(result.items).toHaveLength(30)
    expect(result.truncated).toBe(true)
    expect(source).toHaveBeenCalledTimes(3)
  })

  it('is not truncated when the last allowed page is exactly the last page', async () => {
    const result = await fetchAllPages(pagedSource(30), { perPage: 10, maxPages: 3 })
    expect(result.truncated).toBe(false)
  })
})

describe('export rows', () => {
  it('treats a plain row array as complete', () => {
    expect(normalizeExportRows([{ a: 1 }])).toEqual({ rows: [{ a: 1 }], truncated: false })
  })

  it('keeps the truncation flag from fetchAll', () => {
    expect(normalizeExportRows({ rows: [], truncated: true }).truncated).toBe(true)
  })

  it('tells the admin how many rows were exported and that data may be incomplete', () => {
    const message = truncatedExportMessage(20000)
    expect(message).toContain('20,000')
    expect(message).toContain('可能不完整')
  })
})
