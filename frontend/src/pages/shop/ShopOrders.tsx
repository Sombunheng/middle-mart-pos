import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Bike, CheckCircle2, MapPin, Phone, RefreshCw, Store } from 'lucide-react'

import { apiError } from '../../services/customerService'
import { shopService } from '../../services/shopService'
import { useShopCustomer } from '../../stores/shop'
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL, type OnlineOrder, type OrderStatus } from '../../types/shop'
import { formatUsd } from '../../utils/money'
import { useShopContext } from './shopContext'

const STEPS: OrderStatus[] = ['pending', 'confirmed', 'ready', 'completed']
const STEP_LABEL: Record<string, string> = {
  pending: 'Sent',
  confirmed: 'Confirmed',
  ready: 'Ready',
  completed: 'Received',
}

export default function ShopOrders() {
  const customer = useShopCustomer((s) => s.customer)
  const signOut = useShopCustomer((s) => s.signOut)
  const { info } = useShopContext()
  const [params] = useSearchParams()
  const placed = params.get('placed')

  const [orders, setOrders] = useState<OnlineOrder[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      setOrders(await shopService.myOrders())
      setError('')
    } catch (err) {
      if ((err as { response?: { status?: number } })?.response?.status === 401) signOut()
      else setError(apiError(err, 'Could not load your orders.'))
    }
  }, [signOut])

  useEffect(() => {
    if (customer) load()
  }, [customer, load])

  if (!customer) return <Navigate to="/shop/account?next=/shop/orders" replace />

  const cancel = async (order: OnlineOrder) => {
    if (!window.confirm(`Cancel order ${order.order_no}?`)) return
    setBusy(order.id)
    try {
      const updated = await shopService.cancel(order.id)
      setOrders((list) => list?.map((o) => (o.id === updated.id ? updated : o)) ?? null)
    } catch (err) {
      setError(apiError(err, 'Could not cancel the order.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {placed && orders?.find((o) => o.order_no === placed)?.status === 'pending' && (
        <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
          <CheckCircle2 className="shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">Thank you! Order {placed} was sent.</p>
            <p>The shop will call you to confirm. You pay when you receive it.</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">ការកម្ម៉ង់របស់ខ្ញុំ · My orders</h1>
        <button onClick={load} aria-label="Refresh" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
          <RefreshCw size={18} />
        </button>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!orders ? (
        <div className="h-40 animate-pulse rounded-xl bg-white" />
      ) : orders.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-slate-500">You have no orders yet.</p>
          <Link to="/shop" className="mt-3 inline-block font-semibold text-blue-600">
            Start shopping
          </Link>
        </div>
      ) : (
        orders.map((o) => {
          const step = STEPS.indexOf(o.status)
          return (
            <article key={o.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 p-4">
                <div>
                  <p className="font-bold text-slate-900">{o.order_no}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(o.created_at).toLocaleString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ORDER_STATUS_BADGE[o.status]}`}>
                  {ORDER_STATUS_LABEL[o.status]}
                </span>
              </header>

              {o.status !== 'cancelled' && (
                <ol className="flex items-center gap-1 px-4 pt-4" aria-label="Order progress">
                  {STEPS.map((s, i) => (
                    <li key={s} className="flex flex-1 flex-col items-center gap-1">
                      <span className={`h-1.5 w-full rounded-full ${i <= step ? 'bg-blue-600' : 'bg-slate-200'}`} />
                      <span className={`text-[11px] ${i <= step ? 'font-semibold text-blue-700' : 'text-slate-400'}`}>
                        {STEP_LABEL[s]}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {o.status === 'cancelled' && o.cancel_reason && (
                <p className="mx-4 mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Reason: {o.cancel_reason}</p>
              )}

              <ul className="space-y-1.5 p-4 text-sm">
                {o.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3">
                    <span className="text-slate-700">
                      {i.qty} × {i.product_name_km || i.product_name_en}
                      <span className="text-slate-400">
                        {' '}
                        · {i.variant_name} · {i.unit_name_km || i.unit_name_en}
                      </span>
                    </span>
                    <span className="shrink-0 text-slate-600">{formatUsd(i.line_total_usd)}</span>
                  </li>
                ))}
              </ul>

              <footer className="space-y-2 border-t border-slate-100 p-4 text-sm">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>{o.final_total_usd ? 'Paid' : 'Total'}</span>
                  <span>{formatUsd(o.final_total_usd ?? o.subtotal_usd)}</span>
                </div>
                <p className="flex items-start gap-1.5 text-slate-500">
                  {o.fulfillment === 'delivery' ? (
                    <>
                      <Bike size={16} className="mt-0.5 shrink-0" /> Delivery to {o.address}
                      {o.map_url && (
                        <a href={o.map_url} target="_blank" rel="noreferrer" className="ml-1 text-blue-600">
                          <MapPin size={14} className="inline" /> map
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <Store size={16} className="mt-0.5 shrink-0" /> Pick up at the shop
                    </>
                  )}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {o.status === 'pending' && (
                    <button
                      onClick={() => cancel(o)}
                      disabled={busy === o.id}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      Cancel order
                    </button>
                  )}
                  {['confirmed', 'ready'].includes(o.status) && info?.phone && (
                    <a
                      href={`tel:${info.phone.replace(/\s/g, '')}`}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600"
                    >
                      <Phone size={14} /> Call the shop to change it
                    </a>
                  )}
                </div>
              </footer>
            </article>
          )
        })
      )}
    </div>
  )
}
