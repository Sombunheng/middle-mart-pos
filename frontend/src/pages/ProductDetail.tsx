import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  Boxes,
  Edit,
  History,
  Layers,
  Package,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'

import { fileUrl } from '../services/api'
import { productService, saveProductForm } from '../services/productService'
import { categoryService } from '../services/categoryService'
import { unitService } from '../services/unitService'
import { apiError } from '../services/customerService'
import ProductModal from '../components/products/ProductModal'
import type { ImageChange } from '../components/products/ProductForm'
import type { ProductCreate, ProductDetail as Detail, SellingSetup, StockHistoryRow } from '../types/product'
import type { Category } from '../types/category'
import type { Unit } from '../types/unit'
import { formatUsd } from '../utils/money'
import { dateLocale, translate, useT } from '../i18n'

const MOVE_LABEL: Record<StockHistoryRow['type'], { text: string; className: string }> = {
  purchase: { text: 'Purchase', className: 'bg-blue-50 text-blue-700' },
  sale: { text: 'Sale', className: 'bg-slate-100 text-slate-700' },
  return: { text: 'Return', className: 'bg-violet-50 text-violet-700' },
  adjustment: { text: 'Adjust', className: 'bg-amber-50 text-amber-700' },
}

// Up to 4 decimals, but at least 2 ($0.1875, $0.50)
function usd(value: string | number | null): string {
  if (value == null) return '—'
  const n = Number(value)
  const cents = Math.round(n * 100) === Math.round(n * 10000) / 100
  return cents
    ? formatUsd(n)
    : `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(4).replace(/0+$/, '')}`
}

export default function ProductDetail() {
  const t = useT()
  const { id } = useParams()
  const productId = Number(id)

  const [detail, setDetail] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [historyLimit, setHistoryLimit] = useState(20)

  const [editing, setEditing] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [units, setUnits] = useState<Unit[]>([])

  const load = useCallback(async () => {
    if (!Number.isInteger(productId) || productId <= 0) {
      setError(translate('Product not found.'))
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setDetail(await productService.getDetail(productId, historyLimit))
    } catch (err) {
      setError(apiError(err, translate('Could not load this product.')))
    } finally {
      setLoading(false)
    }
  }, [productId, historyLimit])

  useEffect(() => {
    load()
  }, [load])

  const openEdit = async () => {
    try {
      if (!categories.length || !units.length) {
        const [c, u] = await Promise.all([categoryService.getAll(), unitService.getAll()])
        setCategories(c)
        setUnits(u)
      }
      setEditing(true)
    } catch (err) {
      setError(apiError(err, translate('Could not load categories and units.')))
    }
  }

  const handleSave = async (data: ProductCreate, image: ImageChange, selling: SellingSetup) => {
    await saveProductForm(productId, data, image, selling)
    setEditing(false)
    await load()
  }

  if (loading && !detail) {
    return <div className="py-20 text-center text-sm text-slate-400">{t('Loading product…')}</div>
  }

  if (error && !detail) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-red-600">{error}</p>
        <Link to="/products" className="mt-3 inline-block text-sm font-semibold text-blue-600">
          {t('← Back to products')}
        </Link>
      </div>
    )
  }

  if (!detail) return null

  const { product, category, base_unit: baseUnit } = detail
  const baseName = baseUnit?.name_km || baseUnit?.name_en || ''
  const lossUnits = detail.units.filter((u) => u.profit_usd != null && Number(u.profit_usd) < 0)
  const activeVariants = detail.variants.filter((v) => v.is_active)
  const lowCount = activeVariants.filter((v) => v.low_stock).length
  const image = fileUrl(product.image_url)

  return (
    <div className="space-y-6">
      {/* ---------- Header ---------- */}
      <div>
        <Link to="/products" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-blue-600">
          <ArrowLeft size={16} /> {t('Products')}
        </Link>

        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white sm:h-28 sm:w-28">
              {image ? (
                <img src={image} alt="" className="h-full w-full object-cover" />
              ) : (
                <Package size={36} className="text-slate-300" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-snug text-slate-900 sm:text-3xl">
                {product.name_km || product.name_en}
              </h1>
              {product.name_km && <p className="text-base text-slate-500">{product.name_en}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-slate-600">{product.sku}</span>
                {category && (
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">
                    {category.name_km} · {category.name_en}
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-1 font-medium ${
                    product.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                  }`}
                >
                  {product.is_active ? translate('Active') : translate('Inactive')}
                </span>
                {product.setup_issue ? (
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                    {t("Can't sell: {reason}", { reason: product.setup_issue })}
                  </span>
                ) : (
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700">{t('Ready to sell')}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 gap-2">
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              aria-label={t('Refresh')}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={openEdit}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:flex-none"
            >
              <Edit size={17} /> {t('Edit product')}
            </button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{error}</div>}

      {/* ---------- Warnings ---------- */}
      {(lossUnits.length > 0 || lowCount > 0) && (
        <div className="space-y-2">
          {lossUnits.length > 0 && (
            <Warning>
              {t('Selling below cost:')}{' '}
              {lossUnits.map((u) => (
                <b key={u.product_unit_id} className="mr-2">
                  {u.unit.name_km || u.unit.name_en} ({t('{price} < cost {cost}', { price: usd(u.price_usd), cost: usd(u.cost_usd) })})
                </b>
              ))}
              {t('— check the price in Edit product.')}
            </Warning>
          )}
          {lowCount > 0 && (
            <Warning>
              {t('{n} flavor(s) at or below the minimum stock.', { n: lowCount })}
            </Warning>
          )}
        </div>
      )}

      {/* ---------- Summary ---------- */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          icon={<Boxes size={20} />}
          label={t('In stock')}
          value={`${detail.total_stock_base.toLocaleString()}`}
          sub={`${baseName} · ${activeVariants.length === 1 ? t('1 flavor') : t('{n} flavors', { n: activeVariants.length })}`}
          tone={lowCount ? 'text-red-600' : 'text-slate-900'}
        />
        <Stat
          icon={<TrendingUp size={20} />}
          label={t('Sold (30 days)')}
          value={detail.sales_30_days.qty_base.toLocaleString()}
          sub={`${baseName} · ${formatUsd(detail.sales_30_days.revenue_usd)} · ${t('{n} invoices', { n: detail.sales_30_days.invoices })}`}
        />
        <Stat
          label={t('Cost')}
          value={usd(product.cost_usd)}
          sub={t('per {unit}', { unit: baseName })}
        />
        <Stat
          label={t('Sold (all time)')}
          value={formatUsd(detail.sales_all_time.revenue_usd)}
          sub={`${detail.sales_all_time.qty_base.toLocaleString()} ${baseName}`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* ---------- Units & prices ---------- */}
        <Card icon={<Layers size={18} />} title={t('Units & prices')}>
          {detail.units.length === 0 ? (
            <Empty>{t('No selling units yet. Use Edit product to add a price.')}</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500">
                    <th className="px-4 py-3">{t('Unit')}</th>
                    <th className="px-4 py-3 text-right">{t('Price')}</th>
                    <th className="hidden px-4 py-3 text-right sm:table-cell">{t('Cost')}</th>
                    <th className="px-4 py-3 text-right">{t('Profit')}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.units.map((u) => {
                    const loss = u.profit_usd != null && Number(u.profit_usd) < 0
                    return (
                      <tr key={u.product_unit_id} className="border-b border-slate-50 last:border-0">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{u.unit.name_km || u.unit.name_en}</p>
                          <p className="text-xs text-slate-400">
                            {u.unit.name_en}
                            {u.factor > 1 && ` · ${u.factor} ${baseName}`}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-blue-600">{usd(u.price_usd)}</td>
                        <td className="hidden px-4 py-3 text-right text-slate-500 sm:table-cell">{usd(u.cost_usd)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${loss ? 'text-red-600' : 'text-emerald-600'}`}>
                          {usd(u.profit_usd)}
                          {u.margin_percent != null && (
                            <span className="block text-xs font-normal">{Number(u.margin_percent)}%</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* ---------- Flavors ---------- */}
        <Card icon={<Barcode size={18} />} title={t('Flavors & stock')}>
          {detail.variants.length === 0 ? (
            <Empty>{t('No flavors yet. Use Edit product to add one.')}</Empty>
          ) : (
            <ul className="divide-y divide-slate-50">
              {detail.variants.map((v) => (
                <li key={v.id} className={`flex items-center gap-3 px-4 py-3 ${v.is_active ? '' : 'opacity-50'}`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">
                      {v.name}
                      {!v.is_active && <span className="ml-2 text-xs font-normal text-slate-500">{t('(hidden)')}</span>}
                    </p>
                    <p className="truncate font-mono text-xs text-slate-500">
                      {v.barcode || translate('No barcode')} · {v.sku}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${v.low_stock ? 'text-red-600' : 'text-slate-900'}`}>
                      {v.stock_base.toLocaleString()}
                    </p>
                    <p className="text-xs text-slate-400">
                      {v.low_stock ? (
                        <span className="font-semibold text-red-500">{t('Low (min {n})', { n: v.min_stock_base })}</span>
                      ) : (
                        t('min {n}', { n: v.min_stock_base })
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* ---------- Stock history ---------- */}
      <Card icon={<History size={18} />} title={t('Stock history')}>
        {detail.stock_history.length === 0 ? (
          <Empty>{t('No stock movements yet.')}</Empty>
        ) : (
          <>
            <ul className="divide-y divide-slate-50">
              {detail.stock_history.map((h) => {
                const label = MOVE_LABEL[h.type] ?? { text: h.type, className: 'bg-slate-100 text-slate-700' }
                return (
                  <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                    <span className="w-full text-xs text-slate-400 sm:w-36">
                      {new Date(h.created_at).toLocaleString(dateLocale())}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${label.className}`}>{t(label.text)}</span>
                    <span className="min-w-0 flex-1 text-slate-700">
                      <b>{h.variant_name}</b>
                      {h.note && <span className="text-slate-500"> · {h.note}</span>}
                      {h.user_name && <span className="text-slate-400"> · {h.user_name}</span>}
                    </span>
                    <span className={`font-bold ${h.qty_base < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {h.qty_base > 0 ? '+' : ''}
                      {h.qty_base.toLocaleString()} {baseName}
                    </span>
                  </li>
                )
              })}
            </ul>
            {detail.stock_history.length >= historyLimit && historyLimit < 200 && (
              <div className="border-t border-slate-100 p-3 text-center">
                <button
                  onClick={() => setHistoryLimit((n) => Math.min(200, n + 40))}
                  disabled={loading}
                  className="text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                >
                  {loading ? translate('Loading…') : translate('Show more')}
                </button>
              </div>
            )}
          </>
        )}
      </Card>

      {editing && (
        <ProductModal
          product={product}
          categories={categories}
          units={units}
          onSubmit={handleSave}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  )
}

// ---------------- Small pieces ----------------

function Card({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: ReactNode
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <span className="text-blue-600">{icon}</span>
        <h2 className="font-bold text-slate-800">{title}</h2>
        {subtitle && <span className="text-sm text-slate-400">· {subtitle}</span>}
      </div>
      {children}
    </section>
  )
}

function Stat({
  icon,
  label,
  value,
  sub,
  tone = 'text-slate-900',
}: {
  icon?: ReactNode
  label: string
  value: string
  sub?: string
  tone?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex items-center gap-2 text-xs text-slate-500 sm:text-sm">
        {icon && <span className="text-blue-600">{icon}</span>}
        {label}
      </div>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-slate-400">{sub}</p>}
    </div>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-slate-400">{children}</p>
}
