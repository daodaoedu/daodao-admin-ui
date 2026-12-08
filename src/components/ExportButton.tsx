import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  type ExportRowsResult,
  normalizeExportRows,
  truncatedExportMessage,
} from '@/lib/fetch-all-pages'
import { cn } from '@/lib/utils'

interface ColumnConfig {
  key: string
  header: string
}

interface ExportButtonProps {
  data: Record<string, unknown>[]
  columns: ColumnConfig[]
  fileName: string
  disabled?: boolean
  fetchAll?: () => Promise<ExportRowsResult>
}

export function ExportButton({ data, columns, fileName, disabled, fetchAll }: ExportButtonProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [open])

  const handleExport = useCallback(
    async (format: 'csv' | 'xlsx') => {
      setLoading(true)
      setOpen(false)

      try {
        const { rows: exportData, truncated } = normalizeExportRows(
          fetchAll ? await fetchAll() : data,
        )

        if (exportData.length === 0) {
          alert('沒有資料可匯出')
          return
        }

        const { utils, writeFile } = await import('xlsx')
        const date = new Date().toISOString().slice(0, 10)
        const name = `${fileName}_${date}`

        const headers = columns.map((c) => c.header)
        const rows = exportData.map((row) => columns.map((c) => row[c.key] ?? ''))

        const ws = utils.aoa_to_sheet([headers, ...rows])
        const wb = utils.book_new()
        utils.book_append_sheet(wb, ws, 'Data')

        if (format === 'csv') {
          writeFile(wb, `${name}.csv`, { bookType: 'csv' })
        } else {
          writeFile(wb, `${name}.xlsx`, { bookType: 'xlsx' })
        }

        if (truncated) {
          alert(truncatedExportMessage(exportData.length))
        }
      } catch (error) {
        console.error('Export failed:', error)
        alert('匯出失敗，請稍後再試')
      } finally {
        setLoading(false)
      }
    },
    [data, columns, fileName, fetchAll],
  )

  return (
    <div className="relative" ref={ref}>
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || loading}
        onClick={() => setOpen(!open)}
        className={cn('h-9', loading && 'pointer-events-none')}
      >
        <Download className="h-4 w-4" />
        {loading ? '匯出中...' : '匯出'}
      </Button>

      {open && (
        <div className="absolute right-0 top-full z-10 mt-1 w-40 rounded-lg border border-[var(--admin-panel-border)] bg-card/90 p-4 shadow-sm p-1 shadow-md">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start px-3 py-2 text-xs"
            onClick={() => handleExport('csv')}
          >
            <FileText className="h-4 w-4" />
            CSV
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start px-3 py-2 text-xs"
            onClick={() => handleExport('xlsx')}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel (.xlsx)
          </Button>
        </div>
      )}
    </div>
  )
}
