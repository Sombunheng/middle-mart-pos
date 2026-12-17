import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Clock, Lock, RefreshCw } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { shiftService } from '../services/shiftService'
import { saleHistoryService } from '../services/saleHistoryService'
import { apiError } from '../services/customerService'
import type { DrawerCash, ShiftPage, ShiftSummary } from '../types/shift'
import { formatKhr, formatUsd } from '../utils/money'

import Pagination from '../components/Pagination'
import CloseShiftModal from '../components/shifts/CloseShiftModal'
import { dateLocale, translate, useT } from '../i18n'

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(dateLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function duration(from: string, to: string | null): string {
  const minutes = Math.max(0, Math.round(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 60000))
  const h = Math.floor(minutes / 60)
  const d = Math.floor(h / 24)
  if (d >= 1) return translate('{d}d {h}h', { d, h: h % 24 })
  return h ? translate('{h}h {m}m', { h, m: minutes % 60 }) : translate('{m}m', { m: minutes })
}

export default function Shifts() {
  const t = useT()
  const { user } = useAuth()

  const [result, setResult] = useState<ShiftPage | null>(null)
  const [cashiers, setCashiers] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [cashierId, setCashierId] = useState(0)
  const [openOnly, setOpenOnly] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [expanded, setExpanded] = useState<number | null>(null)
  const [closing, setClosing] = useState<ShiftSummary | null>(null)

  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await shiftService.history({
        page,
        page_size: pageSize,
        cashier_id: cashierId || undefined,
        open_only: openOnly,
        date_from: dateFrom,
        date_to: dateTo,
      })
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load shifts.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, cashierId, openOnly, dateFrom, dateTo])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    saleHistoryService.cashiers().then(setCashiers).catch(() => setCashiers([]))
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const items = result?.items ?? []
  const canSeeAll = result?.can_see_all ?? false
  const inputClass = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Shifts')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {canSeeAll ? t('Every cashier’s shifts: sales, cash expected in the drawer, and what was counted.') : t('Your shifts: sales, cash expected in the drawer, and what was counted.')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setOpenOnly((v) => !v)
            setPage(1)
          }}
          aria-pressed={openOnly}
          className={`group rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 sm:p-5 ${
            openOnly ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
          }`}
        >
          <p className="text-xs text-slate-500 sm:text-sm">{t('Open shifts')}</p>
          <p className={`mt-1 text-xl font-bold sm:text-2xl ${result?.open_count ? 'text-amber-600' : 'text-emerald-600'}`}>
            {result ? result.open_count : '–'}
          </p>
          <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">{openOnly ? 'Showing these' : 'Show these'}</p>
        </button>
        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">{t('Shifts found')}</p>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{result ? result.total : '–'}</p>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center">
          <h2 className="font-bold text-slate-800">{t('Shift list')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            {canSeeAll && (
              <select
                value={cashierId}
                onChange={(e) => {
                  setCashierId(Number(e.target.value))
                  setPage(1)
                }}
                className={`col-span-2 sm:col-span-1 ${inputClass}`}
                aria-label={t('Cashier')}
              >
                <option value={0}>{t('All cashiers')}</option>
                {cashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-500">
              {t('From')}
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setPage(1)
                }}
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              {t('To')}
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setPage(1)
                }}
                className={inputClass}
              />
            </label>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {loading && !result ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading shifts…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <Clock size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No shifts found')}</p>
            <p className="mt-1 text-sm text-slate-400">{t('Shifts are opened from the POS screen.')}</p>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="w-8 px-3 py-4" />
                    <th className="px-3 py-4">{t('Shift')}</th>
                    <th className="px-3 py-4 text-right">{t('Sales')}</th>
                    <th className="px-3 py-4 text-right">{t('Dollars ($)')}</th>
                    <th className="px-3 py-4 text-right">{t('Riel (៛)')}</th>
                    <th className="px-3 py-4 text-right">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => {
                    const open = expanded === s.id
                    const canClose = s.is_open && (canSeeAll || s.cashier_id === user?.id)
                    return (
                      <Fragment key={s.id}>
                        <tr
                          onClick={() => setExpanded(open ? null : s.id)}
                          className="cursor-pointer border-b border-slate-50 hover:bg-slate-50"
                        >
                          <td className="px-3 py-3 text-slate-400">
                            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-slate-800">
                              #{s.id} · {s.cashier_name}
                            </p>
                            <p className="text-xs text-slate-400">
                              {formatDateTime(s.opened_at)} · {duration(s.opened_at, s.closed_at)}
                              {s.is_open ? ` ${t('so far')}` : ''}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <p className="font-semibold text-slate-800">{formatUsd(s.sales_total_usd)}</p>
                            <p className="text-xs text-slate-400">{t('{n} sales', { n: s.sales_count })}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <CashCell cash={s.cash.USD} format={formatUsd} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <CashCell cash={s.cash.KHR} format={formatKhr} />
                          </td>
                          <td className="px-3 py-3 text-right">
                            {canClose ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setClosing(s)
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <Lock size={13} /> {t('Close')}
                              </button>
                            ) : s.is_open ? (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">{t('Open')}</span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                                {t('Closed')}
                              </span>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b border-slate-100 bg-slate-50/60">
                            <td />
                            <td colSpan={5} className="px-3 pb-4 pt-1">
                              <ShiftDetail s={s} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {result && result.total > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={result.total}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setPage(1)
                }}
              />
            )}
          </div>
        )}
      </div>

      {closing && (
        <CloseShiftModal
          shiftId={closing.id}
          warning={
            closing.cashier_id !== user?.id
              ? t("You are closing {name}'s shift. Count their drawer.", { name: closing.cashier_name ?? '' })
              : translate('If you are still on the POS, close the shift there instead.')
          }
          onClosed={async () => {
            setClosing(null)
            setNotice(t('Shift #{id} closed.', { id: closing.id }))
            await load()
          }}
          onClose={() => setClosing(null)}
        />
      )}
    </div>
  )
}

// Expected vs counted for one currency
function CashCell({ cash, format }: { cash: DrawerCash; format: (v: number | string) => string }) {
  const t = useT()
  if (cash.counted == null) {
    return (
      <>
        <p className="text-slate-700">{format(cash.expected)}</p>
        <p className="text-xs text-slate-400">{t('expected')}</p>
      </>
    )
  }
  const diff = Number(cash.difference)
  return (
    <>
      <p className="text-slate-700">{format(cash.counted)}</p>
      <p className={`text-xs font-semibold ${diff === 0 ? 'text-emerald-600' : diff > 0 ? 'text-blue-600' : 'text-red-600'}`}>
        {diff === 0 ? `✓ ${t('matches')}` : diff > 0 ? t('over {amount}', { amount: format(diff) }) : t('short {amount}', { amount: format(-diff) })}
      </p>
    </>
  )
}

function ShiftDetail({ s }: { s: ShiftSummary }) {
  const t = useT()
  const rows = (cash: DrawerCash, format: (v: number | string) => string) => [
    ['Opening cash', format(cash.opening)],
    ['+ Cash taken', format(cash.cash_in)],
    ['− Change given', format(cash.change_out)],
    ['= Expected', format(cash.expected)],
    ['Counted', cash.counted == null ? '—' : format(cash.counted)],
  ]
  return (
    <div className="grid gap-3 text-sm md:grid-cols-3">
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <p className="mb-1 font-semibold text-slate-700">{t('Sales')}</p>
        <p className="flex justify-between text-slate-600">
          <span>{t('Completed')}</span>
          <span>
            {s.sales_count} · {formatUsd(s.sales_total_usd)}
          </span>
        </p>
        <p className="flex justify-between text-slate-600">
          <span>{t('On credit')}</span>
          <span>{formatUsd(s.credit_usd)}</span>
        </p>
        {s.voided_count > 0 && (
          <p className="flex justify-between text-slate-500">
            <span>{t('Voided / refunded')}</span>
            <span>{s.voided_count}</span>
          </p>
        )}
        <p className="mb-1 mt-2 font-semibold text-slate-700">{t('Money taken')}</p>
        {Object.entries(s.by_method_usd).map(([m, v]) => (
          <p key={m} className="flex justify-between text-slate-600">
            <span>{t(METHOD_LABEL[m] ?? m)}</span>
            <span>{formatUsd(v)}</span>
          </p>
        ))}
        {Number(s.repayments_usd) > 0 && (
          <p className="mt-1 text-xs text-slate-400">{t('(incl. {amount} debt repaid)', { amount: formatUsd(s.repayments_usd) })}</p>
        )}
      </div>
      {(
        [
          ['Dollar drawer', s.cash.USD, formatUsd],
          ['Riel drawer', s.cash.KHR, formatKhr],
        ] as const
      ).map(([title, cash, format]) => (
        <div key={title} className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-1 font-semibold text-slate-700">{t(title)}</p>
          {rows(cash, format).map(([label, value]) => (
            <p key={label} className={`flex justify-between ${label.startsWith('=') ? 'font-semibold text-slate-800' : 'text-slate-600'}`}>
              <span>{t(label)}</span>
              <span>{value}</span>
            </p>
          ))}
          {cash.difference != null && (
            <div className="mt-1 text-right">
              <CashCell cash={cash} format={format} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
