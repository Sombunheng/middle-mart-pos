import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bike, Minus, Package, Plus, ShoppingBag, Store, Trash2 } from 'lucide-react'

import ConfirmDialog from '../../components/ConfirmDialog'
import { apiError } from '../../services/customerService'
import { fileUrl } from '../../services/api'
import { shopService } from '../../services/shopService'
import { useShopCart, useShopCustomer } from '../../stores/shop'
import type { Fulfillment, ShopProduct, ShopUnit, ShopVariant } from '../../types/shop'
import { formatUsd, round2 } from '../../utils/money'
import { useShopContext } from './shopContext'

interface ResolvedLine {
  variant_id: number
  product_unit_id: number
  qty: number
  product: ShopProduct
  variant: ShopVariant
  unit: ShopUnit
  price: number
}

const INPUT = 'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500'

export default function ShopCart() {
  const { catalog, info } = useShopContext()
  const lines = useShopCart((s) => s.lines)
  const setQty = useShopCart((s) => s.setQty)
  const clear = useShopCart((s) => s.clear)
  const customer = useShopCustomer((s) => s.customer)
  const navigate = useNavigate()

  // Match cart lines to the current catalog (items may have changed since)
  const { resolved, gone } = useMemo(() => {
    const resolved: ResolvedLine[] = []
    let gone = 0
    for (const line of lines) {
      const product = catalog?.find((p) => p.variants.some((v) => v.id === line.variant_id))
      const variant = product?.variants.find((v) => v.id === line.variant_id)
      const unit = product?.units.find((u) => u.product_unit_id === line.product_unit_id)
      const price = variant?.prices[String(line.product_unit_id)]
      if (!product || !variant || !unit || price == null) {
        gone += 1
        continue
      }
      resolved.push({ ...line, product, variant, unit, price: Number(price) })
    }
    return { resolved, gone: catalog ? gone : 0 }
  }, [lines, catalog])

  const subtotal = round2(resolved.reduce((n, l) => n + round2(l.price * l.qty), 0))
  const outOfStock = resolved.filter((l) => !l.variant.in_stock)

  const [fulfillment, setFulfillment] = useState<Fulfillment>('delivery')
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [address, setAddress] = useState(customer?.last_address ?? '')
  const [mapUrl, setMapUrl] = useState(customer?.last_map_url ?? '')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [confirmEmpty, setConfirmEmpty] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!customer) return navigate('/shop/account?next=/shop/cart')
    if (fulfillment === 'delivery' && !address.trim()) return setError('Enter the delivery address.')
    if (outOfStock.length) return setError('Remove the items that are out of stock first.')
    setSubmitting(true)
    setError('')
    try {
      const order = await shopService.placeOrder({
        fulfillment,
        contact_name: name,
        phone,
        address: fulfillment === 'delivery' ? address : null,
        map_url: fulfillment === 'delivery' && mapUrl.trim() ? mapUrl.trim() : null,
        note: note.trim() || null,
        items: resolved.map((l) => ({ variant_id: l.variant_id, product_unit_id: l.product_unit_id, qty: l.qty })),
      })
      clear()
      navigate(`/shop/orders?placed=${encodeURIComponent(order.order_no)}`)
    } catch (err) {
      setError(apiError(err, 'Could not send your order. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!lines.length) {
    return (
      <div className="py-16 text-center">
        <ShoppingBag size={48} className="mx-auto text-slate-300" />
        <p className="mt-3 font-semibold text-slate-700">Your cart is empty</p>
        <Link to="/shop" className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white">
          Start shopping
        </Link>
      </div>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
      {/* Items */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <h1 className="font-bold text-slate-900">កន្ត្រក · Cart</h1>
          <button onClick={() => setConfirmEmpty(true)} className="text-xs font-semibold text-red-500 hover:underline">
            Empty cart
          </button>
        </div>
        {gone > 0 && (
          <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            {gone} item{gone > 1 ? 's are' : ' is'} no longer sold and {gone > 1 ? 'were' : 'was'} left out.
          </p>
        )}
        {!catalog ? (
          <div className="h-40 animate-pulse" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {resolved.map((l) => {
              const img = fileUrl(l.variant.image_url || l.product.image_url)
              return (
                <li key={`${l.variant_id}-${l.product_unit_id}`} className="flex gap-3 p-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                    {img ? (
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-300">
                        <Package size={24} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800">{l.product.name_km || l.product.name_en}</p>
                    <p className="text-xs text-slate-500">
                      {l.product.variants.length > 1 && `${l.variant.name} · `}
                      {l.unit.name_km || l.unit.name_en} · {formatUsd(l.price)}
                    </p>
                    {!l.variant.in_stock && <p className="text-xs font-semibold text-red-600">Out of stock — please remove</p>}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setQty(l.variant_id, l.product_unit_id, l.qty - 1)}
                          aria-label="Less"
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600"
                        >
                          {l.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                        </button>
                        <span className="w-6 text-center font-semibold">{l.qty}</span>
                        <button
                          onClick={() => setQty(l.variant_id, l.product_unit_id, l.qty + 1)}
                          aria-label="More"
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <p className="font-bold text-slate-900">{formatUsd(round2(l.price * l.qty))}</p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 p-4">
          <span className="text-sm text-slate-500">Total</span>
          <span className="text-xl font-bold text-slate-900">{formatUsd(subtotal)}</span>
        </div>
      </section>

      {/* Checkout */}
      <form onSubmit={submit} className="space-y-4 self-start rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">Delivery</h2>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Delivery or pickup">
          {(
            [
              ['delivery', 'ដឹកជញ្ជូន', 'Deliver to me', Bike],
              ['pickup', 'មកយកផ្ទាល់', 'Pick up at shop', Store],
            ] as const
          ).map(([value, km, en, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={fulfillment === value}
              onClick={() => setFulfillment(value)}
              className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center ${
                fulfillment === value ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
              }`}
            >
              <Icon size={22} />
              <span className="text-sm font-semibold">{km}</span>
              <span className="text-xs">{en}</span>
            </button>
          ))}
        </div>

        {fulfillment === 'pickup' && info?.address && (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            Pick up at: <b>{info.address}</b>
          </p>
        )}

        {!customer ? (
          <div className="rounded-lg bg-blue-50 p-4 text-center">
            <p className="text-sm text-slate-700">Sign in or create an account with your phone number to send the order.</p>
            <Link
              to="/shop/account?next=/shop/cart"
              className="mt-3 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign in to order
            </Link>
          </div>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={150} className={INPUT} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Phone (the shop will call to confirm)</span>
              <input
                required
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={INPUT}
              />
            </label>
            {fulfillment === 'delivery' && (
              <>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Address</span>
                  <textarea
                    required
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={500}
                    placeholder="House no., street, sangkat, khan"
                    className={INPUT}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">
                    Google Maps link <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <input
                    type="url"
                    value={mapUrl}
                    onChange={(e) => setMapUrl(e.target.value)}
                    placeholder="https://maps.app.goo.gl/…"
                    className={INPUT}
                  />
                </label>
              </>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Note <span className="font-normal text-slate-400">(optional)</span>
              </span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="e.g. deliver after 5pm"
                className={INPUT}
              />
            </label>

            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Total</span>
                <span>{formatUsd(subtotal)}</span>
              </div>
              <p className="mt-1 text-xs">
                Pay when you {fulfillment === 'delivery' ? 'receive the delivery' : 'pick up'}: cash, ABA or Wing.
                {fulfillment === 'delivery' && ' Any delivery fee is confirmed by phone.'}
              </p>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={submitting || !resolved.length || !catalog}
              className="w-full rounded-xl bg-blue-600 py-3.5 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              {submitting ? 'Sending…' : 'ផ្ញើការកម្ម៉ង់ · Send order'}
            </button>
          </>
        )}
      </form>

      {confirmEmpty && (
        <ConfirmDialog
          danger
          title="Empty your cart?"
          message={
            <>
              This removes all <b>{resolved.length}</b> item{resolved.length === 1 ? '' : 's'} ({formatUsd(subtotal)}) from
              your cart.
            </>
          }
          confirmLabel="Yes, empty cart"
          cancelLabel="Keep items"
          onConfirm={() => {
            clear()
            setConfirmEmpty(false)
          }}
          onCancel={() => setConfirmEmpty(false)}
        />
      )}
    </div>
  )
}
