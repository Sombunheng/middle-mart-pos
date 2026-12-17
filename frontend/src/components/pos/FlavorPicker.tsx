import { useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'

import type { PosProduct, PosUnit, PosVariant } from '../../types/pos'
import { formatUsd, priceFor } from '../../utils/money'
import { useT } from '../../i18n'

interface FlavorPickerProps {
  product: PosProduct
  // stock already reserved by the cart, per variant id, in base units
  reservedBase: Record<number, number>
  onAdd: (lines: { variant: PosVariant; unit: PosUnit; qty: number }[]) => void
  onClose: () => void
}

/**
 * Step 2 + 3 of selling: the cashier picked a product, now chooses the
 * selling unit (can / pack / box / carton) and types a quantity for each
 * flavor. All flavors are added to the cart in one go.
 */
export default function FlavorPicker({
  product,
  reservedBase,
  onAdd,
  onClose,
}: FlavorPickerProps) {
  const t = useT()
  const [unitId, setUnitId] = useState<number>(
    product.units[0]?.product_unit_id ?? 0
  )
  const [qty, setQty] = useState<Record<number, number>>({})
  const firstInput = useRef<HTMLInputElement>(null)

  const unit = product.units.find((u) => u.product_unit_id === unitId)

  useEffect(() => {
    firstInput.current?.focus()
    firstInput.current?.select()
  }, [unitId])

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const setFlavorQty = (variantId: number, value: number) => {
    setQty((prev) => ({ ...prev, [variantId]: Math.max(0, value || 0) }))
  }

  const summary = useMemo(() => {
    let items = 0
    let total = 0
    if (!unit) return { items, total }
    for (const variant of product.variants) {
      const q = qty[variant.id] || 0
      const price = priceFor(product.prices, variant.price_group_id, unit.product_unit_id)
      if (q > 0 && price != null) {
        items += q
        total += q * price
      }
    }
    return { items, total }
  }, [qty, unit, product])

  const handleAdd = () => {
    if (!unit) return
    const lines = product.variants
      .filter((v) => (qty[v.id] || 0) > 0)
      .filter((v) => priceFor(product.prices, v.price_group_id, unit.product_unit_id) != null)
      .map((variant) => ({ variant, unit, qty: qty[variant.id] }))
    if (lines.length) onAdd(lines)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{product.name_km || product.name_en}</h2>
            {product.name_km && <p className="text-sm text-slate-500">{product.name_en}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        {/* Unit selector */}
        <div className="border-b border-slate-100 p-5">
          <p className="mb-2 text-xs font-semibold uppercase text-slate-400">{t('Selling unit')}</p>
          <div className="flex flex-wrap gap-2">
            {product.units.map((u) => (
              <button
                key={u.product_unit_id}
                onClick={() => setUnitId(u.product_unit_id)}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                  u.product_unit_id === unitId
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {u.name_km || u.name_en}
                {u.factor > 1 && (
                  <span className="ml-1 font-normal opacity-75">×{u.factor}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Flavors with quantity */}
        <div className="flex-1 overflow-y-auto p-5">
          <p className="mb-2 text-xs font-semibold uppercase text-slate-400">
            {t('Flavor & quantity')}
          </p>
          <div className="space-y-2">
            {product.variants.map((variant, index) => {
              const price = unit
                ? priceFor(product.prices, variant.price_group_id, unit.product_unit_id)
                : null
              const q = qty[variant.id] || 0
              const available =
                variant.stock_base - (reservedBase[variant.id] || 0)
              const needed = q * (unit?.factor || 1)
              const tooMuch = needed > available

              return (
                <div
                  key={variant.id}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${
                    q > 0 ? 'border-blue-200 bg-blue-50' : 'border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800">{variant.name}</p>
                    <p className="text-xs text-slate-500">
                      {price != null ? formatUsd(price) : t('No price set')}
                      <span className={`ml-2 ${tooMuch ? 'font-semibold text-red-600' : ''}`}>
                        · {t('Stock {n}', { n: available })}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setFlavorQty(variant.id, q - 1)}
                      disabled={price == null}
                      className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Minus size={16} />
                    </button>
                    <input
                      ref={index === 0 ? firstInput : undefined}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={q || ''}
                      placeholder="0"
                      disabled={price == null}
                      onChange={(e) => setFlavorQty(variant.id, parseInt(e.target.value, 10))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAdd()
                      }}
                      className="w-16 rounded-lg border border-slate-200 py-2 text-center font-semibold outline-none focus:border-blue-500 disabled:bg-slate-50"
                    />
                    <button
                      onClick={() => setFlavorQty(variant.id, q + 1)}
                      disabled={price == null}
                      className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 p-5">
          <div className="text-sm text-slate-500">
            {summary.items} {unit?.name_km || unit?.name_en || ''} ·{' '}
            <span className="font-bold text-slate-900">{formatUsd(summary.total)}</span>
          </div>
          <button
            onClick={handleAdd}
            disabled={summary.items === 0}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {t('Add to cart')}
          </button>
        </div>
      </div>
    </div>
  )
}
