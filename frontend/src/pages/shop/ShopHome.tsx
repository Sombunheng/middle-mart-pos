import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Minus, Package, Plus, Search, X } from 'lucide-react'

import { fileUrl } from '../../services/api'
import { useShopCart } from '../../stores/shop'
import type { ShopProduct } from '../../types/shop'
import { formatUsd } from '../../utils/money'
import { useShopContext } from './shopContext'

// Cheapest price of the smallest unit, shown on the card
function fromPrice(p: ShopProduct): { price: number; unit: string } | null {
  for (const unit of p.units) {
    const prices = p.variants
      .map((v) => v.prices[String(unit.product_unit_id)])
      .filter((v): v is string => v != null)
      .map(Number)
    if (prices.length) return { price: Math.min(...prices), unit: unit.name_km || unit.name_en }
  }
  return null
}

export default function ShopHome() {
  const { catalog, catalogError, reloadCatalog } = useShopContext()
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [picking, setPicking] = useState<ShopProduct | null>(null)
  const [added, setAdded] = useState('')

  const categories = useMemo(() => {
    const map = new Map<number, { id: number; name: string; count: number }>()
    for (const p of catalog ?? []) {
      const c = map.get(p.category_id)
      if (c) c.count += 1
      else map.set(p.category_id, { id: p.category_id, name: p.category_name_km || p.category_name || 'Other', count: 1 })
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [catalog])

  const products = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (catalog ?? []).filter(
      (p) =>
        (categoryId === 'all' || p.category_id === categoryId) &&
        (!q ||
          p.name_en.toLowerCase().includes(q) ||
          p.name_km.includes(q) ||
          p.variants.some((v) => v.name.toLowerCase().includes(q)))
    )
  }, [catalog, query, categoryId])

  if (catalogError && !catalog) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
        {catalogError}
        <button onClick={reloadCatalog} className="mt-3 block w-full font-semibold text-blue-600">
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">កម្ម៉ង់ទំនិញ · Order online</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pick your items, then choose delivery or pickup. You pay when you receive them.
        </p>
      </div>

      <div className="sticky top-[65px] z-20 -mx-4 space-y-3 bg-slate-50 px-4 pb-2 pt-1">
        <label className="relative block">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ស្វែងរក · Search products"
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
          />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: 'all' as const, name: 'ទាំងអស់ · All' }, ...categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryId(c.id)}
              aria-pressed={categoryId === c.id}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold ${
                categoryId === c.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {!catalog ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-60 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-400">No products found.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => {
            const price = fromPrice(p)
            const inStock = p.variants.some((v) => v.in_stock)
            const img = fileUrl(p.image_url)
            return (
              <button
                key={p.id}
                onClick={() => setPicking(p)}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-blue-300 hover:shadow"
              >
                <div className="relative aspect-square bg-slate-50">
                  {img ? (
                    <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-300">
                      <Package size={40} />
                    </div>
                  )}
                  {!inStock && (
                    <span className="absolute left-2 top-2 rounded-full bg-slate-900/70 px-2 py-0.5 text-xs font-semibold text-white">
                      Out of stock
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <p className="line-clamp-2 text-sm font-semibold text-slate-800">{p.name_km || p.name_en}</p>
                  {p.name_km && <p className="truncate text-xs text-slate-400">{p.name_en}</p>}
                  <div className="mt-auto flex items-end justify-between pt-2">
                    {price && (
                      <p className="text-sm">
                        <span className="font-bold text-blue-700">{formatUsd(price.price)}</span>
                        <span className="text-xs text-slate-400"> / {price.unit}</span>
                      </p>
                    )}
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${
                        inStock ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      <Plus size={18} />
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {picking && (
        <ProductSheet
          product={picking}
          onClose={() => setPicking(null)}
          onAdded={(text) => {
            setPicking(null)
            setAdded(text)
            window.setTimeout(() => setAdded(''), 2500)
          }}
        />
      )}

      {added && (
        <div className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg sm:bottom-6">
          <span className="flex items-center gap-2">
            <Check size={16} className="text-emerald-400" /> {added}
          </span>
          <Link to="/shop/cart" className="font-semibold text-blue-300">
            View cart
          </Link>
        </div>
      )}
    </div>
  )
}

function ProductSheet({
  product,
  onClose,
  onAdded,
}: {
  product: ShopProduct
  onClose: () => void
  onAdded: (text: string) => void
}) {
  const add = useShopCart((s) => s.add)
  const [variantId, setVariantId] = useState(
    () => (product.variants.find((v) => v.in_stock) ?? product.variants[0]).id
  )
  const variant = product.variants.find((v) => v.id === variantId)!
  const units = product.units.filter((u) => variant.prices[String(u.product_unit_id)] != null)
  const [unitId, setUnitId] = useState<number | undefined>(units[0]?.product_unit_id)
  const unit = units.find((u) => u.product_unit_id === unitId) ?? units[0]
  const [qty, setQty] = useState(1)

  const price = unit ? Number(variant.prices[String(unit.product_unit_id)]) : 0
  const img = fileUrl(variant.image_url || product.image_url)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product.name_en}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white sm:rounded-2xl"
      >
        <div className="flex gap-3 border-b border-slate-100 p-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-50">
            {img ? (
              <img src={img} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-300">
                <Package size={28} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-slate-900">{product.name_km || product.name_en}</p>
            {product.name_km && <p className="text-sm text-slate-500">{product.name_en}</p>}
            <p className="mt-1 text-lg font-bold text-blue-700">{formatUsd(price)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {product.variants.length > 1 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-700">ជម្រើស · Option</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    disabled={!v.in_stock}
                    onClick={() => {
                      setVariantId(v.id)
                      if (unit && v.prices[String(unit.product_unit_id)] == null) {
                        setUnitId(product.units.find((u) => v.prices[String(u.product_unit_id)] != null)?.product_unit_id)
                      }
                    }}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                      v.id === variantId ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {v.name}
                    {!v.in_stock && <span className="ml-1 text-xs font-normal">(out)</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {units.length > 1 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-700">ខ្នាត · Size</p>
              <div className="grid grid-cols-2 gap-2">
                {units.map((u) => (
                  <button
                    key={u.product_unit_id}
                    onClick={() => setUnitId(u.product_unit_id)}
                    className={`rounded-lg border px-3 py-2 text-left text-sm ${
                      u.product_unit_id === unit?.product_unit_id
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="block font-semibold">{u.name_km || u.name_en}</span>
                    <span className="block text-xs">
                      {formatUsd(variant.prices[String(u.product_unit_id)])}
                      {u.factor > 1 && ` · ${u.factor} pcs`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-700">ចំនួន · Quantity</p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Less"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <Minus size={18} />
              </button>
              <span className="w-8 text-center text-lg font-bold">{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(999, q + 1))}
                aria-label="More"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <Plus size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 p-4">
          <button
            disabled={!variant.in_stock || !unit}
            onClick={() => {
              if (!unit) return
              add({ variant_id: variant.id, product_unit_id: unit.product_unit_id, qty })
              onAdded(`Added ${qty} × ${product.name_km || product.name_en}`)
            }}
            className="w-full rounded-xl bg-blue-600 py-3.5 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            {variant.in_stock ? `ដាក់ក្នុងកន្ត្រក · Add to cart · ${formatUsd(price * qty)}` : 'Out of stock'}
          </button>
        </div>
      </div>
    </div>
  )
}
