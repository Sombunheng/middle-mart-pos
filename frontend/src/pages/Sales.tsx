import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Ban, Printer, Receipt, RefreshCw, Search, X } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { saleHistoryService } from '../services/saleHistoryService'
import { apiError } from '../services/customerService'
import type { SaleDetail, SalePage, SaleStatus } from '../types/saleHistory'
import type { CartLine, PosProduct, PosUnit, PosVariant } from '../types/pos'
import { formatKhr, formatUsd } from '../utils/money'

import Pagination from '../components/Pagination'
import ReceiptModal from '../components/pos/ReceiptModal'

const STATUS_BADGE: Record<SaleStatus, string> = {
  completed: 'bg-emerald-50 text-emerald-700',
  voided: 'bg-slate-100 text-slate-600',
  refunded: 'bg-violet-50 text-violet-700',
}

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Sales() {
  const { can } = useAuth()
  const canVoid = can('sales.void')
  const [searchParams] = useSearchParams()

  const [result, setResult] = useState<SalePage | null>(null)
  const [cashiers, setCashiers] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  // ?q=INV-… (from the ledger) and ?customer=ID pre-fill the filters
  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') ?? '')
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [customerId, setCustomerId] = useState(() => Number(searchParams.get('customer')) || 0)
  const [status, setStatus] = useState<SaleStatus | ''>('')
  const [cashierId, setCashierId] = useState(0)
  const [creditOnly, setCreditOnly] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [viewing, setViewing] = useState<number | null>(null)

  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await saleHistoryService.list({
        page,
        page_size: pageSize,
        q: search,
        status: status || undefined,
        cashier_id: cashierId || undefined,
        customer_id: customerId || undefined,
        credit_only: creditOnly,
        date_from: dateFrom,
        date_to: dateTo,
      })
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load sales.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, search, status, cashierId, customerId, creditOnly, dateFrom, dateTo])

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

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const filtersOn = !!(search || status || cashierId || customerId || creditOnly || dateFrom || dateTo)
  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setStatus('')
    setCashierId(0)
    setCustomerId(0)
    setCreditOnly(false)
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  const items = result?.items ?? []
  const inputClass = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none'
  const reset = () => setPage(1)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sales History</h1>
        <p className="mt-1 text-sm text-slate-500">Every invoice from the POS. Click one to see it, reprint it or void it.</p>
      </div>

      {/* Summary for the current filters (completed sales only) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Tile label={filtersOn ? 'Completed sales found' : 'Completed sales'} value={result ? String(result.summary.completed) : undefined} />
        <Tile label="Sales total" value={result ? formatUsd(result.summary.total_usd) : undefined} valueClass="text-blue-600" />
        <Tile
          label="Sold on credit"
          value={result ? formatUsd(result.summary.credit_usd) : undefined}
          valueClass="text-amber-700"
          active={creditOnly}
          onClick={() => {
            setCreditOnly((v) => !v)
            reset()
          }}
          hint={creditOnly ? 'Showing credit sales' : 'Show credit sales'}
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-800">Invoices</h2>
              <p className="mt-1 text-xs text-slate-400">{result ? `${result.total} invoices` : 'Loading…'}</p>
            </div>
            <div className="flex items-center gap-3">
              {customerId > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-blue-50 py-1 pl-3 pr-1 text-sm text-blue-700">
                  One customer
                  <button
                    onClick={() => {
                      setCustomerId(0)
                      reset()
                    }}
                    className="rounded-full p-1 hover:bg-blue-100"
                    aria-label="Show all customers"
                  >
                    <X size={14} />
                  </button>
                </span>
              )}
              {filtersOn && (
                <button onClick={clearFilters} className="text-sm font-semibold text-blue-600 hover:underline">
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Invoice no., customer or phone…"
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as SaleStatus | '')
                reset()
              }}
              className={inputClass}
              aria-label="Status"
            >
              <option value="">All statuses</option>
              <option value="completed">Completed</option>
              <option value="voided">Voided</option>
              <option value="refunded">Refunded</option>
            </select>
            <select
              value={cashierId}
              onChange={(e) => {
                setCashierId(Number(e.target.value))
                reset()
              }}
              className={inputClass}
              aria-label="Cashier"
            >
              <option value={0}>All cashiers</option>
              {cashiers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  reset()
                }}
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              To
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  reset()
                }}
                className={inputClass}
              />
            </label>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {loading && !result ? (
          <div className="py-16 text-center text-sm text-slate-400">Loading sales…</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <Receipt size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">No sales found</p>
            <p className="mt-1 text-sm text-slate-400">{filtersOn ? 'Try other filters.' : 'Sales made in the POS show up here.'}</p>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="px-5 py-4">Invoice</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="hidden px-5 py-4 lg:table-cell">Cashier</th>
                    <th className="hidden px-5 py-4 text-right md:table-cell">Items</th>
                    <th className="px-5 py-4 text-right">Total</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => {
                    const debt = Number(s.debt_usd)
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setViewing(s.id)}
                        className={`cursor-pointer border-b border-slate-50 hover:bg-blue-50/40 ${
                          s.status !== 'completed' ? 'text-slate-400' : ''
                        }`}
                      >
                        <td className="px-5 py-3">
                          <p className={`font-semibold ${s.status === 'completed' ? 'text-blue-700' : 'line-through'}`}>
                            {s.invoice_no}
                          </p>
                          <p className="text-xs text-slate-400">{formatDateTime(s.created_at)}</p>
                        </td>
                        <td className="px-5 py-3 text-slate-700">{s.customer_name ?? 'Walk-in'}</td>
                        <td className="hidden px-5 py-3 text-slate-500 lg:table-cell">{s.cashier_name ?? '—'}</td>
                        <td className="hidden px-5 py-3 text-right text-slate-600 md:table-cell">{s.lines}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <p className="font-semibold text-slate-800">{formatUsd(s.total_usd)}</p>
                          {debt > 0 && <p className="text-xs text-amber-700">{formatUsd(debt)} on credit</p>}
                        </td>
                        <td className="px-5 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${STATUS_BADGE[s.status]}`}>
                            {s.status}
                          </span>
                        </td>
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
                  reset()
                }}
              />
            )}
          </div>
        )}
      </div>

      {viewing != null && (
        <SaleModal
          id={viewing}
          canVoid={canVoid}
          onVoided={async (invoice, newStatus) => {
            setViewing(null)
            setNotice({
              type: 'ok',
              text: `${invoice} ${newStatus}. Stock was put back and any credit cancelled. Give back money the customer paid yourself.`,
            })
            await load()
          }}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}

// ---------------- One sale ----------------

// Rebuild the POS receipt data from a saved sale (for reprint)
function toReceiptLines(detail: SaleDetail): CartLine[] {
  return detail.items.map((i) => {
    const unit: PosUnit = {
      product_unit_id: 0,
      unit_id: i.unit_id,
      name_en: i.unit_name_en,
      name_km: i.unit_name_km,
      factor: i.factor,
      level: 0,
    }
    const variant: PosVariant = {
      id: i.variant_id,
      name: i.variant_name,
      sku: '',
      barcode: null,
      image_url: null,
      price_group_id: null,
      stock_base: 0,
    }
    const product = { id: i.product_id, name_en: i.product_name_en, name_km: i.product_name_km } as PosProduct
    return {
      key: String(i.id),
      product,
      variant,
      unit,
      qty: i.qty,
      unitPrice: Number(i.unit_price_usd),
      listPrice: Number(i.unit_price_usd),
    }
  })
}

function SaleModal({
  id,
  canVoid,
  onVoided,
  onClose,
}: {
  id: number
  canVoid: boolean
  onVoided: (invoice: string, status: string) => void
  onClose: () => void
}) {
  const [detail, setDetail] = useState<SaleDetail | null>(null)
  const [error, setError] = useState('')
  const [reprinting, setReprinting] = useState(false)
  const [voiding, setVoiding] = useState(false)

  useEffect(() => {
    let active = true
    saleHistoryService
      .detail(id)
      .then((d) => active && setDetail(d))
      .catch((err) => active && setError(apiError(err, 'Failed to load the sale.')))
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (reprinting || voiding) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, reprinting, voiding])

  const sale = detail?.sale

  if (reprinting && detail) {
    return (
      <ReceiptModal
        reprint
        sale={detail.sale}
        lines={toReceiptLines(detail)}
        cashierName={detail.cashier_name}
        customer={detail.customer}
        onNewSale={() => setReprinting(false)}
      />
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-800">
              {sale?.invoice_no ?? 'Sale'}
              {sale && (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[sale.status]}`}>
                  {sale.status}
                </span>
              )}
            </h2>
            {detail && (
              <p className="mt-0.5 text-sm text-slate-500">
                {formatDateTime(detail.sale.created_at)} · cashier {detail.cashier_name}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          {!detail || !sale ? (
            !error && <p className="py-10 text-center text-sm text-slate-400">Loading…</p>
          ) : (
            <>
              {/* Customer */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm">
                <span>
                  Customer: <b className="text-slate-800">{detail.customer?.name ?? 'Walk-in'}</b>
                  {detail.customer?.phone && <span className="text-slate-500"> · {detail.customer.phone}</span>}
                </span>
                {detail.customer && (
                  <Link
                    to={`/customer-ledger?customer=${detail.customer.id}`}
                    className="text-sm font-semibold text-blue-600 hover:underline"
                  >
                    Customer statement →
                  </Link>
                )}
              </div>

              {/* Lines */}
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-500">
                      <th className="px-4 py-2.5">Item</th>
                      <th className="px-4 py-2.5 text-right">Qty</th>
                      <th className="px-4 py-2.5 text-right">Price</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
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
                          {i.qty} {i.unit_name_en}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-600">
                          {formatUsd(i.unit_price_usd)}
                          {Number(i.discount_usd) > 0 && (
                            <p className="text-xs text-emerald-600">−{formatUsd(i.discount_usd)}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium text-slate-800">
                          {formatUsd(i.line_total_usd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals + payments */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border border-slate-100 p-4 text-sm">
                  <p className="mb-1 font-semibold text-slate-700">Payments</p>
                  {detail.payments.length === 0 ? (
                    <p className="text-slate-400">No money taken (all on credit).</p>
                  ) : (
                    detail.payments.map((p) => (
                      <p key={p.id} className="flex justify-between">
                        <span className="text-slate-600">
                          {METHOD_LABEL[p.method] ?? p.method}
                          {p.currency === 'KHR' && <span className="text-slate-400"> · {formatKhr(p.amount)}</span>}
                        </span>
                        <span className="font-medium text-slate-800">{formatUsd(p.amount_usd)}</span>
                      </p>
                    ))
                  )}
                  {Number(sale.change_amount) > 0 && (
                    <p className="flex justify-between text-slate-500">
                      <span>Change given</span>
                      <span>
                        {sale.change_currency === 'USD' ? formatUsd(sale.change_amount) : formatKhr(sale.change_amount)}
                      </span>
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 rounded-lg border border-slate-100 p-4 text-sm">
                  <Row label="Subtotal" value={formatUsd(sale.subtotal_usd)} />
                  {Number(sale.discount_usd) > 0 && <Row label="Discount" value={`−${formatUsd(sale.discount_usd)}`} />}
                  <Row label="Total" value={formatUsd(sale.total_usd)} bold />
                  <Row label="Paid" value={formatUsd(sale.paid_usd)} />
                  {Number(sale.debt_usd) > 0 && (
                    <Row label="On credit" value={formatUsd(sale.debt_usd)} className="text-amber-700" />
                  )}
                </div>
              </div>

              {/* Credit / void history for this sale */}
              {detail.ledger.length > 0 && (
                <div className="text-xs text-slate-500">
                  {detail.ledger.map((e) => (
                    <p key={e.id}>
                      {formatDateTime(e.created_at)} · {e.type.replace('_', ' ')} {formatUsd(e.amount_usd)}
                      {e.note && ` · ${e.note}`}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 p-5">
          {canVoid && sale?.status === 'completed' ? (
            <button
              onClick={() => setVoiding(true)}
              className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Ban size={16} /> Void / refund
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              onClick={() => setReprinting(true)}
              disabled={!detail}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Printer size={16} /> Reprint
            </button>
          </div>
        </div>
      </div>

      {voiding && detail && (
        <VoidModal
          detail={detail}
          onDone={(newStatus) => onVoided(detail.sale.invoice_no, newStatus)}
          onClose={() => setVoiding(false)}
        />
      )}
    </div>
  )
}

function VoidModal({
  detail,
  onDone,
  onClose,
}: {
  detail: SaleDetail
  onDone: (status: string) => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<'voided' | 'refunded'>('voided')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) return setError('Write the reason.')
    setSaving(true)
    setError('')
    try {
      await saleHistoryService.void(detail.sale.id, kind, reason.trim())
      onDone(kind)
    } catch (err) {
      setError(apiError(err, 'Could not void the sale.'))
      setSaving(false)
    }
  }

  const paid = Number(detail.sale.paid_usd)
  const debt = Number(detail.sale.debt_usd)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.stopPropagation()}>
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-slate-900">Void {detail.sale.invoice_no}?</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>All items go back into stock.</li>
          {debt > 0 && (
            <li>
              {detail.customer?.name ?? 'The customer'}'s debt goes down by <b>{formatUsd(debt)}</b>.
            </li>
          )}
          {paid > 0 && (
            <li>
              Give back the <b>{formatUsd(paid)}</b> they paid yourself — it isn't recorded as money out.
            </li>
          )}
          <li>This can't be undone.</li>
        </ul>

        <div className="mt-4 flex gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ['voided', 'Void (mistake)'],
              ['refunded', 'Refund (returned)'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setKind(v)}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold ${
                kind === v ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="mt-4 mb-1 block text-sm font-medium text-slate-700">
          Reason <span className="text-red-500">*</span>
        </label>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          autoFocus
          disabled={saving}
          placeholder="e.g. wrong items scanned"
          className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
        />
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {saving ? 'Working…' : kind === 'voided' ? 'Yes, void' : 'Yes, refund'}
          </button>
        </div>
      </form>
    </div>
  )
}

// ---------------- Small pieces ----------------

function Row({ label, value, bold = false, className = '' }: { label: string; value: string; bold?: boolean; className?: string }) {
  return (
    <p className={`flex justify-between ${bold ? 'text-base font-bold text-slate-900' : 'text-slate-600'} ${className}`}>
      <span>{label}</span>
      <span>{value}</span>
    </p>
  )
}

function Tile({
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
  if (!onClick) return <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">{body}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group col-span-2 rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 hover:shadow-sm sm:p-5 lg:col-span-1 ${
        active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
      }`}
    >
      {body}
    </button>
  )
}
