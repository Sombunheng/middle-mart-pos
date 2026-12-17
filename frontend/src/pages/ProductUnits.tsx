import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Boxes, DollarSign, Edit, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'

import { productService } from '../services/productService'
import { productUnitService } from '../services/productUnitService'
import { unitService } from '../services/unitService'
import { apiError } from '../services/customerService'
import type { Product } from '../types/product'
import type { ProductUnit } from '../types/productUnit'
import type { Unit } from '../types/unit'

import { formatUsd } from '../utils/money'

import ConfirmDialog from '../components/ConfirmDialog'
import Pagination from '../components/Pagination'
import { translate, useT } from '../i18n'

// Every product, page by page (the plain /products/ list stops at 100 active ones)
async function loadAllProducts(): Promise<Product[]> {
  const all: Product[] = []
  for (let page = 1; ; page++) {
    const data = await productService.search({ page, page_size: 100, status: 'all' })
    all.push(...data.items)
    if (data.items.length === 0 || all.length >= data.total) return all
  }
}

// Cost of one of this unit, and margin at a given price (same maths as the product detail page)
function unitCost(product: Product | undefined, factor: number): number | null {
  return product ? Number(product.cost_usd) * factor : null
}

function marginPercent(price: number, cost: number | null): number | null {
  if (cost == null || price <= 0) return null
  return ((price - cost) / price) * 100
}

// Saved data from the add / edit form. price: undefined = leave as is, null = clear
export interface ProductUnitFormData {
  product_id: number
  unit_id: number
  level: number
  factor: number
  price: number | null | undefined
}

export default function ProductUnits() {
  const t = useT()
  const navigate = useNavigate()
  const [productUnits, setProductUnits] = useState<ProductUnit[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [prices, setPrices] = useState<Map<number, number>>(new Map()) // product unit id -> USD
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [search, setSearch] = useState('')
  const [unitFilter, setUnitFilter] = useState(0) // 0 = all units
  const [priceFilter, setPriceFilter] = useState<'all' | 'missing' | 'priced'>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [form, setForm] = useState<ProductUnit | null | undefined>(undefined) // undefined = closed
  const [deleting, setDeleting] = useState<ProductUnit | null>(null)
  const [pricing, setPricing] = useState<ProductUnit | null>(null)
  const [working, setWorking] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [pu, prods, unitList, priceList] = await Promise.all([
        productUnitService.getAll(),
        loadAllProducts(),
        unitService.getAll(),
        productUnitService.getPrices(),
      ])
      const priceMap = new Map<number, number>()
      for (const row of priceList) {
        if (row.price_usd != null) priceMap.set(row.product_unit_id, Number(row.price_usd))
      }
      setProductUnits(pu)
      setPrices(priceMap)
      setProducts(prods)
      setUnits(unitList)
    } catch (err) {
      setError(apiError(err, translate('Failed to load product units.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const unitName = (id: number) => unitById.get(id)?.name_en ?? `Unit #${id}`

  // Base unit of each product (level 1) to show "1 Case = 24 Can"
  const baseUnitOf = useMemo(() => {
    const map = new Map<number, number>()
    for (const p of products) map.set(p.id, p.base_unit_id)
    return map
  }, [products])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return productUnits.filter((pu) => {
      if (unitFilter && pu.unit_id !== unitFilter) return false
      if (priceFilter === 'missing' && prices.has(pu.id)) return false
      if (priceFilter === 'priced' && !prices.has(pu.id)) return false
      if (!q) return true
      const p = productById.get(pu.product_id)
      return (
        !!p &&
        (p.name_en.toLowerCase().includes(q) || p.name_km.includes(q) || p.sku.toLowerCase().includes(q))
      )
    })
  }, [productUnits, productById, prices, search, unitFilter, priceFilter])

  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, lastPage)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const productsWithUnits = useMemo(() => new Set(productUnits.map((pu) => pu.product_id)).size, [productUnits])
  const unitsWithoutPrice = useMemo(
    () => productUnits.filter((pu) => !prices.has(pu.id)).length,
    [productUnits, prices]
  )

  const handleSave = async (data: ProductUnitFormData, existing: ProductUnit | null) => {
    let id: number
    if (existing) {
      await productUnitService.update(existing.id, { level: data.level, factor: data.factor })
      id = existing.id
    } else {
      const created = await productUnitService.create({
        product_id: data.product_id,
        unit_id: data.unit_id,
        level: data.level,
        factor: data.factor,
      })
      id = created.id
    }
    if (data.price !== undefined) {
      try {
        await productUnitService.setPrice(id, data.price)
      } catch (err) {
        // The unit itself is saved; only the price failed
        setForm(undefined)
        setNotice({ type: 'error', text: `Unit saved, but the price was not: ${apiError(err, 'unknown error')}` })
        await loadAll()
        return
      }
    }
    const p = productById.get(data.product_id)
    setNotice({
      type: 'ok',
      text: translate(existing ? 'Updated {unit} for {product}.' : 'Added {unit} for {product}.', { unit: unitName(data.unit_id), product: p?.name_en ?? translate('product') }),
    })
    setForm(undefined)
    await loadAll()
  }

  const handleSetPrice = async (pu: ProductUnit, price: number | null) => {
    await productUnitService.setPrice(pu.id, price)
    const p = productById.get(pu.product_id)
    setNotice({
      type: 'ok',
      text:
        price == null
          ? translate('Cleared the {unit} price for {product}.', { unit: unitName(pu.unit_id), product: p?.name_en ?? translate('product') })
          : translate('{product} · {unit} now sells for {price}.', { product: p?.name_en ?? translate('Product'), unit: unitName(pu.unit_id), price: formatUsd(price) }),
    })
    setPricing(null)
    await loadAll()
  }

  const runDelete = async () => {
    if (!deleting || working) return
    setWorking(true)
    try {
      await productUnitService.remove(deleting.id)
      setNotice({ type: 'ok', text: translate('Removed {unit} from the product.', { unit: unitName(deleting.unit_id) }) })
      await loadAll()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, translate('Could not delete the product unit.')) })
    } finally {
      setWorking(false)
      setDeleting(null)
    }
  }

  const iconButton = 'rounded-lg p-2 hover:bg-slate-100'

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Product Units')}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t('Which units each product is sold in, and how many base units are inside each one.')}
          </p>
        </div>
        <button
          onClick={() => setForm(null)}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus size={18} /> {t('Add Product Unit')}
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label={t('Product units')}
          hint={t('Show all')}
          value={loading ? undefined : productUnits.length}
          active={!search && !unitFilter && priceFilter === 'all'}
          onClick={() => {
            setSearch('')
            setUnitFilter(0)
            setPriceFilter('all')
            setPage(1)
          }}
        />
        <Stat
          label={t('Products with units')}
          hint={t('Open Products →')}
          value={loading ? undefined : productsWithUnits}
          onClick={() => navigate('/products')}
        />
        <Stat
          label={t('Units available')}
          hint={t('Manage units →')}
          value={loading ? undefined : units.length}
          onClick={() => navigate('/units')}
        />
        <Stat
          label={t('Without a price')}
          hint={priceFilter === 'missing' ? translate('Showing these') : translate('Show these')}
          value={loading ? undefined : unitsWithoutPrice}
          valueClass={unitsWithoutPrice ? 'text-amber-600' : 'text-emerald-600'}
          active={priceFilter === 'missing'}
          onClick={() => {
            setPriceFilter(priceFilter === 'missing' ? 'all' : 'missing')
            setPage(1)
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
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-bold text-slate-800">{t('Product Unit List')}</h2>
            <p className="mt-1 text-xs text-slate-400">{loading ? 'Loading…' : `${filtered.length} rows found`}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder={t('Search product name or SKU…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={unitFilter}
              onChange={(e) => {
                setUnitFilter(Number(e.target.value))
                setPage(1)
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Unit')}
            >
              <option value={0}>{t('All Units')}</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name_en}
                </option>
              ))}
            </select>
            <select
              value={priceFilter}
              onChange={(e) => {
                setPriceFilter(e.target.value as 'all' | 'missing' | 'priced')
                setPage(1)
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Price')}
            >
              <option value="all">{t('Any price')}</option>
              <option value="missing">{t('Without a price')}</option>
              <option value="priced">{t('With a price')}</option>
            </select>
            <button
              onClick={loadAll}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {loading && productUnits.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading product units…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={loadAll} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Boxes size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No product units found')}</p>
            <p className="mt-1 text-sm text-slate-400">{t('Try another search or add a unit to a product.')}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="px-5 py-4">{t('Product')}</th>
                    <th className="px-5 py-4">{t('Unit')}</th>
                    <th className="px-5 py-4 text-center">{t('Level')}</th>
                    <th className="px-5 py-4 text-right">{t('Factor')}</th>
                    <th className="hidden px-5 py-4 lg:table-cell">{t('Meaning')}</th>
                    <th className="px-5 py-4 text-right">{t('Selling price')}</th>
                    <th className="px-5 py-4 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((pu) => {
                    const p = productById.get(pu.product_id)
                    const baseId = baseUnitOf.get(pu.product_id)
                    const isBase = pu.level === 1
                    const price = prices.get(pu.id)
                    const cost = unitCost(p, pu.factor)
                    const margin = price != null ? marginPercent(price, cost) : null
                    return (
                      <tr key={pu.id} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="px-5 py-3">
                          {p ? (
                            <Link to={`/products/${p.id}`} className="font-semibold text-slate-800 hover:text-blue-600">
                              {p.name_en}
                            </Link>
                          ) : (
                            <span className="font-semibold text-slate-500">{t('Product #{id}', { id: pu.product_id })}</span>
                          )}
                          <p className="text-xs text-slate-500">
                            {p?.sku}
                            {p && !p.is_active && <span className="ml-2 text-red-500">{t('Inactive')}</span>}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-medium text-slate-800">{unitName(pu.unit_id)}</span>
                          <span className="ml-1 text-xs text-slate-400">{unitById.get(pu.unit_id)?.name_km}</span>
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              isBase ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isBase ? t('1 · Base') : pu.level}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-slate-800">×{pu.factor}</td>
                        <td className="hidden px-5 py-3 text-slate-500 lg:table-cell">
                          {isBase
                            ? translate('Smallest unit — stock is counted in this')
                            : `1 ${unitName(pu.unit_id)} = ${pu.factor} ${baseId ? unitName(baseId) : t('base units')}`}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <button
                            onClick={() => setPricing(pu)}
                            className="group inline-flex flex-col items-end rounded-lg px-2 py-1 hover:bg-blue-50"
                            title={t('Set price')}
                          >
                            {price != null ? (
                              <>
                                <span className="font-semibold text-slate-800 group-hover:text-blue-700">
                                  {formatUsd(price)}
                                </span>
                                <span
                                  className={`text-xs ${
                                    margin == null
                                      ? 'text-slate-400'
                                      : margin < 0
                                        ? 'text-red-500'
                                        : 'text-emerald-600'
                                  }`}
                                >
                                  {cost != null && `cost ${formatUsd(cost)}`}
                                  {margin != null && ` · ${margin.toFixed(1)}%`}
                                </span>
                              </>
                            ) : (
                              <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 group-hover:bg-amber-100">
                                <DollarSign size={13} /> {t('Set price')}
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => setForm(pu)}
                              className={`${iconButton} text-blue-600`}
                              title={t('Edit')}
                              aria-label={t('Edit product unit')}
                            >
                              <Edit size={17} />
                            </button>
                            <button
                              onClick={() => setDeleting(pu)}
                              className={`${iconButton} text-red-500`}
                              title={t('Delete')}
                              aria-label={t('Delete product unit')}
                            >
                              <Trash2 size={17} />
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

      {form !== undefined && (
        <ProductUnitFormModal
          existing={form}
          products={products}
          units={units}
          productUnits={productUnits}
          currentPrice={form ? (prices.get(form.id) ?? null) : null}
          onSave={handleSave}
          onClose={() => setForm(undefined)}
        />
      )}

      {pricing && (
        <PriceModal
          productUnit={pricing}
          product={productById.get(pricing.product_id)}
          unitLabel={unitName(pricing.unit_id)}
          currentPrice={prices.get(pricing.id) ?? null}
          onSave={(price) => handleSetPrice(pricing, price)}
          onClose={() => setPricing(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          danger
          title={t('Delete this product unit?')}
          message={
            <>
              {t('{unit} will be removed from {product}.', {
                unit: unitName(deleting.unit_id),
                product: productById.get(deleting.product_id)?.name_en ?? t('this product'),
              })}
              {prices.has(deleting.id) && (
                <> {t('It has a price, so clear the price first (click the price, then “Clear price”).')}</>
              )}
            </>
          }
          confirmLabel={working ? t('Deleting…') : t('Yes, delete')}
          onConfirm={runDelete}
          onCancel={() => !working && setDeleting(null)}
        />
      )}
    </div>
  )
}

// ---------------- Small pieces ----------------

function Stat({
  label,
  value,
  valueClass = 'text-slate-900',
  hint,
  active = false,
  onClick,
}: {
  label: string
  value: number | undefined
  valueClass?: string
  hint?: string
  active?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 hover:shadow-sm sm:p-5 ${
        active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
      }`}
    >
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
      {hint && <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">{hint}</p>}
    </button>
  )
}

function ProductUnitFormModal({
  existing,
  products,
  units,
  productUnits,
  currentPrice,
  onSave,
  onClose,
}: {
  existing: ProductUnit | null // null = add new
  products: Product[]
  units: Unit[]
  productUnits: ProductUnit[]
  currentPrice: number | null
  onSave: (data: ProductUnitFormData, existing: ProductUnit | null) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const [productId, setProductId] = useState(existing?.product_id ?? 0)
  const [productSearch, setProductSearch] = useState('')
  const [unitId, setUnitId] = useState(existing?.unit_id ?? 0)
  const [level, setLevel] = useState(existing ? String(existing.level) : '')
  const [factor, setFactor] = useState(existing ? String(existing.factor) : '')
  const [price, setPrice] = useState(currentPrice != null ? String(currentPrice) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const product = products.find((p) => p.id === productId)
  const siblings = productUnits
    .filter((pu) => pu.product_id === productId && pu.id !== existing?.id)
    .sort((a, b) => a.level - b.level)
  const usedUnitIds = new Set(siblings.map((pu) => pu.unit_id))
  const unitName = (id: number) => units.find((u) => u.id === id)?.name_en ?? `Unit #${id}`

  // New row: suggest the next free level, and factor 1 + base unit for level 1
  const pickProduct = (id: number) => {
    setProductId(id)
    if (existing) return
    const taken = productUnits.filter((pu) => pu.product_id === id)
    const next = taken.length ? Math.max(...taken.map((pu) => pu.level)) + 1 : 1
    setLevel(String(next))
    if (next === 1) {
      setFactor('1')
      setUnitId(products.find((p) => p.id === id)?.base_unit_id ?? 0)
    } else {
      setFactor('')
      setUnitId(0)
    }
  }

  const productOptions = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    const list = q
      ? products.filter(
          (p) => p.name_en.toLowerCase().includes(q) || p.name_km.includes(q) || p.sku.toLowerCase().includes(q)
        )
      : products
    return list.slice(0, 200)
  }, [products, productSearch])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const lv = Number(level)
    const fac = Number(factor)
    if (!productId) return setError('Choose a product.')
    if (!unitId) return setError('Choose a unit.')
    if (!Number.isInteger(lv) || lv < 1) return setError('Level must be a whole number, 1 or more.')
    if (!Number.isInteger(fac) || fac < 1) return setError('Factor must be a whole number, 1 or more.')
    if (lv === 1 && fac !== 1) return setError('Level 1 is the base unit, so its factor must be 1.')
    if (siblings.some((pu) => pu.level === lv)) return setError(`This product already has a level ${lv} unit.`)
    if (!existing && usedUnitIds.has(unitId)) return setError('This product already uses that unit.')
    const priceText = price.trim()
    const priceNum = priceText === '' ? null : Number(priceText)
    if (priceNum != null && (!Number.isFinite(priceNum) || priceNum < 0)) {
      return setError(translate('Price must be a number, 0 or more.'))
    }
    // Only send the price when it changed (new rows: only when typed)
    const priceChange = priceNum === currentPrice ? undefined : priceNum

    setSaving(true)
    try {
      await onSave(
        { product_id: productId, unit_id: unitId, level: lv, factor: fac, price: priceChange },
        existing
      )
    } catch (err) {
      setError(apiError(err, translate('Could not save the product unit.')))
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500'
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h2 className="text-xl font-semibold text-slate-800">
            {existing ? t('Edit Product Unit') : t('Add Product Unit')}
          </h2>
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
            {/* Product */}
            <div>
              <label className={labelClass}>
                {t('Product')} <span className="text-red-500">*</span>
              </label>
              {existing ? (
                <input value={product ? `${product.name_en} (${product.sku})` : ''} disabled className={inputClass} />
              ) : (
                <>
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={t('Type to filter products…')}
                    disabled={saving}
                    className={`${inputClass} mb-2`}
                    autoFocus
                  />
                  <select
                    value={productId}
                    onChange={(e) => pickProduct(Number(e.target.value))}
                    disabled={saving}
                    className={inputClass}
                  >
                    <option value={0}>{t('— Choose a product ({n}) —', { n: productOptions.length })}</option>
                    {productOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name_en} · {p.sku}
                        {p.is_active ? '' : ' (inactive)'}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            {/* Units this product already has */}
            {product && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p>
                  {t('Base unit:')} <b>{unitName(product.base_unit_id)}</b>
                </p>
                <p className="mt-1">
                  {existing ? t('Other units:') : t('Already has:')}{' '}
                  {siblings.length
                    ? siblings.map((pu) => `L${pu.level} ${unitName(pu.unit_id)} ×${pu.factor}`).join(', ')
                    : t('none')}
                </p>
              </div>
            )}

            {/* Unit */}
            <div>
              <label className={labelClass}>
                {t('Unit')} <span className="text-red-500">*</span>
              </label>
              <select
                value={unitId}
                onChange={(e) => setUnitId(Number(e.target.value))}
                disabled={saving || !!existing}
                className={inputClass}
              >
                <option value={0}>{t('— Choose a unit —')}</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id} disabled={!existing && usedUnitIds.has(u.id)}>
                    {u.name_en} · {u.name_km}
                    {!existing && usedUnitIds.has(u.id) ? ' (already added)' : ''}
                  </option>
                ))}
              </select>
              {existing && (
                <p className="mt-1 text-xs text-slate-400">
                  {t("The unit can't be changed. Delete this row and add a new one instead.")}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>
                  {t('Level')} <span className="text-red-500">*</span>
                </label>
                <input
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  type="number"
                  min={1}
                  step={1}
                  disabled={saving}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-400">{t('1 = base (smallest), 2, 3… = bigger packs')}</p>
              </div>
              <div>
                <label className={labelClass}>
                  {t('Factor')} <span className="text-red-500">*</span>
                </label>
                <input
                  value={factor}
                  onChange={(e) => setFactor(e.target.value)}
                  type="number"
                  min={1}
                  step={1}
                  disabled={saving}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-400">
                  {product && unitId && Number(factor) > 0
                    ? `1 ${unitName(unitId)} = ${factor} ${unitName(product.base_unit_id)}`
                    : translate('Base units inside one of this unit')}
                </p>
              </div>
            </div>

            <PriceField
              value={price}
              onChange={setPrice}
              cost={unitCost(product, Number(factor) || 0)}
              disabled={saving}
              optional
            />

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
              {saving ? t('Saving…') : existing ? t('Save Changes') : t('Add Product Unit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ---------------- Price ----------------

function PriceField({
  value,
  onChange,
  cost,
  disabled,
  optional = false,
  autoFocus = false,
}: {
  value: string
  onChange: (v: string) => void
  cost: number | null
  disabled: boolean
  optional?: boolean
  autoFocus?: boolean
}) {
  const t = useT()
  const price = value.trim() === '' ? null : Number(value)
  const margin = price != null && Number.isFinite(price) ? marginPercent(price, cost) : null

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {t('Selling price ($)')}{optional && <span className="font-normal text-slate-400"> — {t('optional')}</span>}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type="number"
        min={0}
        step="0.01"
        placeholder={optional ? t('Leave empty for no price') : '0.00'}
        disabled={disabled}
        autoFocus={autoFocus}
        className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
      />
      <p className="mt-1 text-xs text-slate-400">
        {cost != null && <>{t('Cost')} {formatUsd(cost)}</>}
        {margin != null && (
          <span className={margin < 0 ? 'text-red-500' : 'text-emerald-600'}>
            {' '}
            · {t('profit')} {formatUsd(price! - cost!)} ({margin.toFixed(1)}%)
          </span>
        )}
        {margin != null && margin < 0 && <span className="text-red-500"> — {t('below cost!')}</span>}
      </p>
    </div>
  )
}

function PriceModal({
  productUnit,
  product,
  unitLabel,
  currentPrice,
  onSave,
  onClose,
}: {
  productUnit: ProductUnit
  product: Product | undefined
  unitLabel: string
  currentPrice: number | null
  onSave: (price: number | null) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const [value, setValue] = useState(currentPrice != null ? String(currentPrice) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const save = async (price: number | null) => {
    setError('')
    setSaving(true)
    try {
      await onSave(price)
    } catch (err) {
      setError(apiError(err, translate('Could not save the price.')))
      setSaving(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const price = Number(value)
    if (value.trim() === '' || !Number.isFinite(price) || price < 0) {
      setError(translate('Enter a price of 0 or more.'))
      return
    }
    save(Math.round(price * 10000) / 10000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-sm sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Set Price')}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {product?.name_en ?? t('Product #{id}', { id: productUnit.product_id })} · {t('per {unit}', { unit: unitLabel })}
              {productUnit.factor > 1 && ` (×${productUnit.factor})`}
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
            <PriceField
              value={value}
              onChange={setValue}
              cost={unitCost(product, productUnit.factor)}
              disabled={saving}
              autoFocus
            />
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          </div>

          <div className="flex gap-2 border-t border-slate-100 p-5">
            {currentPrice != null && (
              <button
                type="button"
                onClick={() => save(null)}
                disabled={saving}
                className="rounded-lg border border-red-200 px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                {t('Clear price')}
              </button>
            )}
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
              {saving ? t('Saving…') : t('Save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
