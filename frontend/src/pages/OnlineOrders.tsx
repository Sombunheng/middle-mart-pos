import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bike, ExternalLink, MapPin, Phone, RefreshCw, Search, ShoppingCart, Store, X } from 'lucide-react'

import Pagination from '../components/Pagination'
import { apiError } from '../services/customerService'
import { onlineOrderService, type OnlineOrderPage } from '../services/onlineOrderService'
import { ORDER_STATUS_BADGE, type OrderStatus, type StaffOnlineOrder } from '../types/shop'
import { formatUsd } from '../utils/money'
import { dateLocale, translate, useT } from '../i18n'

type Filter = 'open' | OrderStatus | 'all'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'open', label: 'To do' },
  { id: 'pending', label: 'New' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'ready', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
]

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'New',
  confirmed: 'Confirmed',
  ready: 'Ready / on the way',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function OnlineOrders() {
  const t = useT()
  const [filter, setFilter] = useState<Filter>('open')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<OnlineOrderPage | null>(null)
  const [counts, setCounts] = useState<Record<OrderStatus, number> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<StaffOnlineOrder | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [list, c] = await Promise.all([
        onlineOrderService.list({
          status: filter === 'all' ? undefined : filter,
          q: search || undefined,
          page,
          page_size: 20,
        }),
        onlineOrderService.counts(),
      ])
      setData(list)
      setCounts(c)
    } catch (err) {
      setError(apiError(err, translate('Could not load online orders.')))
    } finally {
      setLoading(false)
    }
  }, [filter, search, page])

  useEffect(() => {
    load()
  }, [load])

  // New orders arrive while the page is open
  useEffect(() => {
    const id = window.setInterval(load, 60_000)
    return () => window.clearInterval(id)
  }, [load])

  const countFor = (f: Filter): number | null => {
    if (!counts) return null
    if (f === 'open') return counts.pending + counts.confirmed + counts.ready
    if (f === 'all') return null
    return counts[f]
  }

  const replace = (order: StaffOnlineOrder) => {
    setSelected(order)
    load()
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Online Orders')}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t('Orders from the online shop. Call the customer, then open the order in the POS to take payment.')}
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href="/shop"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            <ExternalLink size={16} /> {t('Open shop')}
          </a>
          <button
            onClick={load}
            aria-label={t('Refresh')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Status">
          {FILTERS.map((f) => {
            const n = countFor(f.id)
            return (
              <button
                key={f.id}
                onClick={() => {
                  setFilter(f.id)
                  setPage(1)
                }}
                aria-pressed={filter === f.id}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  filter === f.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t(f.label)}
                {n != null && n > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-xs ${
                      f.id === 'pending' || f.id === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {n}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSearch(query.trim())
            setPage(1)
          }}
          className="relative w-full max-w-xs"
        >
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => {
              if (query.trim() !== search) {
                setSearch(query.trim())
                setPage(1)
              }
            }}
            placeholder={t('Order no., name or phone')}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
          />
        </form>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {!data ? (
          <div className="h-60 animate-pulse" />
        ) : data.items.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">
            {filter === 'open' ? translate('No orders to handle right now. 👍') : translate('No orders found.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-slate-500">
                  <th className="px-4 py-3">{t('Order')}</th>
                  <th className="px-4 py-3">{t('Customer')}</th>
                  <th className="hidden px-4 py-3 md:table-cell">{t('Delivery')}</th>
                  <th className="px-4 py-3 text-right">{t('Total')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => setSelected(o)}
                    className={`cursor-pointer border-t border-slate-50 hover:bg-slate-50 ${
                      o.status === 'pending' ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{o.order_no}</p>
                      <p className="text-xs text-slate-400">{when(o.created_at)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{o.contact_name}</p>
                      <p className="text-xs text-slate-400">{o.phone}</p>
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                      <span className="flex items-center gap-1.5">
                        {o.fulfillment === 'delivery' ? <Bike size={15} /> : <Store size={15} />}
                        {o.fulfillment === 'delivery' ? translate('Delivery') : translate('Pickup')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800">
                      {formatUsd(o.final_total_usd ?? o.subtotal_usd)}
                      <p className="text-xs font-normal text-slate-400">
                        {o.items.length === 1 ? t('1 item') : t('{n} items', { n: o.items.length })}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${ORDER_STATUS_BADGE[o.status]}`}>
                        {t(STATUS_LABEL[o.status])}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > data.page_size && (
          <div className="border-t border-slate-100 p-3">
            <Pagination page={page} pageSize={data.page_size} total={data.total} onPageChange={setPage} />
          </div>
        )}
      </div>

      {selected && <OrderDrawer order={selected} onClose={() => setSelected(null)} onChanged={replace} />}
    </div>
  )
}

function OrderDrawer({
  order,
  onClose,
  onChanged,
}: {
  order: StaffOnlineOrder
  onClose: () => void
  onChanged: (order: StaffOnlineOrder) => void
}) {
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const open = ['pending', 'confirmed', 'ready'].includes(order.status)

  const setStatus = async (status: 'confirmed' | 'ready' | 'cancelled', why?: string) => {
    setBusy(true)
    setError('')
    try {
      onChanged(await onlineOrderService.setStatus(order.id, status, why))
      setCancelling(false)
    } catch (err) {
      setError(apiError(err, translate('Could not update the order.')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t('Order {no}', { no: order.order_no })}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{order.order_no}</h2>
            <p className="text-xs text-slate-500">{t('Ordered {time}', { time: when(order.created_at) })}</p>
            <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${ORDER_STATUS_BADGE[order.status]}`}>
              {STATUS_LABEL[order.status]}
            </span>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Customer')}</h3>
            <p className="font-semibold text-slate-800">
              {order.contact_name}
              {order.customer_name && order.customer_name !== order.contact_name && (
                <span className="font-normal text-slate-400"> (account: {order.customer_name})</span>
              )}
            </p>
            <a href={`tel:${order.phone}`} className="flex items-center gap-1.5 font-medium text-blue-600">
              <Phone size={15} /> {order.phone}
            </a>
            <Link to={`/customer-ledger?customer=${order.customer_id}`} className="block text-xs text-slate-500 hover:text-blue-600">
              {t('Customer ledger →')}
            </Link>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {order.fulfillment === 'delivery' ? translate('Deliver to') : translate('Pickup')}
            </h3>
            {order.fulfillment === 'delivery' ? (
              <>
                <p className="flex items-start gap-1.5 text-slate-700">
                  <Bike size={16} className="mt-0.5 shrink-0" />
                  {order.address}
                </p>
                {order.map_url && (
                  <a
                    href={order.map_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 font-medium text-blue-600"
                  >
                    <MapPin size={15} /> {t('Open map')}
                  </a>
                )}
              </>
            ) : (
              <p className="flex items-center gap-1.5 text-slate-700">
                <Store size={16} /> {t('Customer picks up at the shop')}
              </p>
            )}
            {order.note && <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">Note: {order.note}</p>}
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Items')}</h3>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
              {order.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 p-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800">
                      {i.qty} × {i.product_name_km || i.product_name_en}
                    </p>
                    <p className="text-xs text-slate-400">
                      {i.product_name_en} · {i.variant_name} · {i.unit_name_km || i.unit_name_en} · {formatUsd(i.unit_price_usd)}
                    </p>
                  </div>
                  <span className="shrink-0 font-medium text-slate-700">{formatUsd(i.line_total_usd)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between px-1 font-semibold text-slate-900">
              <span>{t('Total when ordered')}</span>
              <span>{formatUsd(order.subtotal_usd)}</span>
            </div>
            {order.invoice_no && (
              <p className="mt-1 px-1 text-slate-600">
                {t('Sale')} <b>{order.invoice_no}</b>
                {order.final_total_usd && ` · paid ${formatUsd(order.final_total_usd)}`}
              </p>
            )}
          </section>

          {order.status === 'cancelled' && order.cancel_reason && (
            <p className="rounded-lg bg-slate-50 p-3 text-slate-600">{t('Cancelled: {reason}', { reason: order.cancel_reason ?? '' })}</p>
          )}
        </div>

        {open && (
          <div className="space-y-3 border-t border-slate-100 p-5">
            {error && <p className="text-sm text-red-600">{error}</p>}
            {cancelling ? (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  {t('Why cancel?')} <span className="font-normal text-slate-400">{t('(the customer sees this)')}</span>
                  <input
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                    placeholder={t('e.g. Customer asked to cancel')}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCancelling(false)}
                    className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm text-slate-600"
                  >
                    {t('Back')}
                  </button>
                  <button
                    disabled={busy || !reason.trim()}
                    onClick={() => setStatus('cancelled', reason.trim())}
                    className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {t('Cancel order')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  {order.status === 'pending' && (
                    <button
                      disabled={busy}
                      onClick={() => setStatus('confirmed')}
                      className="flex-1 rounded-lg border border-blue-600 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {t('Confirmed by phone')}
                    </button>
                  )}
                  {order.status === 'confirmed' && (
                    <button
                      disabled={busy}
                      onClick={() => setStatus('ready')}
                      className="flex-1 rounded-lg border border-violet-600 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50"
                    >
                      {order.fulfillment === 'delivery' ? translate('Packed / out for delivery') : translate('Ready for pickup')}
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => setCancelling(true)}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    {t('Cancel…')}
                  </button>
                </div>
                <button
                  onClick={() => navigate(`/pos?order=${order.id}`)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <ShoppingCart size={17} /> {t('Open in POS to take payment')}
                </button>
                <p className="text-center text-xs text-slate-400">
                  {t('Taking payment completes the order. Prices and stock are checked again in the POS.')}
                </p>
              </>
            )}
          </div>
        )}
      </aside>
    </>
  )
}
