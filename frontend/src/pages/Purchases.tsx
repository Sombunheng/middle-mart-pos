import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Plus, RefreshCw, Search, ShoppingBag, Trash2, Undo2, X } from 'lucide-react'

import { purchaseService } from '../services/purchaseService'
import { supplierService } from '../services/supplierService'
import { priceListService } from '../services/priceListService'
import { apiError } from '../services/customerService'
import type { PurchaseDetail, PurchasePage, ReceiveResult } from '../types/purchase'
import type { Supplier } from '../types/supplier'
import type { PriceListProduct, PriceListUnit, PriceListVariant } from '../types/priceList'
import { formatUsd } from '../utils/money'

import ConfirmDialog from '../components/ConfirmDialog'
import Pagination from '../components/Pagination'
import { SupplierFormModal } from './Suppliers'
import { dateLocale, translate, useT } from '../i18n'

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(dateLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Purchases() {
  const t = useT()
  const [searchParams, setSearchParams] = useSearchParams()

  const [result, setResult] = useState<PurchasePage | null>(null)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [supplierId, setSupplierId] = useState(() => Number(searchParams.get('supplier')) || 0)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // ?new=1 (e.g. from the Suppliers page) opens the receive form straight away
  const [receiving, setReceiving] = useState(() => searchParams.get('new') === '1')
  const [viewing, setViewing] = useState<number | null>(null)

  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await purchaseService.list({
        page,
        page_size: pageSize,
        supplier_id: supplierId || undefined,
        q: search,
        date_from: dateFrom,
        date_to: dateTo,
      })
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load purchases.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, supplierId, search, dateFrom, dateTo])

  const loadSuppliers = useCallback(async () => {
    try {
      setSuppliers(await supplierService.getAll())
    } catch {
      // the supplier filter just stays empty
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadSuppliers()
  }, [loadSuppliers])

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 8000)
    return () => clearTimeout(timer)
  }, [notice])

  const closeReceive = () => {
    setReceiving(false)
    if (searchParams.get('new')) {
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }

  const handleReceived = async (res: ReceiveResult) => {
    closeReceive()
    const costs = res.updated_costs
      .filter((c) => Number(c.old_cost_usd) !== Number(c.new_cost_usd))
      .map((c) => `${c.name_en} ${formatUsd(c.old_cost_usd)} → ${formatUsd(c.new_cost_usd)}`)
    setNotice({
      type: 'ok',
      text:
        `Purchase #${res.id} saved: ${res.lines} line${res.lines === 1 ? '' : 's'}, ${formatUsd(res.total_usd)}. Stock added.` +
        (costs.length ? ` Cost updated: ${costs.join(', ')}.` : ''),
    })
    setPage(1)
    await Promise.all([load(), loadSuppliers()])
  }

  const handleUndone = async (id: number) => {
    setViewing(null)
    setNotice({ type: 'ok', text: translate('Purchase #{id} undone and its stock taken back out.', { id }) })
    await load()
  }

  const items = result?.items ?? []
  const filtersOn = !!(supplierId || search || dateFrom || dateTo)
  const inputClass = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none'

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Purchases')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('Goods bought from suppliers. Saving a purchase adds the stock.')}</p>
        </div>
        <button
          onClick={() => setReceiving(true)}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> {t('Receive Goods')}
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">{filtersOn ? 'Purchases found' : 'All purchases'}</p>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{result ? result.total : '–'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">{filtersOn ? 'Total of these' : 'Total purchased'}</p>
          <p className="mt-1 text-xl font-bold text-blue-600 sm:text-2xl">{result ? formatUsd(result.total_usd) : '–'}</p>
        </div>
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-800">{t('Purchase List')}</h2>
            {filtersOn && (
              <button
                onClick={() => {
                  setSearchInput('')
                  setSupplierId(0)
                  setDateFrom('')
                  setDateTo('')
                  setPage(1)
                }}
                className="text-sm font-semibold text-blue-600 hover:underline"
              >
                {t('Clear filters')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('#ID, supplier, product or barcode…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={supplierId}
              onChange={(e) => {
                setSupplierId(Number(e.target.value))
                setPage(1)
              }}
              className={`col-span-2 sm:col-span-1 ${inputClass}`}
              aria-label={t('Supplier')}
            >
              <option value={0}>{t('All suppliers')}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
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
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading purchases…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <ShoppingBag size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No purchases found')}</p>
            <p className="mt-1 text-sm text-slate-400">
              {filtersOn ? translate('Try other filters.') : translate('Click “Receive Goods” to record your first purchase.')}
            </p>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="px-5 py-4">{t('Purchase')}</th>
                    <th className="px-5 py-4">{t('Supplier')}</th>
                    <th className="hidden px-5 py-4 text-right md:table-cell">{t('Lines')}</th>
                    <th className="px-5 py-4 text-right">{t('Total')}</th>
                    <th className="hidden px-5 py-4 lg:table-cell">{t('Received by')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setViewing(p.id)}
                      className="cursor-pointer border-b border-slate-50 hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-3">
                        <p className="font-semibold text-blue-700">#{p.id}</p>
                        <p className="text-xs text-slate-400">{formatDateTime(p.created_at)}</p>
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800">{p.supplier_name}</td>
                      <td className="hidden px-5 py-3 text-right text-slate-600 md:table-cell">{p.lines}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-slate-800">
                        {formatUsd(p.total_usd)}
                      </td>
                      <td className="hidden px-5 py-3 text-slate-500 lg:table-cell">{p.created_by_name ?? '—'}</td>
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
              />
            )}
          </div>
        )}
      </div>

      {receiving && (
        <ReceiveModal
          suppliers={suppliers}
          initialSupplierId={Number(searchParams.get('supplier')) || 0}
          onSupplierAdded={loadSuppliers}
          onSaved={handleReceived}
          onClose={closeReceive}
        />
      )}

      {viewing != null && (
        <DetailModal id={viewing} onUndone={handleUndone} onClose={() => setViewing(null)} />
      )}
    </div>
  )
}

// ---------------- Purchase detail ----------------

function DetailModal({
  id,
  onUndone,
  onClose,
}: {
  id: number
  onUndone: (id: number) => void
  onClose: () => void
}) {
  const t = useT()
  const [detail, setDetail] = useState<PurchaseDetail | null>(null)
  const [error, setError] = useState('')
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [undoing, setUndoing] = useState(false)

  useEffect(() => {
    let active = true
    purchaseService
      .detail(id)
      .then((d) => active && setDetail(d))
      .catch((err) => active && setError(apiError(err, translate('Failed to load the purchase.'))))
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmUndo && !undoing) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, confirmUndo, undoing])

  const runUndo = async () => {
    setUndoing(true)
    try {
      await purchaseService.undo(id)
      onUndone(id)
    } catch (err) {
      setError(apiError(err, translate('Could not undo the purchase.')))
      setUndoing(false)
      setConfirmUndo(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Purchase #{id}', { id })}</h2>
            {detail && (
              <p className="mt-0.5 text-sm text-slate-500">
                {detail.supplier.name} · {formatDateTime(detail.created_at)}
                {detail.created_by_name && ` · by ${detail.created_by_name}`}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={t('Close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          {!detail ? (
            !error && <p className="py-10 text-center text-sm text-slate-400">{t('Loading…')}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs text-slate-500">
                    <th className="px-4 py-2.5">{t('Product · Flavor')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Qty')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Cost / unit')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((i) => (
                    <tr key={i.id} className="border-t border-slate-50">
                      <td className="px-4 py-2.5">
                        <Link to={`/products/${i.product_id}`} className="font-medium text-slate-800 hover:text-blue-600">
                          {i.product_name_en}
                        </Link>
                        <span className="text-slate-500"> · {i.variant_name}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {i.qty} {i.unit_name}
                        {i.factor > 1 && <p className="text-xs text-slate-400">= {i.qty_base} {t('base units')}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-600">{formatUsd(i.cost_usd)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium text-slate-800">
                        {formatUsd(i.line_total_usd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50">
                    <td colSpan={3} className="px-4 py-3 text-right font-semibold text-slate-700">
                      {t('Total')}
                    </td>
                    <td className="px-4 py-3 text-right text-base font-bold text-slate-900">{formatUsd(detail.total_usd)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 p-5">
          <button
            onClick={() => setConfirmUndo(true)}
            disabled={!detail || undoing}
            className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            <Undo2 size={16} /> {t('Undo purchase')}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Close')}
          </button>
        </div>
      </div>

      {confirmUndo && (
        <ConfirmDialog
          danger
          title={t('Undo purchase #{id}?', { id })}
          message={
            <>
              {t("The purchase is deleted and its stock is taken back out. Only use this for a purchase entered by mistake. It's refused if some of that stock was already sold. Product cost prices are not changed back.")}
            </>
          }
          confirmLabel={undoing ? t('Undoing…') : t('Yes, undo')}
          onConfirm={runUndo}
          onCancel={() => !undoing && setConfirmUndo(false)}
        />
      )}
    </div>
  )
}

// ---------------- Receive goods ----------------

interface Line {
  key: string
  product: PriceListProduct
  variant: PriceListVariant
  productUnitId: number
  qty: string
  cost: string // per unit bought, USD
}

let lineCounter = 0

function unitOf(line: Line): PriceListUnit | undefined {
  return line.product.units.find((u) => u.product_unit_id === line.productUnitId)
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

function ReceiveModal({
  suppliers,
  initialSupplierId,
  onSupplierAdded,
  onSaved,
  onClose,
}: {
  suppliers: Supplier[]
  initialSupplierId: number
  onSupplierAdded: () => Promise<void>
  onSaved: (res: ReceiveResult) => void
  onClose: () => void
}) {
  const t = useT()
  const [catalog, setCatalog] = useState<PriceListProduct[]>([])
  const [catalogError, setCatalogError] = useState('')
  const [supplierId, setSupplierId] = useState(initialSupplierId)
  const [addingSupplier, setAddingSupplier] = useState(false)
  const [lines, setLines] = useState<Line[]>([])
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const [updateCost, setUpdateCost] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    priceListService
      .getAll()
      .then(setCatalog)
      .catch((err) => setCatalogError(apiError(err, translate('Could not load products.'))))
  }, [])

  // Sellable flavors with at least one unit
  const options = useMemo(() => {
    const out: { product: PriceListProduct; variant: PriceListVariant }[] = []
    for (const p of catalog) {
      if (!p.is_active || p.units.length === 0) continue
      for (const v of p.variants) if (v.is_active) out.push({ product: p, variant: v })
    }
    return out
  }, [catalog])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return options
      .filter(
        ({ product: p, variant: v }) =>
          p.name_en.toLowerCase().includes(q) ||
          p.name_km.includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          v.sku.toLowerCase().includes(q) ||
          (v.barcode ?? '').toLowerCase() === q
      )
      .slice(0, 8)
  }, [options, query])

  const addLine = (product: PriceListProduct, variant: PriceListVariant) => {
    // Suppliers usually sell the biggest unit (case / carton)
    const unit = product.units[product.units.length - 1]
    setLines((current) => {
      const same = current.find((l) => l.variant.id === variant.id && l.productUnitId === unit.product_unit_id)
      if (same) {
        return current.map((l) => (l === same ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l))
      }
      return [
        ...current,
        {
          key: `line-${++lineCounter}`,
          product,
          variant,
          productUnitId: unit.product_unit_id,
          qty: '1',
          cost: String(round4(Number(product.cost_usd) * unit.factor)),
        },
      ]
    })
    setQuery('')
    setError('')
    searchRef.current?.focus()
  }

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const q = query.trim().toLowerCase()
    if (!q) return
    // A barcode scan ends with Enter: an exact barcode wins
    const exact = options.find(({ variant }) => (variant.barcode ?? '').toLowerCase() === q)
    const pick = exact ?? (matches.length === 1 ? matches[0] : undefined)
    if (pick) addLine(pick.product, pick.variant)
    else if (matches.length === 0) setError(t('Nothing found for “{text}”.', { text: query.trim() }))
  }

  const updateLine = (key: string, patch: Partial<Line>) =>
    setLines((current) => current.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  // Switching unit keeps the same cost per base unit (e.g. $0.50/can -> $12/case of 24)
  const changeUnit = (line: Line, productUnitId: number) => {
    const oldUnit = unitOf(line)
    const newUnit = line.product.units.find((u) => u.product_unit_id === productUnitId)
    if (!oldUnit || !newUnit) return
    const perBase = (Number(line.cost) || 0) / oldUnit.factor
    updateLine(line.key, { productUnitId, cost: String(round4(perBase * newUnit.factor)) })
  }

  const total = lines.reduce((n, l) => n + (Number(l.qty) || 0) * (Number(l.cost) || 0), 0)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!supplierId) return setError('Choose the supplier.')
    if (lines.length === 0) return setError('Add at least one product.')
    for (const [i, l] of lines.entries()) {
      const qty = Number(l.qty)
      const cost = Number(l.cost)
      if (!Number.isInteger(qty) || qty < 1) return setError(`Line ${i + 1}: quantity must be a whole number, 1 or more.`)
      if (l.cost.trim() === '' || !Number.isFinite(cost) || cost < 0) return setError(`Line ${i + 1}: enter the cost.`)
    }
    setSaving(true)
    try {
      const res = await purchaseService.receive({
        supplier_id: supplierId,
        note: note.trim() || null,
        update_cost: updateCost,
        items: lines.map((l) => ({
          variant_id: l.variant.id,
          product_unit_id: l.productUnitId,
          qty: Number(l.qty),
          cost_usd: round4(Number(l.cost)),
        })),
      })
      onSaved(res)
    } catch (err) {
      setError(apiError(err, translate('Could not save the purchase.')))
      setSaving(false)
    }
  }

  const tryClose = () => {
    if (saving) return
    if (lines.length) setConfirmClose(true)
    else onClose()
  }

  const cellInput =
    'w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-full w-full flex-col bg-white shadow-xl sm:max-h-[94vh] sm:max-w-5xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h2 className="text-xl font-semibold text-slate-800">{t('Receive Goods')}</h2>
          <button
            type="button"
            onClick={tryClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={t('Close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* Supplier */}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('Supplier')} <span className="text-red-500">*</span>
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(Number(e.target.value))}
                disabled={saving}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value={0}>{t('— Choose a supplier —')}</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setAddingSupplier(true)}
              className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-sm text-slate-600 hover:border-blue-400 hover:text-blue-600"
            >
              <Plus size={15} /> {t('New supplier')}
            </button>
          </div>

          {/* Product search */}
          <div className="relative">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Add products')}</label>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
                placeholder={catalog.length ? t('Type a name or scan a barcode, then pick…') : t('Loading products…')}
                disabled={saving || !catalog.length}
                className="w-full text-sm outline-none disabled:bg-transparent"
                autoFocus
              />
            </div>
            {catalogError && <p className="mt-1 text-sm text-red-600">{catalogError}</p>}
            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {matches.map(({ product, variant }) => (
                  <li key={variant.id}>
                    <button
                      type="button"
                      onClick={() => addLine(product, variant)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-blue-50"
                    >
                      <span>
                        <b className="text-slate-800">{product.name_en}</b>
                        <span className="text-slate-500"> · {variant.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{variant.barcode || variant.sku}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Lines */}
          {lines.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
              <Package size={32} className="mx-auto text-slate-300" />
              <p className="mt-2 text-sm text-slate-500">{t('Search or scan products to add them here.')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs text-slate-500">
                    <th className="px-3 py-2.5">{t('Product · Flavor')}</th>
                    <th className="w-36 px-3 py-2.5">{t('Unit')}</th>
                    <th className="w-24 px-3 py-2.5 text-right">{t('Qty')}</th>
                    <th className="w-32 px-3 py-2.5 text-right">{t('Cost / unit ($)')}</th>
                    <th className="w-28 px-3 py-2.5 text-right">{t('Total')}</th>
                    <th className="w-10 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const unit = unitOf(l)
                    const qty = Number(l.qty) || 0
                    const cost = Number(l.cost) || 0
                    const oldPerBase = Number(l.product.cost_usd)
                    const newPerBase = unit ? cost / unit.factor : 0
                    const changed = unit && l.cost.trim() !== '' && Math.abs(newPerBase - oldPerBase) > 0.00005
                    return (
                      <tr key={l.key} className="border-t border-slate-50 align-top">
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-800">{l.product.name_en}</p>
                          <p className="text-xs text-slate-500">
                            {l.variant.name}
                            {unit && unit.factor > 1 && qty > 0 && (
                              <span className="text-slate-400">
                                {' '}
                                · adds {qty * unit.factor} {l.product.units[0]?.name_en}
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={l.productUnitId}
                            onChange={(e) => changeUnit(l, Number(e.target.value))}
                            disabled={saving}
                            className={cellInput}
                            aria-label={t('Unit')}
                          >
                            {l.product.units.map((u) => (
                              <option key={u.product_unit_id} value={u.product_unit_id}>
                                {u.name_en}
                                {u.factor > 1 ? ` ×${u.factor}` : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={l.qty}
                            onChange={(e) => updateLine(l.key, { qty: e.target.value })}
                            type="number"
                            min={1}
                            step={1}
                            disabled={saving}
                            className={`${cellInput} text-right`}
                            aria-label={t('Quantity')}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={l.cost}
                            onChange={(e) => updateLine(l.key, { cost: e.target.value })}
                            type="number"
                            min={0}
                            step="0.01"
                            disabled={saving}
                            className={`${cellInput} text-right`}
                            aria-label={t('Cost per unit')}
                          />
                          {changed && (
                            <p className={`mt-0.5 text-right text-[11px] ${newPerBase > oldPerBase ? 'text-red-500' : 'text-emerald-600'}`}>
                              was {formatUsd(oldPerBase * (unit?.factor ?? 1))}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 pt-3.5 text-right font-medium text-slate-800">
                          {formatUsd(qty * cost)}
                        </td>
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            onClick={() => setLines((c) => c.filter((x) => x.key !== l.key))}
                            disabled={saving}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            aria-label={t('Remove {name}', { name: `${l.product.name_en} ${l.variant.name}` })}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Note + options */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('Note')} <span className="font-normal text-slate-400">{t('(optional)')}</span>
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder={t('e.g. supplier invoice no. 1234')}
                disabled={saving}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm">
              <input
                type="checkbox"
                checked={updateCost}
                onChange={(e) => setUpdateCost(e.target.checked)}
                disabled={saving}
                className="mt-0.5 h-4 w-4 accent-blue-600"
              />
              <span>
                <b className="text-slate-800">{t('Update product cost prices')}</b>
                <span className="block text-xs text-slate-500">
                  {t("Sets each product's cost to what you paid here. Used for profit and below-cost warnings.")}
                </span>
              </span>
            </label>
          </div>

          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-5">
          <p className="text-sm text-slate-500">
            {lines.length} line{lines.length === 1 ? '' : 's'} · Total{' '}
            <b className="text-xl text-slate-900">{formatUsd(total)}</b>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={tryClose}
              disabled={saving}
              className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving || lines.length === 0}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? t('Saving…') : t('Save & add stock')}
            </button>
          </div>
        </div>
      </form>

      {addingSupplier && (
        <SupplierFormModal
          supplier={null}
          onSave={async (data) => {
            const created = await supplierService.create(data)
            await onSupplierAdded()
            setSupplierId(created.id)
            setAddingSupplier(false)
          }}
          onClose={() => setAddingSupplier(false)}
        />
      )}

      {confirmClose && (
        <ConfirmDialog
          danger
          title={t('Discard this purchase?')}
          message={t('The {n} line(s) you added will be lost.', { n: lines.length })}
          confirmLabel={t('Discard')}
          cancelLabel={t('Keep editing')}
          onConfirm={onClose}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </div>
  )
}
