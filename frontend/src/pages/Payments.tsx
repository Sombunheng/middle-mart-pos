import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Search, Wallet } from 'lucide-react'

import { paymentService } from '../services/paymentService'
import { saleHistoryService } from '../services/saleHistoryService'
import { apiError } from '../services/customerService'
import type { PayMethod, PaymentPage } from '../types/payment'
import { formatKhr, formatUsd } from '../utils/money'

import Pagination from '../components/Pagination'
import { dateLocale, useT } from '../i18n'

const METHODS: PayMethod[] = ['cash', 'aba', 'wing', 'card']
const METHOD_LABEL: Record<PayMethod, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }
const METHOD_BADGE: Record<PayMethod, string> = {
  cash: 'bg-emerald-50 text-emerald-700',
  aba: 'bg-blue-50 text-blue-700',
  wing: 'bg-lime-50 text-lime-700',
  card: 'bg-violet-50 text-violet-700',
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(dateLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function Payments() {
  const t = useT()
  const [result, setResult] = useState<PaymentPage | null>(null)
  const [cashiers, setCashiers] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState<PayMethod | ''>('')
  const [currency, setCurrency] = useState<'USD' | 'KHR' | ''>('')
  const [kind, setKind] = useState<'sale' | 'repayment' | ''>('')
  const [cashierId, setCashierId] = useState(0)
  const [includeVoided, setIncludeVoided] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)

  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await paymentService.list({
        page,
        page_size: pageSize,
        q: search,
        method: method || undefined,
        currency: currency || undefined,
        kind: kind || undefined,
        cashier_id: cashierId || undefined,
        include_voided: includeVoided,
        date_from: dateFrom,
        date_to: dateTo,
      })
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load payments.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, search, method, currency, kind, cashierId, includeVoided, dateFrom, dateTo])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    saleHistoryService.cashiers().then(setCashiers).catch(() => setCashiers([]))
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const filtersOn = !!(search || method || currency || kind || cashierId || includeVoided || dateFrom || dateTo)
  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setMethod('')
    setCurrency('')
    setKind('')
    setCashierId(0)
    setIncludeVoided(false)
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }
  const setToday = () => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    setDateFrom(today)
    setDateTo(today)
    setPage(1)
  }

  const summary = result?.summary
  const methodTotal = (m: PayMethod) => summary?.by_method.find((x) => x.method === m)
  const items = result?.items ?? []
  const inputClass = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Payments')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('All money received: sale payments and debt repayments. Use the dates to cash up a day.')}
        </p>
      </div>

      {/* Totals: click a method to filter */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3 sm:p-5 lg:col-span-1">
          <p className="text-xs text-slate-500 sm:text-sm">{t('Total received')}</p>
          <p className="mt-1 text-xl font-bold text-blue-600 sm:text-2xl">{summary ? formatUsd(summary.total_usd) : '–'}</p>
          <p className="mt-1 text-xs text-slate-400">{result ? t('{n} payments', { n: result.total }) : ''}</p>
        </div>
        {METHODS.map((m) => {
          const mt = methodTotal(m)
          const active = method === m
          return (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMethod(active ? '' : m)
                setPage(1)
              }}
              aria-pressed={active}
              className={`group rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 sm:p-5 ${
                active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
              }`}
            >
              <p className="text-xs text-slate-500 sm:text-sm">{t(METHOD_LABEL[m])}</p>
              <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{summary ? formatUsd(mt?.amount_usd ?? 0) : '–'}</p>
              <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">
                {m === 'cash' && summary
                  ? `${formatUsd(summary.cash_by_currency.USD ?? 0)} + ${formatKhr(summary.cash_by_currency.KHR ?? 0)}`
                  : t('{n} payments', { n: mt?.count ?? 0 })}
              </p>
            </button>
          )
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-slate-800">{t('Payment list')}</h2>
            <div className="flex items-center gap-3">
              <button onClick={setToday} className="text-sm font-semibold text-slate-600 hover:text-blue-600">
                {t('Today')}
              </button>
              {filtersOn && (
                <button onClick={clearFilters} className="text-sm font-semibold text-blue-600 hover:underline">
                  {t('Clear filters')}
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-60">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('Invoice, customer or phone…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as typeof kind)
                setPage(1)
              }}
              className={inputClass}
              aria-label={t('Type')}
            >
              <option value="">{t('Sales & repayments')}</option>
              <option value="sale">{t('Sale payments')}</option>
              <option value="repayment">{t('Debt repayments')}</option>
            </select>
            <select
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value as typeof currency)
                setPage(1)
              }}
              className={inputClass}
              aria-label={t('Currency')}
            >
              <option value="">{t('$ and ៛')}</option>
              <option value="USD">{t('Dollars only')}</option>
              <option value="KHR">{t('Riel only')}</option>
            </select>
            <select
              value={cashierId}
              onChange={(e) => {
                setCashierId(Number(e.target.value))
                setPage(1)
              }}
              className={inputClass}
              aria-label={t('Taken by')}
            >
              <option value={0}>{t('All staff')}</option>
              {cashiers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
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
            <label className="flex items-center gap-2 text-sm text-slate-500">
              <input
                type="checkbox"
                checked={includeVoided}
                onChange={(e) => {
                  setIncludeVoided(e.target.checked)
                  setPage(1)
                }}
              />
              {t('Include voided sales')}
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
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading payments…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <Wallet size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No payments found')}</p>
            <p className="mt-1 text-sm text-slate-400">{filtersOn ? 'Try other filters.' : 'Payments from the POS show up here.'}</p>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="px-5 py-4">{t('Time')}</th>
                    <th className="px-5 py-4">{t('For')}</th>
                    <th className="px-5 py-4">{t('Customer')}</th>
                    <th className="px-5 py-4">{t('Method')}</th>
                    <th className="px-5 py-4 text-right">{t('Amount')}</th>
                    <th className="hidden px-5 py-4 lg:table-cell">{t('Taken by')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => {
                    const voided = p.sale_status != null && p.sale_status !== 'completed'
                    return (
                      <tr key={p.id} className={`border-b border-slate-50 ${voided ? 'text-slate-400' : ''}`}>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-500">{formatDateTime(p.created_at)}</td>
                        <td className="px-5 py-3">
                          {p.kind === 'sale' ? (
                            <Link
                              to={`/sales?q=${encodeURIComponent(p.invoice_no ?? '')}`}
                              className={`font-semibold text-blue-700 hover:underline ${voided ? 'line-through' : ''}`}
                            >
                              {p.invoice_no}
                            </Link>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                              {t('Debt repayment')}
                            </span>
                          )}
                          {voided && <span className="ml-2 text-xs capitalize">({t(p.sale_status ?? '')})</span>}
                        </td>
                        <td className="px-5 py-3">
                          {p.customer_name ? (
                            p.customer_id ? (
                              <Link
                                to={`/customer-ledger?customer=${p.customer_id}`}
                                className="text-slate-700 hover:text-blue-600"
                              >
                                {p.customer_name}
                              </Link>
                            ) : (
                              <span className="text-slate-700">{p.customer_name}</span>
                            )
                          ) : (
                            <span className="text-slate-400">{t('Walk-in')}</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${METHOD_BADGE[p.method]}`}>
                            {t(METHOD_LABEL[p.method])}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <p className="font-semibold text-slate-800">{formatUsd(p.amount_usd)}</p>
                          {p.currency === 'KHR' && (
                            <p className="text-xs text-slate-400">
                              {formatKhr(p.amount)} @ {Number(p.exchange_rate).toLocaleString()}
                            </p>
                          )}
                        </td>
                        <td className="hidden px-5 py-3 text-slate-500 lg:table-cell">{p.cashier_name ?? '—'}</td>
                      </tr>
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

      {/* Daily totals for cashing up */}
      {summary && summary.by_day.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <h2 className="font-bold text-slate-800">{t('Totals per day')}</h2>
            <p className="mt-1 text-xs text-slate-400">{t('For the filters above · last {n} days with payments', { n: summary.by_day.length })}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="px-5 py-3">{t('Day')}</th>
                  {METHODS.map((m) => (
                    <th key={m} className="px-5 py-3 text-right">
                      {t(METHOD_LABEL[m])}
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right">{t('Total')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.by_day.map((d) => (
                  <tr
                    key={d.date}
                    onClick={() => {
                      setDateFrom(d.date)
                      setDateTo(d.date)
                      setPage(1)
                    }}
                    className="cursor-pointer border-b border-slate-50 hover:bg-blue-50/40"
                    title={t("Show this day's payments")}
                  >
                    <td className="px-5 py-2.5 font-medium text-slate-700">{formatDay(d.date)}</td>
                    {METHODS.map((m) => (
                      <td key={m} className="px-5 py-2.5 text-right text-slate-600">
                        {d[m] ? formatUsd(d[m]) : <span className="text-slate-300">—</span>}
                      </td>
                    ))}
                    <td className="px-5 py-2.5 text-right font-semibold text-slate-800">{formatUsd(d.total_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
