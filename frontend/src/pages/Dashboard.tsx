import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  RefreshCw,
  ShoppingCart,
  Table2,
  BarChart3,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { dashboardService } from '../services/dashboardService'
import { apiError } from '../services/customerService'
import type { Dashboard as DashboardData, DashboardDays, Totals } from '../types/dashboard'
import { formatUsd } from '../utils/money'
import { dateLocale, translate, useLang, useT } from '../i18n'

// Chart colors: one series hue (reference palette slot 1) + recessive chrome
const SERIES = '#257de0'
const GRID = '#e2e8f0'
const AXIS_TEXT = '#64748b'

const PERIODS: { days: DashboardDays; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
]

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
}

function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return translate('just now')
  if (minutes < 60) return translate('{n} min ago', { n: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return translate('{n} h ago', { n: hours })
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
}

// % change vs the previous value; null when there is nothing to compare with
function change(now: number, before: number): number | null {
  if (before === 0) return null
  return ((now - before) / Math.abs(before)) * 100
}

export default function Dashboard() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const [days, setDays] = useState<DashboardDays>(7)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await dashboardService.get(days))
    } catch (err) {
      setError(apiError(err, translate('Failed to load the dashboard.')))
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const [today] = useState(() => new Date())
  const todayLabel = today.toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Dashboard')}</h1>
          <p className="mt-1 text-sm text-slate-500">{todayLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/pos"
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ShoppingCart size={17} /> {t('Open POS')}
          </Link>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            aria-label={t('Refresh')}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && !data ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
            {t('Try again')}
          </button>
        </div>
      ) : (
        <div className={`space-y-6 ${loading && data ? 'opacity-60 transition-opacity' : ''}`}>
          {/* ---------- Today ---------- */}
          <section>
            <h2 className="mb-3 text-sm font-semibold text-slate-500">{t('Today vs yesterday')}</h2>
            <TotalsRow totals={data?.today} previousLabel={t('yesterday')} />
          </section>

          {/* Things to act on */}
          {data && <Alerts data={data} />}

          {/* ---------- Period ---------- */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-500">{t('Last {n} days vs the {n} days before', { n: days })}</h2>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label={t('Period')}>
                {PERIODS.map((p) => (
                  <button
                    key={p.days}
                    onClick={() => setDays(p.days)}
                    aria-pressed={days === p.days}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                      days === p.days ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {t(p.label)}
                  </button>
                ))}
              </div>
            </div>

            <TotalsRow totals={data?.period} previousLabel={t('previous {n} days', { n: days })} />

            <SalesTrend data={data} />

            <div className="grid gap-4 lg:grid-cols-3">
              <RankCard
                title={t('Top products')}
                subtitle={t('By sales')}
                empty={t('No sales in this period.')}
                rows={(data?.top_products ?? []).map((p) => ({
                  key: p.product_id,
                  label: p.name_en,
                  sub: t('{n} sold', { n: p.qty_base.toLocaleString() }),
                  value: Number(p.revenue_usd),
                  to: `/products/${p.product_id}`,
                }))}
              />
              <RankCard
                title={t('Top categories')}
                subtitle={t('By sales')}
                empty={t('No sales in this period.')}
                rows={(data?.top_categories ?? []).map((c) => ({
                  key: c.category_id,
                  label: c.name_en,
                  value: Number(c.revenue_usd),
                  to: `/products?category=${c.category_id}`,
                }))}
              />
              <RankCard
                title={t('Money received')}
                subtitle={t('By payment method, incl. debt repayments')}
                empty={t('No payments in this period.')}
                rows={(data?.payment_methods ?? []).map((m) => ({
                  key: m.method,
                  label: t(METHOD_LABEL[m.method] ?? m.method),
                  sub: m.count === 1 ? t('1 payment') : t('{n} payments', { n: m.count }),
                  value: Number(m.amount_usd),
                }))}
                showShare
              />
            </div>
          </section>

          {/* ---------- Lists ---------- */}
          <div className="grid gap-4 xl:grid-cols-3">
            <RecentSales data={data} />
            <StockWatch data={data} />
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------- KPI tiles ----------------

function TotalsRow({ totals, previousLabel }: { totals: (Totals & { previous: Totals }) | undefined; previousLabel: string }) {
  const tr = useT()
  const tiles: { label: string; value: (t: Totals) => number; money: boolean; note?: string }[] = [
    { label: 'Sales', value: (t) => Number(t.revenue_usd), money: true },
    { label: 'Invoices', value: (t) => t.invoices, money: false },
    { label: 'Average sale', value: (t) => Number(t.avg_sale_usd), money: true },
    { label: 'Profit (est.)', value: (t) => Number(t.profit_usd), money: true, note: 'At current cost prices' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {tiles.map((tile) => {
        const now = totals ? tile.value(totals) : undefined
        const before = totals ? tile.value(totals.previous) : undefined
        const pct = now != null && before != null ? change(now, before) : null
        return (
          <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" title={tile.note && tr(tile.note)}>
            <p className="text-xs text-slate-500 sm:text-sm">{tr(tile.label)}</p>
            <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              {now == null ? '–' : tile.money ? formatUsd(now) : now.toLocaleString()}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              {pct == null ? (
                <span>{totals ? tr('Nothing to compare — no data for {period}', { period: previousLabel }) : ' '}</span>
              ) : (
                <>
                  <span
                    className={`flex items-center font-semibold ${pct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}
                  >
                    {pct >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                    {pct >= 0 ? '+' : ''}
                    {pct.toFixed(0)}%
                  </span>
                  <span>{tr('vs {period}', { period: previousLabel })}</span>
                </>
              )}
            </p>
          </div>
        )
      })}
    </div>
  )
}

// ---------------- Alerts ----------------

function Alerts({ data }: { data: DashboardData }) {
  const t = useT()
  const items: { key: string; icon: ReactNode; text: ReactNode; to: string; tone: 'warn' | 'bad' | 'info' }[] = []
  if (data.stock.out_count) {
    items.push({
      key: 'out',
      icon: <AlertTriangle size={16} />,
      text: (
        <>
          <b>{data.stock.out_count}</b> {t('flavor(s) out of stock')}
        </>
      ),
      to: '/inventory',
      tone: 'bad',
    })
  }
  if (data.stock.low_count) {
    items.push({
      key: 'low',
      icon: <AlertTriangle size={16} />,
      text: (
        <>
          <b>{data.stock.low_count}</b> {t('flavor(s) low on stock')}
        </>
      ),
      to: '/inventory',
      tone: 'warn',
    })
  }
  if (Number(data.debt.total_usd) > 0) {
    items.push({
      key: 'debt',
      icon: <BookOpen size={16} />,
      text: (
        <>
          <b>{formatUsd(data.debt.total_usd)}</b> {t('owed by {n} customer(s)', { n: data.debt.customers })}
        </>
      ),
      to: '/customer-ledger',
      tone: 'info',
    })
  }
  if (data.open_shifts) {
    items.push({
      key: 'shifts',
      icon: <Clock size={16} />,
      text: (
        <>
          <b>{data.open_shifts}</b> {t('shift(s) still open')}
        </>
      ),
      to: '/pos',
      tone: 'info',
    })
  }
  if (!items.length) return null

  const toneClass = {
    bad: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
    warn: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
    info: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
  }
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${toneClass[item.tone]}`}
        >
          {item.icon}
          <span>{item.text}</span>
        </Link>
      ))}
    </div>
  )
}

// ---------------- Sales trend ----------------

function SalesTrend({ data }: { data: DashboardData | null }) {
  const t = useT()
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const points = (data?.sales_by_day ?? []).map((d) => ({
    date: d.date,
    label: shortDate(d.date),
    revenue: Number(d.revenue_usd),
    profit: Number(d.profit_usd),
    invoices: d.invoices,
  }))
  const many = points.length > 31

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">{t('Sales per day')}</h3>
          <p className="text-xs text-slate-400">{t('Completed sales, USD · hover a day for details')}</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label={t('View')}>
          <button
            onClick={() => setView('chart')}
            aria-pressed={view === 'chart'}
            className={`rounded-md p-1.5 ${view === 'chart' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}
            title={t('Chart')}
            aria-label={t('Chart view')}
          >
            <BarChart3 size={16} />
          </button>
          <button
            onClick={() => setView('table')}
            aria-pressed={view === 'table'}
            className={`rounded-md p-1.5 ${view === 'table' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}
            title={t('Table')}
            aria-label={t('Table view')}
          >
            <Table2 size={16} />
          </button>
        </div>
      </div>

      {!data ? (
        <div className="h-72 animate-pulse rounded-lg bg-slate-50" />
      ) : view === 'chart' ? (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={many ? 1 : '20%'}>
              <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="0" />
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
              <Tooltip cursor={{ fill: '#f1f5f9' }} content={<TrendTooltip />} />
              <Bar dataKey="revenue" name={t('Sales')} fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-100 text-xs text-slate-500">
                <th className="py-2 text-left">{t('Date')}</th>
                <th className="py-2 text-right">{t('Invoices')}</th>
                <th className="py-2 text-right">{t('Sales')}</th>
                <th className="py-2 text-right">{t('Profit (est.)')}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.date} className="border-b border-slate-50">
                  <td className="py-1.5 text-slate-600">{p.label}</td>
                  <td className="py-1.5 text-right text-slate-600">{p.invoices}</td>
                  <td className="py-1.5 text-right font-medium text-slate-800">{formatUsd(p.revenue)}</td>
                  <td className={`py-1.5 text-right ${p.profit < 0 ? 'text-red-600' : 'text-slate-600'}`}>
                    {formatUsd(p.profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

interface TrendTooltipProps {
  active?: boolean
  payload?: { payload: { label: string; revenue: number; profit: number; invoices: number } }[]
}

function TrendTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  const t = translate
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">{p.label}</p>
      <p className="flex items-center gap-2 text-slate-600">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: SERIES }} />
        {t('Sales')} <b className="ml-auto pl-3 text-slate-900">{formatUsd(p.revenue)}</b>
      </p>
      <p className="mt-0.5 flex text-slate-500">
        {t('Invoices')} <span className="ml-auto pl-3 text-slate-700">{p.invoices}</span>
      </p>
      <p className="mt-0.5 flex text-slate-500">
        {t('Profit (est.)')}
        <span className={`ml-auto pl-3 ${p.profit < 0 ? 'text-red-600' : 'text-slate-700'}`}>{formatUsd(p.profit)}</span>
      </p>
    </div>
  )
}

// ---------------- Ranked bars ----------------

interface RankRow {
  key: string | number
  label: string
  sub?: string
  value: number
  to?: string
}

function RankCard({
  title,
  subtitle,
  rows,
  empty,
  showShare = false,
}: {
  title: string
  subtitle: string
  rows: RankRow[]
  empty: string
  showShare?: boolean
}) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  const total = rows.reduce((n, r) => n + r.value, 0)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="font-bold text-slate-800">{title}</h3>
      <p className="mb-4 text-xs text-slate-400">{subtitle}</p>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const label = r.to ? (
              <Link to={r.to} className="truncate font-medium text-slate-800 hover:text-blue-600">
                {r.label}
              </Link>
            ) : (
              <span className="truncate font-medium text-slate-800">{r.label}</span>
            )
            return (
              <li key={r.key} title={`${r.label}: ${formatUsd(r.value)}${r.sub ? ` · ${r.sub}` : ''}`}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  {label}
                  <span className="shrink-0 font-semibold text-slate-900">
                    {formatUsd(r.value)}
                    {showShare && total > 0 && (
                      <span className="ml-1 font-normal text-slate-400">{Math.round((r.value / total) * 100)}%</span>
                    )}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full"
                    style={{ width: `${max ? Math.max(2, (r.value / max) * 100) : 0}%`, background: SERIES }}
                  />
                </div>
                {r.sub && <p className="mt-0.5 text-xs text-slate-400">{r.sub}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------------- Lists ----------------

const SALE_STATUS: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-700',
  voided: 'bg-slate-100 text-slate-600',
  refunded: 'bg-violet-50 text-violet-700',
}

function RecentSales({ data }: { data: DashboardData | null }) {
  const t = useT()
  const sales = data?.recent_sales ?? []
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
      <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-5">
        <div>
          <h3 className="font-bold text-slate-800">{t('Recent sales')}</h3>
          <p className="text-xs text-slate-400">{t('Latest 8 invoices')}</p>
        </div>
        <Link to="/sales" className="text-sm font-semibold text-blue-600 hover:underline">
          {t('View all')}
        </Link>
      </div>
      {!data ? (
        <div className="h-48 animate-pulse bg-slate-50" />
      ) : sales.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">{t('No sales yet.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-500">
                <th className="px-4 py-3 sm:px-5">{t('Invoice')}</th>
                <th className="px-4 py-3">{t('Customer')}</th>
                <th className="hidden px-4 py-3 md:table-cell">{t('Cashier')}</th>
                <th className="px-4 py-3 text-right">{t('Total')}</th>
                <th className="px-4 py-3 sm:pr-5">{t('Status')}</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="border-t border-slate-50 hover:bg-slate-50">
                  <td className="px-4 py-2.5 sm:px-5">
                    <p className="font-medium text-slate-800">{s.invoice_no}</p>
                    <p className="text-xs text-slate-400">{timeAgo(s.created_at)}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{s.customer_name ?? t('Walk-in')}</td>
                  <td className="hidden px-4 py-2.5 text-slate-500 md:table-cell">{s.cashier_name ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    <p className="font-semibold text-slate-800">{formatUsd(s.total_usd)}</p>
                    {Number(s.debt_usd) > 0 && (
                      <p className="text-xs text-amber-700">{t('{amount} on credit', { amount: formatUsd(s.debt_usd) })}</p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 sm:pr-5">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${SALE_STATUS[s.status] ?? ''}`}
                    >
                      {t(s.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function StockWatch({ data }: { data: DashboardData | null }) {
  const t = useT()
  const items = data?.stock.items ?? []
  const total = (data?.stock.low_count ?? 0) + (data?.stock.out_count ?? 0)
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-5">
        <div>
          <h3 className="font-bold text-slate-800">{t('Stock to reorder')}</h3>
          <p className="text-xs text-slate-400">
            {data ? t('{n} flavor(s) at or below minimum', { n: total }) : t('Loading…')}
          </p>
        </div>
        <Link to="/inventory" className="text-sm font-semibold text-blue-600 hover:underline">
          {t('Inventory')}
        </Link>
      </div>
      {!data ? (
        <div className="h-48 animate-pulse bg-slate-50" />
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-emerald-700">{t('All stock is above minimum. 👍')}</p>
      ) : (
        <ul className="divide-y divide-slate-50">
          {items.map((i) => {
            const out = i.stock_base <= 0
            return (
              <li key={i.variant_id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <Link
                    to={`/products/${i.product_id}`}
                    className="block truncate text-sm font-medium text-slate-800 hover:text-blue-600"
                  >
                    {i.product_name_en}
                  </Link>
                  <p className="text-xs text-slate-400">
                    {i.variant_name} · {t('min {n}', { n: i.min_stock_base })}
                  </p>
                </div>
                <span
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                    out ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <AlertTriangle size={12} />
                  {out ? t('Out') : t('{n} left', { n: i.stock_base })}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
