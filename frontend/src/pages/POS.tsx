import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Minus,
  Package,
  Plus,
  ChevronDown,
  LayoutGrid,
  Lock,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  Globe,
  Pencil,
  X,
} from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { useShopSettings } from '../stores/shopSettings'
import { translate, useT } from '../i18n'
import { posService } from '../services/posService'
import { onlineOrderService } from '../services/onlineOrderService'
import { saleHistoryService } from '../services/saleHistoryService'
import { fileUrl } from '../services/api'
import FlavorPicker from '../components/pos/FlavorPicker'
import ConfirmDialog from '../components/ConfirmDialog'
import CategoryPicker, { type PosCategory } from '../components/pos/CategoryPicker'
import PaymentModal from '../components/pos/PaymentModal'
import CloseShiftModal from '../components/shifts/CloseShiftModal'
import ReceiptModal from '../components/pos/ReceiptModal'

import type {
  CartLine,
  Currency,
  Customer,
  ExchangeRate,
  PosProduct,
  PosUnit,
  PosVariant,
  SalePaymentInput,
  SaleResult,
  SaleType,
  Shift,
} from '../types/pos'
import { formatKhr, formatUsd, khrTotal, priceFor, round2 } from '../utils/money'

function errorMessage(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg
  return fallback
}

export default function POS() {
  const { user, can } = useAuth()
  const t = useT()

  const [catalog, setCatalog] = useState<PosProduct[]>([])
  const [shift, setShift] = useState<Shift | null>(null)
  const [rate, setRate] = useState<ExchangeRate | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [scanMessage, setScanMessage] = useState('')
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)

  const [pickerProduct, setPickerProduct] = useState<PosProduct | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [discount, setDiscount] = useState('')
  const [cartOpen, setCartOpen] = useState(false) // cart drawer on small screens
  const [closingShift, setClosingShift] = useState(false)
  // Result of the last close, shown on the "open shift" screen
  const [closedNote, setClosedNote] = useState('')
  const [customerId, setCustomerId] = useState<number | null>(null)

  const [paymentOpen, setPaymentOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [saleError, setSaleError] = useState('')
  const [completed, setCompleted] = useState<{
    sale: SaleResult
    lines: CartLine[]
    customer: Customer | null
  } | null>(null)

  const searchInput = useRef<HTMLInputElement>(null)

  // Online order being completed (opened from Online Orders with ?order=ID)
  const [searchParams, setSearchParams] = useSearchParams()
  const orderParam = Number(searchParams.get('order')) || null
  const [onlineOrder, setOnlineOrder] = useState<{ id: number; order_no: string; contact_name: string } | null>(null)
  const [orderNotice, setOrderNotice] = useState('')

  // Invoice being edited (opened from Sales History with ?edit=SALE_ID).
  // Saving changes that same invoice; what was paid on it still counts.
  const editParam = Number(searchParams.get('edit')) || null
  const [editing, setEditing] = useState<{ id: number; invoice_no: string; paid: number } | null>(null)

  // Changing the selling price in the cart needs its own permission
  const canEditPrice = can('pos.edit_price')

  // ---------------- Loading ----------------

  const loadCatalog = useCallback(async () => {
    const data = await posService.getCatalog()
    setCatalog(data)
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [catalogData, shiftData, customerData] = await Promise.all([
        posService.getCatalog(),
        posService.getCurrentShift(),
        posService.getCustomers(),
      ])
      setCatalog(catalogData)
      setShift(shiftData)
      // Pick up the latest settings too (e.g. selling out-of-stock items)
      useShopSettings.getState().load()
      setCustomers(customerData)
      try {
        setRate(await posService.getLatestRate())
      } catch {
        setRate(null)
      }
    } catch (err) {
      setLoadError(errorMessage(err, translate('Failed to load POS data.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Put an online order into the cart once the catalog is loaded
  useEffect(() => {
    if (!orderParam || loading || !catalog.length || onlineOrder?.id === orderParam) return
    let cancelled = false
    onlineOrderService
      .get(orderParam)
      .then((order) => {
        if (cancelled) return
        if (!['pending', 'confirmed', 'ready'].includes(order.status)) {
          setOrderNotice(translate('Online order {no} is already {status}.', { no: order.order_no, status: translate(order.status) }))
          setSearchParams({}, { replace: true })
          return
        }
        const lines: CartLine[] = []
        const missing: string[] = []
        for (const item of order.items) {
          const product = catalog.find((p) => p.variants.some((v) => v.id === item.variant_id))
          const variant = product?.variants.find((v) => v.id === item.variant_id)
          const unit = product?.units.find((u) => u.product_unit_id === item.product_unit_id)
          const price = product && variant && unit ? priceFor(product.prices, variant.price_group_id, unit.product_unit_id) : null
          if (!product || !variant || !unit || price == null) {
            missing.push(`${item.product_name_en} - ${item.variant_name}`)
            continue
          }
          lines.push({
            key: `${variant.id}-${unit.product_unit_id}`,
            product,
            variant,
            unit,
            qty: item.qty,
            unitPrice: price,
            listPrice: price,
          })
        }
        setCart(lines)
        setDiscount('')
        setCustomerId(order.customer_id)
        setOnlineOrder({ id: order.id, order_no: order.order_no, contact_name: order.contact_name })
        setOrderNotice(missing.length ? translate('Not available any more, left out: {items}', { items: missing.join(', ') }) : '')
      })
      .catch((err) => {
        if (!cancelled) setOrderNotice(errorMessage(err, translate('Could not load the online order.')))
      })
    return () => {
      cancelled = true
    }
  }, [orderParam, loading, catalog, onlineOrder?.id, setSearchParams])

  const leaveOnlineOrder = () => {
    setOnlineOrder(null)
    setOrderNotice('')
    setSearchParams({}, { replace: true })
  }

  // Put the invoice being edited into the cart once the catalog is loaded
  useEffect(() => {
    if (!editParam || loading || !catalog.length || editing?.id === editParam) return
    let cancelled = false
    saleHistoryService
      .detail(editParam)
      .then((detail) => {
        if (cancelled) return
        const { sale } = detail
        if (sale.status !== 'completed') {
          setOrderNotice(translate('Invoice {no} is {status} and can’t be edited.', { no: sale.invoice_no, status: translate(sale.status) }))
          setSearchParams({}, { replace: true })
          return
        }
        const lines: CartLine[] = []
        const missing: string[] = []
        for (const item of detail.items) {
          const product = catalog.find((p) => p.id === item.product_id)
          const variant = product?.variants.find((v) => v.id === item.variant_id)
          const unit = product?.units.find((u) => u.unit_id === item.unit_id)
          if (!product || !variant || !unit) {
            missing.push(`${item.product_name_en} - ${item.variant_name}`)
            continue
          }
          const unitPrice = Number(item.unit_price_usd)
          const listPrice = priceFor(product.prices, variant.price_group_id, unit.product_unit_id) ?? unitPrice
          const key = `${variant.id}-${unit.product_unit_id}`
          const same = lines.find((l) => l.key === key)
          if (same) same.qty += item.qty
          else lines.push({ key, product, variant, unit, qty: item.qty, unitPrice, listPrice })
        }
        setOnlineOrder(null)
        setCart(lines)
        setDiscount(Number(sale.discount_usd) > 0 ? String(Number(sale.discount_usd)) : '')
        setCustomerId(detail.customer?.id ?? null)
        setEditing({ id: sale.id, invoice_no: sale.invoice_no, paid: Number(sale.paid_usd) })
        setOrderNotice(missing.length ? translate('Not available any more, left out: {items}', { items: missing.join(', ') }) : '')
      })
      .catch((err) => {
        if (!cancelled) setOrderNotice(errorMessage(err, translate('Could not load the invoice.')))
      })
    return () => {
      cancelled = true
    }
  }, [editParam, loading, catalog, editing?.id, setSearchParams])

  const leaveEditing = () => {
    setEditing(null)
    setOrderNotice('')
    setSearchParams({}, { replace: true })
  }

  // ---------------- Product list ----------------

  // Categories that have sellable products, with how many each has
  const categories = useMemo(() => {
    const map = new Map<number, PosCategory>()
    catalog.forEach((p) => {
      const existing = map.get(p.category_id)
      if (existing) existing.count += 1
      else
        map.set(p.category_id, {
          id: p.category_id,
          name_en: p.category_name ?? 'Other',
          name_km: p.category_name_km ?? '',
          count: 1,
        })
    })
    return [...map.values()].sort((a, b) => a.name_en.localeCompare(b.name_en))
  }, [catalog])

  const selectedCategory =
    categoryId === 'all' ? null : categories.find((c) => c.id === categoryId) ?? null

  const visibleProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return catalog.filter((p) => {
      if (categoryId !== 'all' && p.category_id !== categoryId) return false
      if (!keyword) return true
      return (
        p.name_en.toLowerCase().includes(keyword) ||
        p.name_km.toLowerCase().includes(keyword) ||
        p.sku.toLowerCase().includes(keyword) ||
        p.variants.some(
          (v) =>
            v.name.toLowerCase().includes(keyword) ||
            v.barcode === keyword ||
            v.sku.toLowerCase() === keyword
        )
      )
    })
  }, [catalog, search, categoryId])

  // Lowest price of the smallest unit, shown on the product card
  const cardPrice = (p: PosProduct) => {
    const unit = p.units[0]
    if (!unit) return null
    const values = p.variants
      .map((v) => priceFor(p.prices, v.price_group_id, unit.product_unit_id))
      .filter((v): v is number => v != null)
    return values.length ? { price: Math.min(...values), unit } : null
  }

  const totalStock = (p: PosProduct) =>
    p.variants.reduce((sum, v) => sum + v.stock_base, 0)

  // ---------------- Cart ----------------

  // Base units (e.g. cans) already in the cart, per flavor
  const reservedBase = useMemo(() => {
    const map: Record<number, number> = {}
    cart.forEach((l) => {
      map[l.variant.id] = (map[l.variant.id] || 0) + l.qty * l.unit.factor
    })
    return map
  }, [cart])

  const addLines = useCallback(
    (product: PosProduct, lines: { variant: PosVariant; unit: PosUnit; qty: number }[]) => {
      setCart((prev) => {
        const next = [...prev]
        for (const { variant, unit, qty } of lines) {
          const price = priceFor(product.prices, variant.price_group_id, unit.product_unit_id)
          if (price == null || qty <= 0) continue
          const key = `${variant.id}-${unit.product_unit_id}`
          const existing = next.findIndex((l) => l.key === key)
          if (existing >= 0) {
            next[existing] = { ...next[existing], qty: next[existing].qty + qty }
          } else {
            next.push({ key, product, variant, unit, qty, unitPrice: price, listPrice: price })
          }
        }
        return next
      })
    },
    []
  )

  const setLineQty = (key: string, qty: number) => {
    setCart((prev) =>
      qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty } : l))
    )
  }

  // Cashier overrides the price of one unit on a cart line
  const setLinePrice = (key: string, price: number) => {
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, unitPrice: price } : l)))
  }

  const subtotal = round2(cart.reduce((sum, l) => sum + round2(l.qty * l.unitPrice), 0))
  const discountUsd = Math.min(round2(Number(discount) || 0), subtotal)
  const total = round2(subtotal - discountUsd)
  const buyRate = Number(rate?.usd_buy_rate) || 0
  const sellRate = Number(rate?.usd_sell_rate) || 0
  const itemCount = cart.reduce((sum, l) => sum + l.qty, 0)

  // Admin can allow selling items that are out of stock (Settings)
  const allowNegativeStock = useShopSettings((s) => s.settings.allow_negative_stock)
  const stockProblems = allowNegativeStock
    ? []
    : cart.filter((l) => (reservedBase[l.variant.id] || 0) > l.variant.stock_base)

  // ---------------- Barcode / search ----------------

  const handleSearchEnter = () => {
    const code = search.trim()
    if (!code) return

    // 1. Exact flavor barcode → add 1 of the smallest unit straight to the cart
    for (const product of catalog) {
      const variant = product.variants.find((v) => v.barcode === code || v.sku === code)
      if (variant) {
        const unit = product.units[0]
        if (!unit || priceFor(product.prices, variant.price_group_id, unit.product_unit_id) == null) {
          setScanMessage(t('{name} has no price.', { name: `${product.name_km || product.name_en} - ${variant.name}` }))
        } else {
          addLines(product, [{ variant, unit, qty: 1 }])
          setScanMessage(t('Added {name}', { name: `${product.name_km || product.name_en} - ${variant.name}` }))
        }
        setSearch('')
        return
      }
    }

    // 2. Only one product matches → open its flavor picker
    if (visibleProducts.length === 1) {
      setPickerProduct(visibleProducts[0])
      setSearch('')
      setScanMessage('')
      return
    }

    setScanMessage(visibleProducts.length ? '' : t('No product found for "{code}"', { code }))
  }

  // ---------------- Keyboard shortcuts ----------------

  const anyModalOpen =
    !!pickerProduct || paymentOpen || !!completed || categoryPickerOpen || confirmClearOpen

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (anyModalOpen) return
      if (e.key === 'F2') {
        e.preventDefault()
        searchInput.current?.focus()
      }
      if (e.key === 'F9' && cart.length && !stockProblems.length) {
        e.preventDefault()
        setSaleError('')
        setPaymentOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [anyModalOpen, cart.length, stockProblems.length])

  // Keep the scanner input focused while no popup is open
  useEffect(() => {
    if (!anyModalOpen) searchInput.current?.focus()
  }, [anyModalOpen])

  // ---------------- Checkout ----------------

  const handleConfirmPayment = async (
    payments: SalePaymentInput[],
    changeCurrency: Currency,
    saleType: SaleType
  ) => {
    if (!shift) return
    setSubmitting(true)
    setSaleError('')
    try {
      const items = cart.map((l) => ({
        variant_id: l.variant.id,
        product_unit_id: l.unit.product_unit_id,
        qty: l.qty,
        ...(l.unitPrice !== l.listPrice ? { unit_price_usd: l.unitPrice } : {}),
      }))
      const sale = editing
        ? await posService.editSale(editing.id, {
            shift_id: shift.id,
            sale_type: saleType,
            customer_id: customerId,
            discount_usd: discountUsd,
            change_currency: changeCurrency,
            payments,
            items,
          })
        : await posService.createSale({
            shift_id: shift.id,
            sale_type: saleType,
            customer_id: customerId,
            discount_usd: discountUsd,
            change_currency: changeCurrency,
            payments,
            items,
            ...(onlineOrder ? { online_order_id: onlineOrder.id } : {}),
          })
      setCompleted({
        sale,
        lines: cart,
        customer: customers.find((c) => c.id === customerId) ?? null,
      })
      setPaymentOpen(false)
      setCartOpen(false)
      setCart([])
      setDiscount('')
      setCustomerId(null)
      if (onlineOrder) leaveOnlineOrder()
      if (editing) leaveEditing()
      loadCatalog().catch(() => undefined) // refresh stock
    } catch (err) {
      setSaleError(errorMessage(err, t('Could not save the sale.')))
    } finally {
      setSubmitting(false)
    }
  }

  // ---------------- Render ----------------

  if (loading) {
    return <div className="py-20 text-center text-sm text-slate-400">{t('Loading POS…')}</div>
  }

  if (loadError) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-red-600">{loadError}</p>
        <button onClick={loadAll} className="mt-3 text-sm font-semibold text-blue-600">
          {t('Try again')}
        </button>
      </div>
    )
  }

  if (!shift) {
    return (
      <div className="space-y-4">
        {closedNote && (
          <div className="mx-auto max-w-md rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {closedNote}
          </div>
        )}
        <OpenShiftCard
          onOpened={(s) => {
            setClosedNote('')
            setShift(s)
          }}
        />
      </div>
    )
  }

  if (!rate || !buyRate || !sellRate) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
        {t("No exchange rate is set. Add today's USD buy and sell rate before selling.")}
        <button onClick={loadAll} className="mt-3 block w-full font-semibold text-blue-600">
          {t('Reload')}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-20 xl:h-[calc(100vh-9rem)] xl:flex-row xl:pb-0">
      {/* ============ LEFT: products ============ */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white">
        <div className="space-y-3 border-b border-slate-100 p-3 sm:p-4">
          <div className="flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 focus-within:border-blue-500">
              <ScanBarcode size={20} className="text-slate-400" />
              <input
                ref={searchInput}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setScanMessage('')
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchEnter()}
                placeholder={t('Scan barcode or search product…  (F2)')}
                className="w-full text-sm outline-none"
              />
            </div>
            <button
              onClick={() => setCategoryPickerOpen(true)}
              title={t('Choose category')}
              className={`flex max-w-[45%] items-center gap-2 rounded-lg border px-3 text-sm font-semibold sm:max-w-[16rem] ${
                selectedCategory
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid size={18} className="shrink-0" />
              <span className="hidden text-slate-400 sm:inline">{t('Category:')}</span>
              <span className="truncate">{selectedCategory ? selectedCategory.name_km || selectedCategory.name_en : t('All')}</span>
              <ChevronDown size={16} className="shrink-0" />
            </button>
            <button
              onClick={() => loadCatalog().catch(() => undefined)}
              title={t('Refresh products and stock')}
              className="rounded-lg border border-slate-200 px-3 text-slate-500 hover:bg-slate-50"
            >
              <RefreshCw size={18} />
            </button>
            <button
              onClick={() => setClosingShift(true)}
              title={t('Close shift (count the cash drawer)')}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Lock size={17} />
              <span className="hidden lg:inline">{t('Close shift')}</span>
            </button>
          </div>

          {scanMessage && <p className="text-xs font-semibold text-blue-600">{scanMessage}</p>}

          {selectedCategory && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-500">
                {t('Showing')} <b className="text-slate-800">{selectedCategory.name_km || selectedCategory.name_en}</b> · {visibleProducts.length === 1 ? t('1 item') : t('{n} items', { n: visibleProducts.length })}
              </span>
              <button
                onClick={() => setCategoryId('all')}
                className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                <X size={12} /> {t('Show all')}
              </button>
            </div>
          )}
        </div>

        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 p-3 sm:grid-cols-3 sm:gap-3 sm:p-4 md:grid-cols-4 xl:grid-cols-3 xl:overflow-y-auto 2xl:grid-cols-4">
          {visibleProducts.map((p) => {
            const info = cardPrice(p)
            const stock = totalStock(p)
            return (
              <button
                key={p.id}
                onClick={() => setPickerProduct(p)}
                className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-2.5 text-left transition hover:border-blue-400 hover:shadow-sm sm:p-3"
              >
                <div className="mb-2 flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-50 sm:h-24">
                  {p.image_url ? (
                    <img
                      src={fileUrl(p.image_url) ?? ''}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package size={24} className="text-slate-300" />
                  )}
                </div>
                <p className="line-clamp-2 text-base font-semibold leading-snug text-slate-800 sm:text-lg">
                  {p.name_km || p.name_en}
                </p>
                {p.name_km && <p className="truncate text-xs text-slate-500">{p.name_en}</p>}
                <p className="mt-1 text-xs text-slate-400">
                  {p.variants.length === 1 ? t('1 flavor') : t('{n} flavors', { n: p.variants.length })}
                </p>
                <div className="mt-auto pt-2">
                  <p className="truncate text-sm font-bold text-blue-600 sm:text-base">
                    {info ? (
                      <>
                        {formatUsd(info.price)}
                        <span className="text-xs font-semibold text-blue-400">/{info.unit.name_km || info.unit.name_en}</span>
                      </>
                    ) : '—'}
                  </p>
                  <p className={`text-xs ${stock <= 0 ? 'font-semibold text-red-500' : 'text-slate-400'}`}>
                    {t('Stock: {n}', { n: stock })}
                  </p>
                </div>
              </button>
            )
          })}
          {!visibleProducts.length && (
            <p className="col-span-full py-10 text-center text-sm text-slate-400">{t('No products found.')}</p>
          )}
        </div>
      </section>

      {/* ============ Small screens: cart bar + backdrop ============ */}
      <button
        onClick={() => setCartOpen(true)}
        className="fixed inset-x-3 bottom-3 z-30 lg:left-[16.75rem] flex items-center justify-between rounded-xl bg-blue-600 px-4 py-3.5 text-white shadow-lg xl:hidden"
      >
        <span className="flex items-center gap-2 font-semibold">
          <ShoppingCart size={20} />
          {t('Cart')}
          <span className="rounded-full bg-white/20 px-2 text-sm">{itemCount}</span>
        </span>
        <span className="text-lg font-bold">{formatUsd(total)}</span>
      </button>

      {cartOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={() => setCartOpen(false)} />
      )}

      {/* ============ RIGHT: cart (side panel on xl, drawer below) ============ */}
      <section
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-xl transition-transform duration-300 xl:static xl:z-auto xl:w-[380px] xl:max-w-none xl:translate-x-0 xl:rounded-xl xl:border xl:border-slate-200 xl:shadow-none ${
          cartOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <h2 className="flex items-center gap-2 font-bold text-slate-800">
            <ShoppingCart size={18} /> {t('Cart')}
            <span className="rounded-full bg-blue-50 px-2 text-xs text-blue-700">{itemCount}</span>
          </h2>
          <div className="flex items-center gap-3">
            {cart.length > 0 && (
              <button
                onClick={() => setConfirmClearOpen(true)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-500 hover:bg-red-50"
              >
                {t('Clear')}
              </button>
            )}
            <button
              onClick={() => setCartOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 xl:hidden"
              aria-label={t('Close cart')}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {onlineOrder && (
          <div className="flex items-start gap-2 border-b border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
            <Globe size={16} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1">
              {t('Online order')} <b>{onlineOrder.order_no}</b> · {onlineOrder.contact_name}
              <span className="block text-xs text-blue-700/80">{t('Taking payment completes this order.')}</span>
            </p>
          </div>
        )}
        {editing && (
          <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            <Pencil size={16} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1">
              {t('Editing invoice')} <b>{editing.invoice_no}</b>
              <span className="block text-xs text-amber-800/80">
                {t('Paid before: {amount}. Saving changes this invoice (same number).', { amount: formatUsd(editing.paid) })}
              </span>
            </p>
            <button
              onClick={() => {
                setCart([])
                setDiscount('')
                setCustomerId(null)
                leaveEditing()
              }}
              className="shrink-0 rounded px-2 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              {t('Stop editing')}
            </button>
          </div>
        )}
        {orderNotice && (
          <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">{orderNotice}</p>
        )}

        <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
          {cart.map((line) => {
            const overStock = (reservedBase[line.variant.id] || 0) > line.variant.stock_base
            return (
              <div key={line.key} className="flex gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-slate-800">
                    {line.product.name_km || line.product.name_en}
                  </p>
                  {line.product.name_km && (
                    <p className="truncate text-xs text-slate-400">{line.product.name_en}</p>
                  )}
                  <p className="text-xs text-slate-500">
                    {line.variant.name} · {line.unit.name_km || line.unit.name_en}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-xs">
                    {canEditPrice ? (
                      <PriceInput
                        key={line.unitPrice}
                        value={line.unitPrice}
                        onChange={(price) => setLinePrice(line.key, price)}
                        custom={line.unitPrice !== line.listPrice}
                      />
                    ) : (
                      <span className="text-slate-500">{formatUsd(line.unitPrice)}</span>
                    )}
                    {canEditPrice && line.unitPrice !== line.listPrice && (
                      <>
                        <span className="text-slate-400 line-through">{formatUsd(line.listPrice)}</span>
                        <button
                          onClick={() => setLinePrice(line.key, line.listPrice)}
                          title={t('Back to normal price')}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        >
                          <RotateCcw size={12} />
                        </button>
                      </>
                    )}
                  </div>
                  {overStock && (
                    <p className={`text-xs font-semibold ${allowNegativeStock ? 'text-amber-600' : 'text-red-600'}`}>
                      {t('Only {n} {unit} in stock', { n: line.variant.stock_base, unit: line.product.units[0]?.name_km || line.product.units[0]?.name_en || '' })}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold text-slate-900">
                    {formatUsd(round2(line.qty * line.unitPrice))}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setLineQty(line.key, line.qty - 1)}
                      className="rounded border border-slate-200 p-1 hover:bg-slate-50"
                    >
                      {line.qty === 1 ? <Trash2 size={14} className="text-red-500" /> : <Minus size={14} />}
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) => setLineQty(line.key, parseInt(e.target.value, 10) || 0)}
                      className="w-12 rounded border border-slate-200 py-0.5 text-center text-sm font-semibold outline-none"
                    />
                    <button
                      onClick={() => setLineQty(line.key, line.qty + 1)}
                      className="rounded border border-slate-200 p-1 hover:bg-slate-50"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
          {!cart.length && (
            <p className="py-16 text-center text-sm text-slate-400">
              {t('Scan a barcode or tap a product to start.')}
            </p>
          )}
        </div>

        {/* Totals */}
        <div className="space-y-2 border-t border-slate-100 p-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>{t('Subtotal')}</span>
            <span>{formatUsd(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>{t('Discount ($)')}</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="0.00"
              className="w-24 rounded border border-slate-200 px-2 py-1 text-right outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-end justify-between pt-1">
            <span className="font-bold text-slate-900">{t('Total')}</span>
            <div className="text-right">
              <p className="text-2xl font-bold text-slate-900">{formatUsd(total)}</p>
              <p className="text-sm font-semibold text-slate-500">
                {formatKhr(khrTotal(total, buyRate))}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            {t('Rate: $1 = {buy}៛ (pay) / {sell}៛ (change)', { buy: buyRate.toLocaleString(), sell: sellRate.toLocaleString() })}
          </p>
          <button
            onClick={() => {
              setSaleError('')
              setPaymentOpen(true)
            }}
            disabled={!cart.length || stockProblems.length > 0}
            className="w-full rounded-xl bg-emerald-600 py-3.5 text-lg font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {t('Pay (F9)')}
          </button>
        </div>
      </section>

      {/* ============ Popups ============ */}
      {confirmClearOpen && (
        <ConfirmDialog
          danger
          title={t('Clear the cart?')}
          message={
            t('This removes all {lines} line(s) ({items} item(s), {total}) from the cart.', {
              lines: cart.length,
              items: itemCount,
              total: formatUsd(total),
            })
          }
          confirmLabel={t('Yes, clear cart')}
          cancelLabel={t('Keep items')}
          onConfirm={() => {
            setCart([])
            setDiscount('')
            if (onlineOrder) {
              setCustomerId(null)
              leaveOnlineOrder()
            }
            if (editing) {
              setCustomerId(null)
              leaveEditing()
            }
            setConfirmClearOpen(false)
          }}
          onCancel={() => setConfirmClearOpen(false)}
        />
      )}

      {categoryPickerOpen && (
        <CategoryPicker
          categories={categories}
          totalCount={catalog.length}
          selected={categoryId}
          onSelect={setCategoryId}
          onClose={() => setCategoryPickerOpen(false)}
        />
      )}

      {pickerProduct && (
        <FlavorPicker
          product={pickerProduct}
          reservedBase={reservedBase}
          onAdd={(lines) => {
            addLines(pickerProduct, lines)
            setPickerProduct(null)
          }}
          onClose={() => setPickerProduct(null)}
        />
      )}

      {paymentOpen && (
        <PaymentModal
          totalUsd={total}
          buyRate={buyRate}
          sellRate={sellRate}
          customers={onlineOrder ? customers.filter((c) => c.id === customerId) : customers}
          customerId={customerId}
          onCustomerChange={setCustomerId}
          submitting={submitting}
          error={saleError}
          onConfirm={handleConfirmPayment}
          onClose={() => setPaymentOpen(false)}
          alreadyPaidUsd={editing?.paid ?? 0}
          editingInvoice={editing?.invoice_no}
        />
      )}

      {closingShift && (
        <CloseShiftModal
          shiftId={shift.id}
          warning={cart.length ? t('There are {n} item(s) in the cart. They will be kept, but you need to open a new shift to sell them.', { n: cart.length }) : undefined}
          onClosed={(summary) => {
            const fmt = (d: string | null, f: (v: string) => string) =>
              d == null || Number(d) === 0 ? t('matches') : Number(d) > 0 ? t('over {amount}', { amount: f(d) }) : t('short {amount}', { amount: f(String(-Number(d))) })
            setClosingShift(false)
            setClosedNote(
              t('Shift closed. Dollars {usd}, riel {khr}.', { usd: fmt(summary.cash.USD.difference, formatUsd), khr: fmt(summary.cash.KHR.difference, formatKhr) })
            )
            setShift(null)
          }}
          onClose={() => setClosingShift(false)}
        />
      )}

      {completed && (
        <ReceiptModal
          sale={completed.sale}
          lines={completed.lines}
          cashierName={user?.full_name || user?.username || ''}
          customer={completed.customer}
          onNewSale={() => setCompleted(null)}
        />
      )}
    </div>
  )
}

// Price of one unit on a cart line. Keeps what the cashier is typing and
// applies it when they press Enter or leave the box.
function PriceInput({
  value,
  onChange,
  custom,
}: {
  value: number
  onChange: (price: number) => void
  custom: boolean
}) {
  // The parent re-mounts this input (via key) whenever the price changes,
  // so the draft always starts from the current price.
  // Show cents (1.20), keep extra digits only when the price has them (0.125)
  const t = useT()
  const shown = Math.round(value * 100) === value * 100 ? value.toFixed(2) : String(value)
  const [draft, setDraft] = useState(shown)

  const commit = () => {
    const price = Number(draft)
    if (draft.trim() === '' || !Number.isFinite(price) || price < 0) {
      setDraft(shown) // invalid → keep the old price
      return
    }
    const rounded = Math.round(price * 10000) / 10000
    if (rounded !== value) onChange(rounded)
    else setDraft(shown)
  }

  return (
    <label
      className={`flex items-center rounded border px-1.5 py-0.5 focus-within:border-blue-500 ${
        custom ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600'
      }`}
      title={t('Change price for this sale')}
    >
      $
      <input
        type="number"
        min={0}
        step="0.01"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setDraft(shown)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className="w-16 bg-transparent text-xs font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </label>
  )
}

function OpenShiftCard({ onOpened }: { onOpened: (shift: Shift) => void }) {
  const t = useT()
  const [usd, setUsd] = useState('')
  const [khr, setKhr] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = async () => {
    setSaving(true)
    setError('')
    try {
      onOpened(await posService.openShift(Number(usd) || 0, Number(khr) || 0))
    } catch (err) {
      setError(errorMessage(err, t('Could not open shift.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-bold text-slate-900">{t('Open your shift')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('Count the cash in the drawer before you start selling.')}</p>
      <label className="mt-4 block text-sm font-semibold text-slate-700">{t('Opening cash USD ($)')}</label>
      <input
        type="number"
        min={0}
        value={usd}
        onChange={(e) => setUsd(e.target.value)}
        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
      />
      <label className="mt-3 block text-sm font-semibold text-slate-700">{t('Opening cash Riel (៛)')}</label>
      <input
        type="number"
        min={0}
        value={khr}
        onChange={(e) => setKhr(e.target.value)}
        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
      />
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <button
        onClick={open}
        disabled={saving}
        className="mt-5 w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? t('Opening…') : t('Open shift')}
      </button>
    </div>
  )
}
