import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowDown, ArrowUp, Download, RefreshCw, Search } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { reportService } from '../services/reportService'
import { apiError } from '../services/customerService'
import type {
  DebtsReport,
  ProductReportItem,
  ProductsReport,
  SalesReport,
  StockReport,
  StockStatus,
} from '../types/report'
import { downloadCsv } from '../utils/csv'
import { formatKhr, formatUsd } from '../utils/money'
import { dateLocale, translate, useT } from '../i18n'

// Same chart colors as the dashboard
const SERIES = '#257de0'
const GRID = '#e2e8f0'
const AXIS_TEXT = '#64748b'

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }

type Tab = 'sales' | 'products' | 'stock' | 'debts'

const TABS: { id: Tab; label: string; dated: boolean }[] = [
  { id: 'sales', label: 'Sales', dated: true },
  { id: 'products', label: 'Products sold', dated: true },
  { id: 'stock', label: 'Stock', dated: false },
  { id: 'debts', label: 'Customer debt', dated: false },
]

// ---------------- Dates ----------------

// YYYY-MM-DD in local time (toISOString would give the UTC date)
function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function addDays(d: Date, n: number): Date {
  const copy = new Date(d)
  copy.setDate(copy.getDate() + n)
  return copy
}

type PresetId = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'last-month'

const PRESETS: { id: PresetId; label: string; range: () => [Date, Date] }[] = [
  { id: 'today', label: 'Today', range: () => [new Date(), new Date()] },
  { id: 'yesterday', label: 'Yesterday', range: () => [addDays(new Date(), -1), addDays(new Date(), -1)] },
  { id: '7d', label: 'Last 7 days', range: () => [addDays(new Date(), -6), new Date()] },
  { id: '30d', label: 'Last 30 days', range: () => [addDays(new Date(), -29), new Date()] },
  {
    id: 'month',
    label: 'This month',
    range: () => {
      const now = new Date()
      return [new Date(now.getFullYear(), now.getMonth(), 1), now]
    },
  },
  {
    id: 'last-month',
    label: 'Last month',
    range: () => {
      const now = new Date()
      return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)]
    },
  },
]

function presetRange(id: PresetId): { start: string; end: string } {
  const [s, e] = PRESETS.find((p) => p.id === id)!.range()
  return { start: isoDay(s), end: isoDay(e) }
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
}

function longDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
}

// ---------------- Page ----------------

export default function Reports() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('sales')
  const [preset, setPreset] = useState<PresetId | null>('30d')
  const [range, setRange] = useState(() => presetRange('30d'))
  const [reloadKey, setReloadKey] = useState(0)

  const dated = TABS.find((x) => x.id === tab)!.dated
  const rangeError = range.start && range.end && range.end < range.start ? translate('The end date is before the start date.') : ''

  const pickPreset = (id: PresetId) => {
    setPreset(id)
    setRange(presetRange(id))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Reports')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('Sales, products, stock and customer debt')}</p>
        </div>
        <button
          onClick={() => setReloadKey((k) => k + 1)}
          className="flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 sm:self-auto"
        >
          <RefreshCw size={16} /> {t('Refresh')}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === tb.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t(tb.label)}
          </button>
        ))}
      </div>

      {/* Date range (only for reports over a period) */}
      {dated ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Period">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => pickPreset(p.id)}
                aria-pressed={preset === p.id}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  preset === p.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t(p.label)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="date"
              value={range.start}
              max={range.end || undefined}
              onChange={(e) => {
                setPreset(null)
                setRange((r) => ({ ...r, start: e.target.value }))
              }}
              aria-label={t('From')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 outline-none focus:border-blue-500"
            />
            <span>{t('to')}</span>
            <input
              type="date"
              value={range.end}
              min={range.start || undefined}
              onChange={(e) => {
                setPreset(null)
                setRange((r) => ({ ...r, end: e.target.value }))
              }}
              aria-label={t('To')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 outline-none focus:border-blue-500"
            />
          </div>
          {rangeError && <p className="text-sm text-red-600">{rangeError}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-500">{t('Current figures, as of now')}</p>
      )}

      {tab === 'sales' && <SalesTab start={range.start} end={range.end} reloadKey={reloadKey} skip={!!rangeError} />}
      {tab === 'products' && (
        <ProductsTab start={range.start} end={range.end} reloadKey={reloadKey} skip={!!rangeError} />
      )}
      {tab === 'stock' && <StockTab reloadKey={reloadKey} />}
      {tab === 'debts' && <DebtsTab reloadKey={reloadKey} />}
    </div>
  )
}

// ---------------- Loading helper ----------------

function useReport<T>(fetcher: () => Promise<T>, deps: unknown[], skip = false) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(fetcher, deps)

  useEffect(() => {
    if (skip) return
    let cancelled = false
    setLoading(true)
    setError('')
    load()
      .then((result) => !cancelled && setData(result))
      .catch(
        (err) =>
          !cancelled &&
          setError(
            err?.response?.status === 403
              ? translate('Reports are only for admins and managers.')
              : apiError(err, translate('Failed to load the report.'))
          )
      )
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [load, skip])

  return { data, loading, error }
}

function ReportFrame({
  loading,
  error,
  hasData,
  children,
}: {
  loading: boolean
  error: string
  hasData: boolean
  children: ReactNode
}) {
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error}</div>
    )
  }
  if (!hasData) return <div className="h-96 animate-pulse rounded-xl bg-white" />
  return <div className={`space-y-4 ${loading ? 'opacity-60 transition-opacity' : ''}`}>{children}</div>
}

// ---------------- Shared bits ----------------

function Tiles({ tiles }: { tiles: { label: string; value: string; note?: string; tone?: 'bad' | 'warn' }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">{translate(tile.label)}</p>
          <p
            className={`mt-1 text-xl font-bold sm:text-2xl ${
              tile.tone === 'bad' ? 'text-red-600' : tile.tone === 'warn' ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {tile.value}
          </p>
          {tile.note && <p className="mt-1 text-xs text-slate-400">{translate(tile.note)}</p>}
        </div>
      ))}
    </div>
  )
}

function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-5">
        <div>
          <h3 className="font-bold text-slate-800">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

function CsvButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
    >
      <Download size={14} /> CSV
    </button>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-slate-400">{children}</p>
}

const TH = 'px-4 py-2.5 font-medium'
const TD = 'px-4 py-2'

// ---------------- Sales ----------------

function SalesTab({ start, end, reloadKey, skip }: { start: string; end: string; reloadKey: number; skip: boolean }) {
  const t = useT()
  const { data, loading, error } = useReport<SalesReport>(
    () => reportService.sales(start, end),
    [start, end, reloadKey],
    skip
  )
  const s = data?.summary
  const suffix = `${start}_to_${end}`

  return (
    <ReportFrame loading={loading} error={error} hasData={!!data}>
      {data && s && (
        <>
          <Tiles
            tiles={[
              { label: 'Sales', value: formatUsd(s.revenue_usd), note: translate('{n} invoices', { n: s.invoices }) },
              { label: 'Average sale', value: formatUsd(s.avg_sale_usd) },
              {
                label: 'Profit (est.)',
                value: formatUsd(s.profit_usd),
                note: translate('Cost {amount} at current cost prices', { amount: formatUsd(s.cost_usd) }),
                tone: Number(s.profit_usd) < 0 ? 'bad' : undefined,
              },
              { label: 'Discounts given', value: formatUsd(s.discount_usd) },
              { label: 'Sold on credit', value: formatUsd(s.credit_given_usd), note: 'Unpaid part of sales' },
              { label: 'Debt repaid', value: formatUsd(s.debt_repaid_usd), note: 'Repayments from customers' },
              {
                label: 'Voided',
                value: String(s.voided.count),
                note: s.voided.count ? formatUsd(s.voided.total_usd) : undefined,
              },
              {
                label: 'Refunded',
                value: String(s.refunded.count),
                note: s.refunded.count ? formatUsd(s.refunded.total_usd) : undefined,
              },
            ]}
          />

          <Card
            title={t('Sales per day')}
            subtitle={t('Completed sales, USD')}
            action={
              <CsvButton
                onClick={() =>
                  downloadCsv(
                    `sales-by-day_${suffix}.csv`,
                    ['Date', 'Invoices', 'Sales (USD)', 'Profit est. (USD)'],
                    data.by_day.map((d) => [d.date, d.invoices, d.revenue_usd, d.profit_usd])
                  )
                }
              />
            }
          >
            <div className="h-72 p-4 sm:px-5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.by_day.map((d) => ({
                    label: shortDate(d.date),
                    revenue: Number(d.revenue_usd),
                    profit: Number(d.profit_usd),
                    invoices: d.invoices,
                  }))}
                  margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
                  barCategoryGap={data.by_day.length > 31 ? 1 : '20%'}
                >
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={{ stroke: GRID }}
                    tick={{ fontSize: 12, fill: AXIS_TEXT }}
                    interval="preserveStartEnd"
                    minTickGap={16}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: AXIS_TEXT }}
                    tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                    width={56}
                  />
                  <Tooltip cursor={{ fill: '#f1f5f9' }} content={<DayTooltip />} />
                  <Bar dataKey="revenue" name={t('Sales')} fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title={t('Money received')}
              subtitle={t('By payment method and currency, incl. debt repayments')}
              action={
                <CsvButton
                  disabled={!data.payments.length}
                  onClick={() =>
                    downloadCsv(
                      `payments_${suffix}.csv`,
                      ['Method', 'Currency', 'Payments', 'Amount', 'Amount (USD)'],
                      data.payments.map((p) => [METHOD_LABEL[p.method] ?? p.method, p.currency, p.count, p.amount, p.amount_usd])
                    )
                  }
                />
              }
            >
              {data.payments.length === 0 ? (
                <Empty>{t('No payments in this period.')}</Empty>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs text-slate-500">
                      <th className={TH}>{t('Method')}</th>
                      <th className={`${TH} text-right`}>{t('Payments')}</th>
                      <th className={`${TH} text-right`}>{t('Amount')}</th>
                      <th className={`${TH} text-right`}>{t('In USD')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((p) => (
                      <tr key={`${p.method}-${p.currency}`} className="border-t border-slate-50">
                        <td className={`${TD} text-slate-800`}>
                          {t(METHOD_LABEL[p.method] ?? p.method)}{' '}
                          <span className="text-xs text-slate-400">{p.currency}</span>
                        </td>
                        <td className={`${TD} text-right text-slate-600`}>{p.count}</td>
                        <td className={`${TD} text-right text-slate-600`}>
                          {p.currency === 'KHR' ? formatKhr(p.amount) : formatUsd(p.amount)}
                        </td>
                        <td className={`${TD} text-right font-medium text-slate-800`}>{formatUsd(p.amount_usd)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-slate-200 font-semibold">
                      <td className={TD}>{t('Total')}</td>
                      <td className={`${TD} text-right`}>{data.payments.reduce((n, p) => n + p.count, 0)}</td>
                      <td />
                      <td className={`${TD} text-right`}>
                        {formatUsd(data.payments.reduce((n, p) => n + Number(p.amount_usd), 0))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </Card>

            <Card title={t('Sales by cashier')} subtitle={t('Completed sales')}>
              {data.by_cashier.length === 0 ? (
                <Empty>{t('No sales in this period.')}</Empty>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs text-slate-500">
                      <th className={TH}>{t('Cashier')}</th>
                      <th className={`${TH} text-right`}>{t('Invoices')}</th>
                      <th className={`${TH} text-right`}>{t('Sales')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.by_cashier.map((c) => (
                      <tr key={c.cashier_id} className="border-t border-slate-50">
                        <td className={`${TD} text-slate-800`}>{c.name}</td>
                        <td className={`${TD} text-right text-slate-600`}>{c.invoices}</td>
                        <td className={`${TD} text-right font-medium text-slate-800`}>{formatUsd(c.revenue_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          <Card
            title={t('Sales by category')}
            subtitle={t('Item totals before invoice discounts · profit at current cost prices')}
            action={
              <CsvButton
                disabled={!data.by_category.length}
                onClick={() =>
                  downloadCsv(
                    `sales-by-category_${suffix}.csv`,
                    ['Category', 'Qty (base units)', 'Sales (USD)', 'Profit est. (USD)'],
                    data.by_category.map((c) => [c.name_en, c.qty_base, c.revenue_usd, c.profit_usd])
                  )
                }
              />
            }
          >
            {data.by_category.length === 0 ? (
              <Empty>{t('No sales in this period.')}</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs text-slate-500">
                      <th className={TH}>{t('Category')}</th>
                      <th className={`${TH} text-right`}>{t('Qty')}</th>
                      <th className={`${TH} text-right`}>{t('Sales')}</th>
                      <th className={`${TH} text-right`}>{t('Share')}</th>
                      <th className={`${TH} text-right`}>{t('Profit (est.)')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const total = data.by_category.reduce((n, c) => n + Number(c.revenue_usd), 0)
                      return data.by_category.map((c) => {
                        const share = total ? (Number(c.revenue_usd) / total) * 100 : 0
                        return (
                          <tr key={c.category_id} className="border-t border-slate-50">
                            <td className={`${TD} text-slate-800`}>{c.name_en}</td>
                            <td className={`${TD} text-right text-slate-600`}>{c.qty_base.toLocaleString()}</td>
                            <td className={`${TD} text-right font-medium text-slate-800`}>{formatUsd(c.revenue_usd)}</td>
                            <td className={`${TD} text-right`}>
                              <div className="flex items-center justify-end gap-2">
                                <div className="hidden h-1.5 w-20 rounded-full bg-slate-100 sm:block">
                                  <div className="h-1.5 rounded-full" style={{ width: `${share}%`, background: SERIES }} />
                                </div>
                                <span className="w-10 text-slate-500">{share.toFixed(0)}%</span>
                              </div>
                            </td>
                            <td
                              className={`${TD} text-right ${Number(c.profit_usd) < 0 ? 'text-red-600' : 'text-slate-600'}`}
                            >
                              {formatUsd(c.profit_usd)}
                            </td>
                          </tr>
                        )
                      })
                    })()}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </ReportFrame>
  )
}

interface DayTooltipProps {
  active?: boolean
  payload?: { payload: { label: string; revenue: number; profit: number; invoices: number } }[]
}

function DayTooltip({ active, payload }: DayTooltipProps) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">{p.label}</p>
      <p className="flex items-center gap-2 text-slate-600">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: SERIES }} />
        {translate('Sales')} <b className="ml-auto pl-3 text-slate-900">{formatUsd(p.revenue)}</b>
      </p>
      <p className="mt-0.5 flex text-slate-500">
        {translate('Invoices')} <span className="ml-auto pl-3 text-slate-700">{p.invoices}</span>
      </p>
      <p className="mt-0.5 flex text-slate-500">
        {translate('Profit (est.)')}
        <span className={`ml-auto pl-3 ${p.profit < 0 ? 'text-red-600' : 'text-slate-700'}`}>{formatUsd(p.profit)}</span>
      </p>
    </div>
  )
}

// ---------------- Products sold ----------------

type ProductSort = 'name_en' | 'qty_base' | 'revenue_usd' | 'profit_usd' | 'margin_pct'

function ProductsTab({ start, end, reloadKey, skip }: { start: string; end: string; reloadKey: number; skip: boolean }) {
  const t = useT()
  const { data, loading, error } = useReport<ProductsReport>(
    () => reportService.products(start, end),
    [start, end, reloadKey],
    skip
  )
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: ProductSort; desc: boolean }>({ key: 'revenue_usd', desc: true })

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (data?.items ?? []).filter(
      (i) =>
        !q ||
        i.name_en.toLowerCase().includes(q) ||
        i.name_km.includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        (i.category ?? '').toLowerCase().includes(q)
    )
    const value = (i: ProductReportItem) =>
      sort.key === 'name_en' ? i.name_en.toLowerCase() : Number(i[sort.key] ?? -Infinity)
    return [...list].sort((a, b) => {
      const x = value(a)
      const y = value(b)
      const cmp = x < y ? -1 : x > y ? 1 : 0
      return sort.desc ? -cmp : cmp
    })
  }, [data, query, sort])

  const totals = useMemo(() => {
    const rev = items.reduce((n, i) => n + Number(i.revenue_usd), 0)
    const cost = items.reduce((n, i) => n + Number(i.cost_usd), 0)
    return { rev, cost, profit: rev - cost }
  }, [items])

  const header = (key: ProductSort, label: string, right = true) => (
    <th className={`${TH} ${right ? 'text-right' : ''}`}>
      <button
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'name_en' }))}
        className={`inline-flex items-center gap-1 hover:text-slate-800 ${sort.key === key ? 'text-slate-800' : ''}`}
      >
        {t(label)}
        {sort.key === key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
      </button>
    </th>
  )

  return (
    <ReportFrame loading={loading} error={error} hasData={!!data}>
      {data && (
        <>
          <Tiles
            tiles={[
              { label: 'Products sold', value: String(data.items.length) },
              { label: 'Sales', value: formatUsd(data.items.reduce((n, i) => n + Number(i.revenue_usd), 0)), note: 'Before invoice discounts' },
              { label: 'Cost (est.)', value: formatUsd(data.items.reduce((n, i) => n + Number(i.cost_usd), 0)) },
              { label: 'Profit (est.)', value: formatUsd(data.items.reduce((n, i) => n + Number(i.profit_usd), 0)) },
            ]}
          />
          <Card
            title={t('Products sold')}
            subtitle={t('Quantities in base units · cost and profit at current cost prices')}
            action={
              <CsvButton
                disabled={!items.length}
                onClick={() =>
                  downloadCsv(
                    `products-sold_${start}_to_${end}.csv`,
                    ['SKU', 'Product', 'Product (Khmer)', 'Category', 'Invoices', 'Qty (base units)', 'Sales (USD)', 'Cost est. (USD)', 'Profit est. (USD)', 'Margin %'],
                    items.map((i) => [i.sku, i.name_en, i.name_km, i.category, i.invoices, i.qty_base, i.revenue_usd, i.cost_usd, i.profit_usd, i.margin_pct])
                  )
                }
              />
            }
          >
            <div className="border-b border-slate-100 p-3 sm:px-5">
              <label className="relative block max-w-sm">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Search product, SKU or category')}
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                />
              </label>
            </div>
            {items.length === 0 ? (
              <Empty>{data.items.length ? translate('No products match your search.') : translate('No sales in this period.')}</Empty>
            ) : (
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-xs text-slate-500">
                      {header('name_en', 'Product', false)}
                      <th className={`${TH} hidden md:table-cell`}>{t('Category')}</th>
                      {header('qty_base', 'Qty')}
                      {header('revenue_usd', 'Sales')}
                      <th className={`${TH} hidden text-right lg:table-cell`}>{t('Cost')}</th>
                      {header('profit_usd', 'Profit')}
                      {header('margin_pct', 'Margin')}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.product_id} className="border-t border-slate-50 hover:bg-slate-50">
                        <td className={TD}>
                          <Link to={`/products/${i.product_id}`} className="font-medium text-slate-800 hover:text-blue-600">
                            {i.name_en}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {i.sku} · {i.invoices} invoice{i.invoices === 1 ? '' : 's'}
                          </p>
                        </td>
                        <td className={`${TD} hidden text-slate-500 md:table-cell`}>{i.category ?? '—'}</td>
                        <td className={`${TD} text-right text-slate-600`}>{i.qty_base.toLocaleString()}</td>
                        <td className={`${TD} text-right font-medium text-slate-800`}>{formatUsd(i.revenue_usd)}</td>
                        <td className={`${TD} hidden text-right text-slate-500 lg:table-cell`}>{formatUsd(i.cost_usd)}</td>
                        <td className={`${TD} text-right ${Number(i.profit_usd) < 0 ? 'text-red-600' : 'text-slate-600'}`}>
                          {formatUsd(i.profit_usd)}
                        </td>
                        <td className={`${TD} text-right ${Number(i.margin_pct) < 0 ? 'text-red-600' : 'text-slate-500'}`}>
                          {i.margin_pct == null ? '—' : `${i.margin_pct}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 bg-white">
                    <tr className="border-t border-slate-200 font-semibold text-slate-800">
                      <td className={TD}>{t('Total ({n})', { n: items.length })}</td>
                      <td className="hidden md:table-cell" />
                      <td />
                      <td className={`${TD} text-right`}>{formatUsd(totals.rev)}</td>
                      <td className={`${TD} hidden text-right lg:table-cell`}>{formatUsd(totals.cost)}</td>
                      <td className={`${TD} text-right`}>{formatUsd(totals.profit)}</td>
                      <td className={`${TD} text-right`}>
                        {totals.rev ? `${((totals.profit / totals.rev) * 100).toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </ReportFrame>
  )
}

// ---------------- Stock ----------------

const STOCK_BADGE: Record<StockStatus, string> = {
  ok: 'bg-emerald-50 text-emerald-700',
  low: 'bg-amber-50 text-amber-700',
  out: 'bg-red-50 text-red-600',
}

function StockTab({ reloadKey }: { reloadKey: number }) {
  const t = useT()
  const { data, loading, error } = useReport<StockReport>(() => reportService.stock(), [reloadKey])
  const [filter, setFilter] = useState<'all' | 'attention'>('all')
  const [query, setQuery] = useState('')

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.items ?? []).filter(
      (i) =>
        (filter === 'all' || i.status !== 'ok') &&
        (!q ||
          i.product_name_en.toLowerCase().includes(q) ||
          i.variant_name.toLowerCase().includes(q) ||
          i.sku.toLowerCase().includes(q) ||
          (i.category ?? '').toLowerCase().includes(q))
    )
  }, [data, filter, query])

  return (
    <ReportFrame loading={loading} error={error} hasData={!!data}>
      {data && (
        <>
          <Tiles
            tiles={[
              { label: 'Stock value', value: formatUsd(data.summary.value_usd), note: 'At current cost prices' },
              { label: 'Active flavors', value: data.summary.flavors.toLocaleString() },
              {
                label: 'Low on stock',
                value: String(data.summary.low_count),
                note: 'At or below minimum',
                tone: data.summary.low_count ? 'warn' : undefined,
              },
              { label: 'Out of stock', value: String(data.summary.out_count), tone: data.summary.out_count ? 'bad' : undefined },
            ]}
          />
          <Card
            title={t('Stock on hand')}
            subtitle={t('Active flavors · quantities in base units')}
            action={
              <CsvButton
                disabled={!items.length}
                onClick={() =>
                  downloadCsv(
                    `stock_${isoDay(new Date())}.csv`,
                    ['SKU', 'Product', 'Flavor', 'Category', 'Stock (base units)', 'Minimum', 'Cost (USD)', 'Value (USD)', 'Status'],
                    items.map((i) => [i.sku, i.product_name_en, i.variant_name, i.category, i.stock_base, i.min_stock_base, i.cost_usd, i.value_usd, i.status])
                  )
                }
              />
            }
          >
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 sm:px-5">
              <label className="relative block w-full max-w-sm">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Search product, flavor, SKU or category')}
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                />
              </label>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Show">
                {(
                  [
                    ['all', 'All'],
                    ['attention', t('Low & out ({n})', { n: data.summary.low_count + data.summary.out_count })],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setFilter(id)}
                    aria-pressed={filter === id}
                    className={`rounded-md px-3 py-1 text-sm font-semibold ${
                      filter === id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            </div>
            {items.length === 0 ? (
              <Empty>{filter === 'attention' && !query ? translate('All stock is above minimum. 👍') : translate('Nothing matches.')}</Empty>
            ) : (
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-xs text-slate-500">
                      <th className={TH}>{t('Product')}</th>
                      <th className={`${TH} hidden md:table-cell`}>{t('Category')}</th>
                      <th className={`${TH} text-right`}>{t('Stock')}</th>
                      <th className={`${TH} hidden text-right sm:table-cell`}>{t('Min')}</th>
                      <th className={`${TH} hidden text-right lg:table-cell`}>{t('Cost')}</th>
                      <th className={`${TH} text-right`}>{t('Value')}</th>
                      <th className={TH}>{t('Status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.variant_id} className="border-t border-slate-50 hover:bg-slate-50">
                        <td className={TD}>
                          <Link to={`/products/${i.product_id}`} className="font-medium text-slate-800 hover:text-blue-600">
                            {i.product_name_en}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {i.variant_name} · {i.sku}
                          </p>
                        </td>
                        <td className={`${TD} hidden text-slate-500 md:table-cell`}>{i.category ?? '—'}</td>
                        <td className={`${TD} text-right font-medium text-slate-800`}>{i.stock_base.toLocaleString()}</td>
                        <td className={`${TD} hidden text-right text-slate-500 sm:table-cell`}>{i.min_stock_base}</td>
                        <td className={`${TD} hidden text-right text-slate-500 lg:table-cell`}>{formatUsd(i.cost_usd)}</td>
                        <td className={`${TD} text-right text-slate-600`}>{formatUsd(i.value_usd)}</td>
                        <td className={TD}>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STOCK_BADGE[i.status]}`}>
                            {i.status === 'ok' ? t('OK') : i.status === 'low' ? t('Low') : t('Out')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </ReportFrame>
  )
}

// ---------------- Customer debt ----------------

function DebtsTab({ reloadKey }: { reloadKey: number }) {
  const t = useT()
  const { data, loading, error } = useReport<DebtsReport>(() => reportService.debts(), [reloadKey])

  return (
    <ReportFrame loading={loading} error={error} hasData={!!data}>
      {data && (
        <>
          <Tiles
            tiles={[
              { label: 'Total owed', value: formatUsd(data.summary.total_usd) },
              { label: 'Customers with debt', value: String(data.summary.customers) },
              {
                label: 'Over credit limit',
                value: String(data.summary.over_limit),
                tone: data.summary.over_limit ? 'bad' : undefined,
              },
            ]}
          />
          <Card
            title={t('Who owes money')}
            subtitle={t('Largest balance first')}
            action={
              <CsvButton
                disabled={!data.items.length}
                onClick={() =>
                  downloadCsv(
                    `customer-debt_${isoDay(new Date())}.csv`,
                    ['Customer', 'Phone', 'Balance (USD)', 'Credit limit (USD)', 'Over limit', 'Last credit sale', 'Last repayment'],
                    data.items.map((d) => [
                      d.name,
                      d.phone,
                      d.balance_usd,
                      d.credit_limit_usd,
                      d.over_limit ? 'yes' : 'no',
                      d.last_credit_at?.slice(0, 10),
                      d.last_repayment_at?.slice(0, 10),
                    ])
                  )
                }
              />
            }
          >
            {data.items.length === 0 ? (
              <Empty>{t('No customer owes money. 👍')}</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs text-slate-500">
                      <th className={TH}>{t('Customer')}</th>
                      <th className={`${TH} text-right`}>{t('Balance')}</th>
                      <th className={`${TH} hidden text-right sm:table-cell`}>{t('Credit limit')}</th>
                      <th className={`${TH} hidden md:table-cell`}>{t('Last credit sale')}</th>
                      <th className={`${TH} hidden md:table-cell`}>{t('Last repayment')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((d) => (
                      <tr key={d.customer_id} className="border-t border-slate-50 hover:bg-slate-50">
                        <td className={TD}>
                          <Link
                            to={`/customer-ledger?customer=${d.customer_id}`}
                            className="font-medium text-slate-800 hover:text-blue-600"
                          >
                            {d.name}
                          </Link>
                          {d.phone && <p className="text-xs text-slate-400">{d.phone}</p>}
                        </td>
                        <td className={`${TD} text-right font-semibold ${d.over_limit ? 'text-red-600' : 'text-slate-800'}`}>
                          <span className="inline-flex items-center gap-1">
                            {d.over_limit && <AlertTriangle size={14} aria-label={t('Over credit limit')} />}
                            {formatUsd(d.balance_usd)}
                          </span>
                        </td>
                        <td className={`${TD} hidden text-right text-slate-500 sm:table-cell`}>
                          {Number(d.credit_limit_usd) ? formatUsd(d.credit_limit_usd) : translate('Not set')}
                        </td>
                        <td className={`${TD} hidden text-slate-500 md:table-cell`}>{longDate(d.last_credit_at)}</td>
                        <td className={`${TD} hidden text-slate-500 md:table-cell`}>{longDate(d.last_repayment_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </ReportFrame>
  )
}
