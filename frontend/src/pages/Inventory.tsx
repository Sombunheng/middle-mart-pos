import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ClipboardList,
  History,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Warehouse,
  X,
} from 'lucide-react'

import { inventoryService } from '../services/inventoryService'
import { apiError } from '../services/customerService'
import type { InventoryRow, InventoryUnit, MovementPage, MovementType } from '../types/inventory'
import { formatUsd } from '../utils/money'

import Pagination from '../components/Pagination'
import { dateLocale, translate, useT } from '../i18n'

type StockStatus = 'ok' | 'low' | 'out'
type StatusFilter = 'all' | StockStatus | 'attention'
type Tab = 'stock' | 'movements'

function statusOf(row: InventoryRow): StockStatus {
  if (row.stock_base <= 0) return 'out'
  if (row.stock_base <= row.min_stock_base) return 'low'
  return 'ok'
}

// 53 Cans with Case ×24 -> "2 Case + 5 Can"
function breakdown(qty: number, units: InventoryUnit[]): string | null {
  if (units.length < 2 || qty <= 0) return null
  const parts: string[] = []
  let left = qty
  let usedBigUnit = false
  for (const u of [...units].sort((a, b) => b.factor - a.factor)) {
    const n = Math.floor(left / u.factor)
    if (n > 0) {
      parts.push(`${n} ${u.name_en}`)
      left -= n * u.factor
      if (u.factor > 1) usedBigUnit = true
    }
  }
  // Only worth showing when a bigger unit fits at least once
  return usedBigUnit ? parts.join(' + ') : null
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(dateLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const STATUS_BADGE: Record<StockStatus, { label: string; className: string }> = {
  ok: { label: 'In stock', className: 'bg-emerald-50 text-emerald-600' },
  low: { label: 'Low stock', className: 'bg-amber-50 text-amber-700' },
  out: { label: 'Out of stock', className: 'bg-red-50 text-red-600' },
}

const TYPE_BADGE: Record<MovementType, string> = {
  purchase: 'bg-blue-50 text-blue-700',
  sale: 'bg-slate-100 text-slate-700',
  return: 'bg-violet-50 text-violet-700',
  adjustment: 'bg-amber-50 text-amber-700',
}

export default function Inventory() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('stock')

  const [rows, setRows] = useState<InventoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState(0)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null)
  // Movements tab, optionally for one flavor
  const [historyFor, setHistoryFor] = useState<InventoryRow | null>(null)
  const [movementsKey, setMovementsKey] = useState(0) // bump to reload movements

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await inventoryService.getStock())
    } catch (err) {
      setError(apiError(err, translate('Failed to load stock.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  const activeRows = useMemo(
    () => rows.filter((r) => includeInactive || (r.variant_active && r.product_active)),
    [rows, includeInactive]
  )

  const categories = useMemo(() => {
    const map = new Map<number, string>()
    for (const r of rows) if (r.category_name) map.set(r.category_id, r.category_name)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [rows])

  const summary = useMemo(() => {
    let value = 0
    let low = 0
    let out = 0
    for (const r of activeRows) {
      if (r.stock_base > 0) value += r.stock_base * Number(r.cost_usd)
      const s = statusOf(r)
      if (s === 'low') low++
      if (s === 'out') out++
    }
    return { flavors: activeRows.length, value, low, out }
  }, [activeRows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = activeRows.filter((r) => {
      if (categoryId && r.category_id !== categoryId) return false
      const s = statusOf(r)
      if (status === 'attention' && s === 'ok') return false
      if (status !== 'all' && status !== 'attention' && s !== status) return false
      if (!q) return true
      return (
        r.product_name_en.toLowerCase().includes(q) ||
        r.product_name_km.includes(q) ||
        r.product_sku.toLowerCase().includes(q) ||
        r.variant_name.toLowerCase().includes(q) ||
        r.variant_sku.toLowerCase().includes(q) ||
        (r.barcode ?? '').toLowerCase().includes(q)
      )
    })
    // Problems first when looking at problems
    if (status === 'attention') {
      list.sort((a, b) => a.stock_base - a.min_stock_base - (b.stock_base - b.min_stock_base))
    }
    return list
  }, [activeRows, search, categoryId, status])

  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, lastPage)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const pickStatus = (s: StatusFilter) => {
    setStatus((current) => (current === s && s !== 'all' ? 'all' : s))
    setPage(1)
    setTab('stock')
  }

  const handleAdjust = async (row: InventoryRow, qtyBase: number, note: string) => {
    await inventoryService.adjust(row.variant_id, qtyBase, note)
    const after = row.stock_base + qtyBase
    setNotice({
      type: 'ok',
      text: `${row.product_name_en} · ${row.variant_name}: ${qtyBase > 0 ? '+' : ''}${qtyBase} ${
        row.base_unit ?? ''
      } → now ${after}.`,
    })
    setAdjusting(null)
    setMovementsKey((k) => k + 1)
    await load()
  }

  const showHistory = (row: InventoryRow | null) => {
    setHistoryFor(row)
    setTab('movements')
  }

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Inventory')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('Stock on hand for every flavor, stock adjustments and movement history.')}
        </p>
      </div>

      {/* Summary (click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label={t('Flavors tracked')}
          value={loading ? undefined : String(summary.flavors)}
          hint={t('Show all')}
          active={tab === 'stock' && status === 'all'}
          onClick={() => pickStatus('all')}
        />
        <Stat
          label={t('Stock value (at cost)')}
          value={loading ? undefined : formatUsd(summary.value)}
          valueClass="text-blue-600"
          hint={t('Total of stock × cost')}
        />
        <Stat
          label={t('Low stock')}
          value={loading ? undefined : String(summary.low)}
          valueClass={summary.low ? 'text-amber-600' : 'text-emerald-600'}
          hint={status === 'low' ? translate('Showing these') : translate('Show these')}
          active={tab === 'stock' && status === 'low'}
          onClick={() => pickStatus('low')}
        />
        <Stat
          label={t('Out of stock')}
          value={loading ? undefined : String(summary.out)}
          valueClass={summary.out ? 'text-red-500' : 'text-emerald-600'}
          hint={status === 'out' ? translate('Showing these') : translate('Show these')}
          active={tab === 'stock' && status === 'out'}
          onClick={() => pickStatus('out')}
        />
      </div>

      {notice && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 sm:w-fit">
        <TabButton active={tab === 'stock'} onClick={() => setTab('stock')} icon={<Warehouse size={16} />}>
          {t('Stock levels')}
        </TabButton>
        <TabButton active={tab === 'movements'} onClick={() => showHistory(historyFor)} icon={<History size={16} />}>
          {t('Movement history')}
        </TabButton>
      </div>

      {tab === 'stock' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {/* Filters */}
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:p-5 xl:flex-row xl:items-center">
            <div>
              <h2 className="font-bold text-slate-800">{t('Stock levels')}</h2>
              <p className="mt-1 text-xs text-slate-400">{loading ? 'Loading…' : `${filtered.length} flavors found`}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
                <Search size={17} className="shrink-0 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder={t('Product, flavor, SKU or barcode…')}
                  className="w-full text-sm outline-none"
                />
              </div>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(Number(e.target.value))
                  setPage(1)
                }}
                className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                aria-label={t('Category')}
              >
                <option value={0}>{t('All Categories')}</option>
                {categories.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as StatusFilter)
                  setPage(1)
                }}
                className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                aria-label={t('Stock status')}
              >
                <option value="all">{t('All stock')}</option>
                <option value="attention">{t('Needs attention')}</option>
                <option value="ok">{t('In stock')}</option>
                <option value="low">{t('Low stock')}</option>
                <option value="out">{t('Out of stock')}</option>
              </select>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => {
                    setIncludeInactive(e.target.checked)
                    setPage(1)
                  }}
                  className="h-4 w-4 accent-blue-600"
                />
                {t('Show inactive')}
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

          {loading && rows.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">{t('Loading stock…')}</div>
          ) : error ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
                {t('Try again')}
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Warehouse size={40} className="mx-auto text-slate-300" />
              <p className="mt-3 font-medium text-slate-600">{t('Nothing found')}</p>
              <p className="mt-1 text-sm text-slate-400">
                {status === 'all' ? translate('Try another search or category.') : translate('Nice — nothing matches this check.')}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                      <th className="px-5 py-4">{t('Product · Flavor')}</th>
                      <th className="hidden px-5 py-4 lg:table-cell">{t('Category')}</th>
                      <th className="px-5 py-4 text-right">{t('On hand')}</th>
                      <th className="hidden px-5 py-4 text-right md:table-cell">{t('Min')}</th>
                      <th className="hidden px-5 py-4 text-right md:table-cell">{t('Value')}</th>
                      <th className="px-5 py-4">{t('Status')}</th>
                      <th className="px-5 py-4 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((r) => {
                      const s = statusOf(r)
                      const split = breakdown(r.stock_base, r.units)
                      const inactive = !r.variant_active || !r.product_active
                      return (
                        <tr key={r.variant_id} className="border-b border-slate-50 hover:bg-slate-50">
                          <td className="px-5 py-3">
                            <Link
                              to={`/products/${r.product_id}`}
                              className="font-semibold text-slate-800 hover:text-blue-600"
                            >
                              {r.product_name_en}
                            </Link>
                            <span className="text-slate-500"> · {r.variant_name}</span>
                            <p className="text-xs text-slate-400">
                              {r.barcode || r.variant_sku}
                              {inactive && <span className="ml-2 text-red-500">{t('Inactive')}</span>}
                            </p>
                          </td>
                          <td className="hidden px-5 py-3 text-slate-600 lg:table-cell">{r.category_name ?? '—'}</td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <span
                              className={`font-bold ${
                                s === 'out' ? 'text-red-600' : s === 'low' ? 'text-amber-600' : 'text-slate-800'
                              }`}
                            >
                              {r.stock_base}
                            </span>{' '}
                            <span className="text-xs text-slate-500">{r.base_unit}</span>
                            {split && <p className="text-xs text-slate-400">{split}</p>}
                          </td>
                          <td className="hidden px-5 py-3 text-right text-slate-500 md:table-cell">{r.min_stock_base}</td>
                          <td className="hidden whitespace-nowrap px-5 py-3 text-right text-slate-600 md:table-cell">
                            {r.stock_base > 0 ? formatUsd(r.stock_base * Number(r.cost_usd)) : '—'}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE[s].className}`}
                            >
                              {t(STATUS_BADGE[s].label)}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => setAdjusting(r)}
                                className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                title={t('Adjust stock')}
                              >
                                <SlidersHorizontal size={14} /> {t('Adjust')}
                              </button>
                              <button
                                onClick={() => showHistory(r)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                                title={t('Movement history')}
                                aria-label={t('History of {name}', { name: `${r.product_name_en} ${r.variant_name}` })}
                              >
                                <History size={17} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={currentPage}
                pageSize={pageSize}
                total={filtered.length}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setPage(1)
                }}
              />
            </>
          )}
        </div>
      ) : (
        <MovementsPanel
          key={`${historyFor?.variant_id ?? 'all'}-${movementsKey}`}
          variant={historyFor}
          onClearVariant={() => setHistoryFor(null)}
        />
      )}

      {adjusting && (
        <AdjustModal
          row={adjusting}
          onSave={(qty, note) => handleAdjust(adjusting, qty, note)}
          onClose={() => setAdjusting(null)}
        />
      )}
    </div>
  )
}

// ---------------- Movement history ----------------

function MovementsPanel({ variant, onClearVariant }: { variant: InventoryRow | null; onClearVariant: () => void }) {
  const t = useT()
  const [result, setResult] = useState<MovementPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [type, setType] = useState<MovementType | ''>('')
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
      const data = await inventoryService.getMovements({
        page,
        page_size: pageSize,
        variant_id: variant?.variant_id,
        type: type || undefined,
        q: search,
        date_from: dateFrom,
        date_to: dateTo,
      })
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load movements.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, variant, type, search, dateFrom, dateTo])

  useEffect(() => {
    load()
  }, [load])

  // Search after the user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const items = result?.items ?? []
  const inputClass = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none'

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="space-y-4 border-b border-slate-100 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-800">{t('Movement history')}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {result ? t('{n} movements', { n: result.total }) : t('Loading…')}
            </p>
          </div>
          {variant && (
            <span className="flex items-center gap-2 rounded-full bg-blue-50 py-1 pl-3 pr-1 text-sm text-blue-700">
              {variant.product_name_en} · {variant.variant_name}
              <button
                onClick={onClearVariant}
                className="rounded-full p-1 hover:bg-blue-100"
                aria-label={t('Show all flavors')}
                title={t('Show all flavors')}
              >
                <X size={14} />
              </button>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
          {!variant && (
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('Product, flavor, barcode or note…')}
                className="w-full text-sm outline-none"
              />
            </div>
          )}
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as MovementType | '')
              setPage(1)
            }}
            className={inputClass}
            aria-label={t('Type')}
          >
            <option value="">{t('All types')}</option>
            <option value="purchase">{t('Purchase')}</option>
            <option value="sale">{t('Sale')}</option>
            <option value="return">{t('Return')}</option>
            <option value="adjustment">{t('Adjustment')}</option>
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
        <div className="py-16 text-center text-sm text-slate-400">{t('Loading movements…')}</div>
      ) : error ? (
        <div className="p-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
            {t('Try again')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 text-center">
          <ClipboardList size={40} className="mx-auto text-slate-300" />
          <p className="mt-3 font-medium text-slate-600">{t('No movements found')}</p>
          <p className="mt-1 text-sm text-slate-400">{t('Try another type or date range.')}</p>
        </div>
      ) : (
        <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="px-5 py-4">{t('Date')}</th>
                  {!variant && <th className="px-5 py-4">{t('Product · Flavor')}</th>}
                  <th className="px-5 py-4">{t('Type')}</th>
                  <th className="px-5 py-4 text-right">{t('Qty')}</th>
                  <th className="hidden px-5 py-4 md:table-cell">{t('Note')}</th>
                  <th className="hidden px-5 py-4 lg:table-cell">{t('By')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">{formatDateTime(m.created_at)}</td>
                    {!variant && (
                      <td className="px-5 py-3">
                        <Link to={`/products/${m.product_id}`} className="font-medium text-slate-800 hover:text-blue-600">
                          {m.product_name_en}
                        </Link>
                        <span className="text-slate-500"> · {m.variant_name}</span>
                      </td>
                    )}
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${TYPE_BADGE[m.type]}`}>
                        {t(m.type)}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3 text-right font-bold ${
                        m.qty_base > 0 ? 'text-emerald-600' : 'text-red-500'
                      }`}
                    >
                      {m.qty_base > 0 ? `+${m.qty_base}` : m.qty_base}
                    </td>
                    <td className="hidden max-w-xs px-5 py-3 text-slate-500 md:table-cell">
                      <p className="line-clamp-2">
                        {m.note || (m.ref_table && m.ref_id ? `${m.ref_table} #${m.ref_id}` : '—')}
                      </p>
                    </td>
                    <td className="hidden px-5 py-3 text-slate-500 lg:table-cell">{m.user_name ?? '—'}</td>
                  </tr>
                ))}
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
              pageSizeOptions={[20, 50, 100, 200]}
            />
          )}
        </div>
      )}
    </div>
  )
}

// ---------------- Adjust stock popup ----------------

type AdjustMode = 'add' | 'remove' | 'count'

const REASONS: Record<AdjustMode, string[]> = {
  add: ['Received without purchase', 'Found in stock', 'Customer return', 'Other'],
  remove: ['Damaged', 'Expired', 'Lost / stolen', 'Own use', 'Other'],
  count: ['Stock count'],
}

function AdjustModal({
  row,
  onSave,
  onClose,
}: {
  row: InventoryRow
  onSave: (qtyBase: number, note: string) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const units = row.units.length ? row.units : [{ name_en: row.base_unit ?? 'unit', name_km: '', factor: 1 }]

  const [mode, setMode] = useState<AdjustMode>('add')
  const [qty, setQty] = useState('')
  const [unitIndex, setUnitIndex] = useState(0)
  const [reason, setReason] = useState(REASONS.add[0])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const changeMode = (m: AdjustMode) => {
    setMode(m)
    setReason(REASONS[m][0])
    setError('')
  }

  const amount = Number(qty)
  const validAmount = qty.trim() !== '' && Number.isInteger(amount) && amount >= 0
  const inBase = validAmount ? amount * units[unitIndex].factor : 0
  // Change to stock in base units
  const delta = mode === 'add' ? inBase : mode === 'remove' ? -inBase : inBase - row.stock_base
  const after = row.stock_base + delta

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!validAmount || (mode !== 'count' && amount === 0)) {
      setError(mode === 'count' ? translate('Enter the quantity you counted (0 or more).') : translate('Enter a whole number above 0.'))
      return
    }
    if (delta === 0) {
      setError(translate('The counted stock matches the system — nothing to change.'))
      return
    }
    if (after < 0) {
      setError(`You can't remove more than is in stock (${row.stock_base} ${row.base_unit ?? ''}).`)
      return
    }
    if (reason === 'Other' && !note.trim()) {
      setError(translate('Write a short note for "Other".'))
      return
    }

    const unitText = units[unitIndex].factor > 1 ? ` (${amount} ${units[unitIndex].name_en})` : ''
    const parts = [
      mode === 'count' ? `Stock count: counted ${inBase}, system had ${row.stock_base}${unitText}` : `${reason}${unitText}`,
      note.trim(),
    ].filter(Boolean)

    setSaving(true)
    try {
      await onSave(delta, parts.join(' — '))
    } catch (err) {
      setError(apiError(err, translate('Could not adjust the stock.')))
      setSaving(false)
    }
  }

  const modeButton = (m: AdjustMode, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => changeMode(m)}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
        mode === m ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
    >
      {icon} {t(label)}
    </button>
  )

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Adjust Stock')}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {row.product_name_en} · <b>{row.variant_name}</b>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={t('Close')}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto p-5">
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {modeButton('add', 'Add', <ArrowUpCircle size={16} />)}
              {modeButton('remove', 'Remove', <ArrowDownCircle size={16} />)}
              {modeButton('count', 'Stock count', <ClipboardList size={16} />)}
            </div>

            <div>
              <label className={labelClass}>
                {mode === 'count' ? t('Quantity counted on the shelf') : mode === 'add' ? t('Quantity to add') : t('Quantity to remove')}
              </label>
              <div className="flex gap-2">
                <input
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  type="number"
                  min={0}
                  step={1}
                  placeholder="0"
                  disabled={saving}
                  autoFocus
                  className={inputClass}
                />
                {units.length > 1 && (
                  <select
                    value={unitIndex}
                    onChange={(e) => setUnitIndex(Number(e.target.value))}
                    disabled={saving}
                    className="rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none"
                    aria-label={t('Unit')}
                  >
                    {units.map((u, i) => (
                      <option key={u.name_en} value={i}>
                        {u.name_en}
                        {u.factor > 1 ? ` (×${u.factor})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Before -> after */}
            <div className="grid grid-cols-3 items-center rounded-lg bg-slate-50 p-3 text-center text-sm">
              <div>
                <p className="text-xs text-slate-500">{t('Now')}</p>
                <p className="font-bold text-slate-800">{row.stock_base}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t('Change')}</p>
                <p className={`font-bold ${delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                  {delta > 0 ? `+${delta}` : delta}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t('After')}</p>
                <p className={`font-bold ${after < 0 ? 'text-red-600' : 'text-slate-800'}`}>{after}</p>
              </div>
              <p className="col-span-3 mt-1 text-xs text-slate-400">{t('in {unit}', { unit: row.base_unit ?? t('base units') })}</p>
            </div>

            {mode !== 'count' && (
              <div>
                <label className={labelClass}>{t('Reason')}</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={saving}
                  className={inputClass}
                >
                  {REASONS[mode].map((r) => (
                    <option key={r} value={r}>{t(r)}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className={labelClass}>
                {t('Note')}{' '}
                <span className="font-normal text-slate-400">{reason === 'Other' ? t('(required)') : t('(optional)')}</span>
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder={t('e.g. 2 cans dented in delivery')}
                disabled={saving}
                className={inputClass}
              />
            </div>

            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          </div>

          <div className="flex gap-2 border-t border-slate-100 p-5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? t('Saving…') : t('Save adjustment')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ---------------- Small pieces ----------------

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold sm:flex-none ${
        active ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
    >
      {icon} {children}
    </button>
  )
}

function Stat({
  label,
  value,
  valueClass = 'text-slate-900',
  hint,
  active = false,
  onClick,
}: {
  label: string
  value: string | undefined
  valueClass?: string
  hint?: string
  active?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
      {hint && <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">{hint}</p>}
    </>
  )
  if (!onClick) {
    return <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">{body}</div>
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 hover:shadow-sm sm:p-5 ${
        active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
      }`}
    >
      {body}
    </button>
  )
}
