import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw, Search, Tags, X } from 'lucide-react'

import { priceListService } from '../services/priceListService'
import { apiError } from '../services/customerService'
import type { PriceListProduct, PriceListUnit, PriceListVariant } from '../types/priceList'
import { formatUsd } from '../utils/money'

import Pagination from '../components/Pagination'
import { translate, useT } from '../i18n'

type ShowFilter = 'all' | 'missing' | 'below-cost' | 'own-group'

// One flavor's price in one unit
interface Cell {
  price: number | null
  cost: number
  belowCost: boolean
}

function cellFor(product: PriceListProduct, variant: PriceListVariant, unit: PriceListUnit): Cell {
  const group = product.price_groups.find((g) => g.id === variant.price_group_id)
  const raw = group?.prices[String(unit.product_unit_id)]
  const price = raw == null ? null : Number(raw)
  const cost = Number(product.cost_usd) * unit.factor
  return { price, cost, belowCost: price != null && price < cost }
}

function marginText(price: number, cost: number): string {
  if (price <= 0) return ''
  return `${(((price - cost) / price) * 100).toFixed(1)}%`
}

// What the edit popup is working on
interface Editing {
  product: PriceListProduct
  variant: PriceListVariant
  unit: PriceListUnit
}

export default function PriceList() {
  const t = useT()
  const [data, setData] = useState<PriceListProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState(0)
  const [show, setShow] = useState<ShowFilter>('all')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [editing, setEditing] = useState<Editing | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await priceListService.getAll())
    } catch (err) {
      setError(apiError(err, translate('Failed to load the price list.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const categories = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of data) if (p.category_name) map.set(p.category_id, p.category_name)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data])

  // Products (with only the flavors that pass the filters)
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const out: { product: PriceListProduct; variants: PriceListVariant[] }[] = []

    for (const p of data) {
      if (!includeInactive && !p.is_active) continue
      if (categoryId && p.category_id !== categoryId) continue

      const productMatches =
        !q || p.name_en.toLowerCase().includes(q) || p.name_km.includes(q) || p.sku.toLowerCase().includes(q)

      const variants = p.variants.filter((v) => {
        if (!includeInactive && !v.is_active) return false
        if (
          !productMatches &&
          !(
            v.name.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q) ||
            (v.barcode ?? '').toLowerCase().includes(q)
          )
        ) {
          return false
        }
        if (show === 'all') return true
        if (show === 'own-group') {
          return v.price_group_id == null || v.price_group_id !== p.main_price_group_id
        }
        const cells = p.units.map((u) => cellFor(p, v, u))
        if (show === 'missing') return p.units.length === 0 || cells.some((c) => c.price == null)
        return cells.some((c) => c.belowCost)
      })

      if (variants.length) out.push({ product: p, variants })
    }
    return out
  }, [data, search, categoryId, show, includeInactive])

  // Summary over everything active (ignores the filters)
  const summary = useMemo(() => {
    let flavors = 0
    let missing = 0
    let belowCost = 0
    let noGroup = 0
    for (const p of data) {
      if (!p.is_active) continue
      for (const v of p.variants) {
        if (!v.is_active) continue
        flavors++
        if (v.price_group_id == null) noGroup++
        for (const u of p.units) {
          const c = cellFor(p, v, u)
          if (c.price == null) missing++
          else if (c.belowCost) belowCost++
        }
      }
    }
    return { flavors, missing, belowCost, noGroup }
  }, [data])

  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, lastPage)
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const handleSave = async (edit: Editing, price: number) => {
    const groupId = edit.variant.price_group_id
    if (groupId == null) return
    await priceListService.setGroupPrice(groupId, edit.unit.product_unit_id, price)
    setNotice({
      type: 'ok',
      text: `${edit.product.name_en} · ${edit.variant.name} · ${edit.unit.name_en} now sells for ${formatUsd(price)}.`,
    })
    setEditing(null)
    await load()
  }

  const resetPage = () => setPage(1)

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Price List')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('The selling price of every flavor in every unit — exactly what the POS charges. Click a price to change it.')}
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t('Active flavors')} value={loading ? undefined : summary.flavors} />
        <Stat
          label={t('Missing prices')}
          value={loading ? undefined : summary.missing}
          valueClass={summary.missing ? 'text-amber-600' : 'text-emerald-600'}
          onClick={() => {
            setShow('missing')
            resetPage()
          }}
        />
        <Stat
          label={t('Below cost')}
          value={loading ? undefined : summary.belowCost}
          valueClass={summary.belowCost ? 'text-red-500' : 'text-emerald-600'}
          onClick={() => {
            setShow('below-cost')
            resetPage()
          }}
        />
        <Stat
          label={t('Flavors with no price group')}
          value={loading ? undefined : summary.noGroup}
          valueClass={summary.noGroup ? 'text-red-500' : 'text-emerald-600'}
          onClick={() => {
            setShow('own-group')
            resetPage()
          }}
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
        {/* Filters */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:p-5 xl:flex-row xl:items-center">
          <div>
            <h2 className="font-bold text-slate-800">{t('Prices by flavor & unit')}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {loading ? t('Loading…') : t('{p} products · {f} flavors', { p: rows.length, f: rows.reduce((n, r) => n + r.variants.length, 0) })}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  resetPage()
                }}
                placeholder={t('Product, flavor, SKU or barcode…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(Number(e.target.value))
                resetPage()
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
              value={show}
              onChange={(e) => {
                setShow(e.target.value as ShowFilter)
                resetPage()
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Show')}
            >
              <option value="all">{t('All prices')}</option>
              <option value="missing">{t('Missing prices')}</option>
              <option value="below-cost">{t('Below cost')}</option>
              <option value="own-group">{t('Different / no price group')}</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => {
                  setIncludeInactive(e.target.checked)
                  resetPage()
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

        {/* List */}
        {loading && data.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading prices…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center">
            <Tags size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('Nothing to show')}</p>
            <p className="mt-1 text-sm text-slate-400">
              {show === 'all' ? translate('Try another search or category.') : translate('Nice — nothing matches this check.')}
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {pageRows.map(({ product, variants }) => (
                <ProductBlock key={product.id} product={product} variants={variants} onEdit={setEditing} />
              ))}
            </div>
            <Pagination
              page={currentPage}
              pageSize={pageSize}
              total={rows.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                resetPage()
              }}
            />
          </>
        )}
      </div>

      {editing && (
        <EditPriceModal editing={editing} onSave={(price) => handleSave(editing, price)} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

// ---------------- One product: flavors × units ----------------

function ProductBlock({
  product,
  variants,
  onEdit,
}: {
  product: PriceListProduct
  variants: PriceListVariant[]
  onEdit: (e: Editing) => void
}) {
  const t = useT()
  const groupName = (id: number | null) => product.price_groups.find((g) => g.id === id)?.name

  return (
    <section className="p-4 sm:p-5">
      {/* Product heading */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link to={`/products/${product.id}`} className="font-bold text-slate-800 hover:text-blue-600">
            {product.name_en}
          </Link>
          <span className="ml-2 text-sm text-slate-400">{product.name_km}</span>
          <p className="text-xs text-slate-500">
            {product.sku}
            {product.category_name && ` · ${product.category_name}`}
            {` · cost ${formatUsd(product.cost_usd)} per ${product.units[0]?.name_en ?? 'base unit'}`}
            {!product.is_active && <span className="ml-2 font-medium text-red-500">{t('Inactive')}</span>}
          </p>
        </div>
      </div>

      {product.units.length === 0 ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
          {t('No selling units yet.')}{' '}
          <Link to={`/products/${product.id}`} className="font-semibold underline">
            {t('Set up units in the product')}
          </Link>{' '}
          {t('or on the Product Units page.')}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-500">
                <th className="px-4 py-2.5">{t('Flavor')}</th>
                {product.units.map((u) => (
                  <th key={u.product_unit_id} className="whitespace-nowrap px-4 py-2.5 text-right">
                    {u.name_en}
                    {u.factor > 1 && <span className="font-normal text-slate-400"> ×{u.factor}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => {
                const ownGroup = v.price_group_id != null && v.price_group_id !== product.main_price_group_id
                return (
                  <tr key={v.id} className="border-t border-slate-50 hover:bg-slate-50/60">
                    <td className="px-4 py-2">
                      <p className="font-medium text-slate-800">
                        {v.name}
                        {!v.is_active && <span className="ml-2 text-xs font-normal text-red-500">{t('Inactive')}</span>}
                      </p>
                      <p className="text-xs text-slate-400">
                        {v.barcode || v.sku}
                        {ownGroup && (
                          <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700">
                            {groupName(v.price_group_id)} prices
                          </span>
                        )}
                      </p>
                    </td>

                    {v.price_group_id == null ? (
                      <td colSpan={product.units.length} className="px-4 py-2 text-right">
                        <Link
                          to={`/products/${product.id}`}
                          className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100"
                          title={t('Open the product and save its selling setup to give this flavor the standard prices')}
                        >
                          <AlertTriangle size={13} /> {t('No price group — open product & save')}
                        </Link>
                      </td>
                    ) : (
                      product.units.map((u) => {
                        const c = cellFor(product, v, u)
                        return (
                          <td key={u.product_unit_id} className="px-2 py-1.5 text-right">
                            <button
                              onClick={() => onEdit({ product, variant: v, unit: u })}
                              className="group inline-flex flex-col items-end rounded-lg px-2 py-1 hover:bg-blue-50"
                              title={t('Change {name} price', { name: `${v.name} · ${u.name_en}` })}
                            >
                              {c.price == null ? (
                                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 group-hover:bg-amber-100">
                                  {t('Set price')}
                                </span>
                              ) : (
                                <>
                                  <span
                                    className={`font-semibold ${
                                      c.belowCost ? 'text-red-600' : 'text-slate-800 group-hover:text-blue-700'
                                    }`}
                                  >
                                    {formatUsd(c.price)}
                                  </span>
                                  <span className={`text-[11px] ${c.belowCost ? 'text-red-500' : 'text-slate-400'}`}>
                                    {c.belowCost ? t('below cost') : marginText(c.price, c.cost)}
                                  </span>
                                </>
                              )}
                            </button>
                          </td>
                        )
                      })
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// ---------------- Small pieces ----------------

function Stat({
  label,
  value,
  valueClass = 'text-slate-900',
  onClick,
}: {
  label: string
  value: number | undefined
  valueClass?: string
  onClick?: () => void
}) {
  const t = useT()
  const body = (
    <>
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
    </>
  )
  return onClick ? (
    <button
      onClick={onClick}
      className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-blue-300 sm:p-5"
      title={t('Show these')}
    >
      {body}
    </button>
  ) : (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">{body}</div>
  )
}

function EditPriceModal({
  editing,
  onSave,
  onClose,
}: {
  editing: Editing
  onSave: (price: number) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const { product, variant, unit } = editing
  const current = cellFor(product, variant, unit)
  const group = product.price_groups.find((g) => g.id === variant.price_group_id)
  // Other active flavors that read their price from the same group
  const sharing = product.variants.filter(
    (v) => v.id !== variant.id && v.is_active && v.price_group_id === variant.price_group_id
  )

  const [value, setValue] = useState(current.price != null ? String(current.price) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const price = value.trim() === '' ? null : Number(value)
  const valid = price != null && Number.isFinite(price) && price >= 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) {
      setError(translate('Enter a price of 0 or more.'))
      return
    }
    setError('')
    setSaving(true)
    try {
      await onSave(Math.round(price * 10000) / 10000)
    } catch (err) {
      setError(apiError(err, translate('Could not save the price.')))
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Change Price')}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {product.name_en} · <b>{variant.name}</b> · {t('per {unit}', { unit: unit.name_en })}
              {unit.factor > 1 && ` (×${unit.factor})`}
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

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('Selling price ($)')}</label>
              <input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                type="number"
                min={0}
                step="0.01"
                placeholder="0.00"
                disabled={saving}
                autoFocus
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              />
              <p className="mt-1 text-xs text-slate-400">
                {t('Cost')} {formatUsd(current.cost)}
                {valid && price > 0 && (
                  <span className={price < current.cost ? 'text-red-500' : 'text-emerald-600'}>
                    {' '}
                    · {t('profit')} {formatUsd(price - current.cost)} ({marginText(price, current.cost)})
                    {price < current.cost && ` — ${t('below cost!')}`}
                  </span>
                )}
              </p>
            </div>

            {/* Who else this price applies to */}
            <div
              className={`rounded-lg p-3 text-xs ${
                sharing.length ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-slate-600'
              }`}
            >
              {t('Price group:')} <b>{group?.name ?? '—'}</b>.{' '}
              {sharing.length ? (
                <>
                  {t('This price is shared, so it also changes for')}{' '}
                  <b>{sharing.map((v) => v.name).join(', ')}</b>.
                </>
              ) : (
                <>{t('Only this flavor uses this price.')}</>
              )}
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
              {saving ? t('Saving…') : sharing.length ? t('Save for {n} flavors', { n: sharing.length + 1 }) : t('Save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
