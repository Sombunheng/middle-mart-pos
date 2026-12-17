import { ChevronLeft, ChevronRight } from 'lucide-react'

import { useT } from '../i18n'

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
}

// Page numbers to show, with '…' for gaps: 1 … 4 5 6 … 12
function pageList(current: number, last: number): (number | '…')[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)

  const pages: (number | '…')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(last - 1, current + 1)

  if (start > 2) pages.push('…')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < last - 1) pages.push('…')
  pages.push(last)

  return pages
}

export default function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
}: PaginationProps) {
  const t = useT()
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  const navButton =
    'flex h-9 min-w-9 items-center justify-center rounded-lg border border-slate-200 px-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:px-5">
      {/* Summary + page size */}
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <span>
          {t('{from}–{to} of {total}', { from, to, total })}
        </span>
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none"
            aria-label={t('Rows per page')}
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {t('{n} / page', { n: size })}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Page buttons */}
      <nav className="flex items-center gap-1" aria-label={t('Pagination')}>
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className={navButton}
          aria-label={t('Previous page')}
        >
          <ChevronLeft size={16} />
        </button>

        {/* Phones: compact "3 / 12" */}
        <span className="px-3 text-sm font-medium text-slate-600 sm:hidden">
          {page} / {lastPage}
        </span>

        {/* Larger screens: page numbers */}
        <div className="hidden items-center gap-1 sm:flex">
          {pageList(page, lastPage).map((p, i) =>
            p === '…' ? (
              <span key={`gap-${i}`} className="px-1 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={p}
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={
                  p === page
                    ? 'flex h-9 min-w-9 items-center justify-center rounded-lg bg-blue-600 px-2 text-sm font-semibold text-white'
                    : navButton
                }
              >
                {p}
              </button>
            )
          )}
        </div>

        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= lastPage}
          className={navButton}
          aria-label={t('Next page')}
        >
          <ChevronRight size={16} />
        </button>
      </nav>
    </div>
  )
}
