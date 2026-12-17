import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, FileText, HandCoins, Phone, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { ledgerService } from '../services/ledgerService'
import { posService } from '../services/posService'
import { apiError } from '../services/customerService'
import type { BalanceFilter, BalancesResult, CustomerBalance, Statement } from '../types/ledger'
import { formatKhr, formatUsd } from '../utils/money'
import { dateLocale, translate, useT } from '../i18n'

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'aba', label: 'ABA' },
  { value: 'wing', label: 'Wing' },
  { value: 'card', label: 'Card' },
] as const

const TYPE_LABEL = { credit_sale: 'Credit sale', repayment: 'Repayment', adjustment: 'Adjustment' }

function formatDate(iso: string, withTime = false): string {
  return new Date(iso).toLocaleString(dateLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export default function CustomerLedger() {
  const t = useT()
  const { can } = useAuth()
  const canAdjust = can('ledger.adjust')
  const [searchParams] = useSearchParams()

  const [result, setResult] = useState<BalancesResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [status, setStatus] = useState<BalanceFilter>('owing')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')

  // ?customer=ID opens that customer's statement
  const [statementFor, setStatementFor] = useState<number | null>(() => Number(searchParams.get('customer')) || null)
  const [repaying, setRepaying] = useState<{ id: number; name: string; balance: number } | null>(null)
  const [statementKey, setStatementKey] = useState(0)

  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await ledgerService.balances(status, search)
      if (id === requestId.current) setResult(data)
    } catch (err) {
      if (id === requestId.current) setError(apiError(err, 'Failed to load balances.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [status, search])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const afterChange = async (text: string) => {
    setNotice({ type: 'ok', text })
    setStatementKey((k) => k + 1) // reload an open statement
    await load()
  }

  const summary = result?.summary
  const items = result?.items ?? []
  const pick = (s: BalanceFilter) => setStatus((cur) => (cur === s && s !== 'owing' ? 'owing' : s))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Customer Ledger')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('Who owes the shop money, their statements, and debt repayments.')}
        </p>
      </div>

      {/* Summary (click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label={t('Total owed')}
          value={summary ? formatUsd(summary.total_owed_usd) : undefined}
          valueClass="text-blue-600"
          hint={t('All customers')}
        />
        <Stat
          label={t('Customers owing')}
          value={summary ? String(summary.customers_owing) : undefined}
          hint={status === 'owing' ? translate('Showing these') : translate('Show these')}
          active={status === 'owing'}
          onClick={() => pick('owing')}
        />
        <Stat
          label={t('Over credit limit')}
          value={summary ? String(summary.over_limit) : undefined}
          valueClass={summary?.over_limit ? 'text-red-600' : 'text-emerald-600'}
          hint={status === 'over_limit' ? translate('Showing these') : translate('Show these')}
          active={status === 'over_limit'}
          onClick={() => pick('over_limit')}
        />
        <Stat
          label={t('Shop owes them (credit)')}
          value={summary ? String(summary.customers_in_credit) : undefined}
          hint={status === 'credit' ? translate('Showing these') : translate('Show these')}
          active={status === 'credit'}
          onClick={() => pick('credit')}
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
            <h2 className="font-bold text-slate-800">{t('Balances')}</h2>
            <p className="mt-1 text-xs text-slate-400">{result ? `${items.length} customers` : 'Loading…'}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('Search name or phone…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BalanceFilter)}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Show')}
            >
              <option value="owing">{t('Owing money')}</option>
              <option value="over_limit">{t('Over credit limit')}</option>
              <option value="credit">{t('Shop owes them')}</option>
              <option value="all">{t('All customers')}</option>
            </select>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {loading && !result ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading balances…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <BookOpen size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">
              {status === 'owing' && !search ? translate('Nobody owes the shop money 🎉') : translate('No customers found')}
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="px-5 py-4">{t('Customer')}</th>
                  <th className="px-5 py-4 text-right">{t('Balance')}</th>
                  <th className="hidden px-5 py-4 md:table-cell">{t('Credit limit used')}</th>
                  <th className="hidden px-5 py-4 lg:table-cell">{t('Last repayment')}</th>
                  <th className="px-5 py-4 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <BalanceRow
                    key={c.customer_id}
                    c={c}
                    onStatement={() => setStatementFor(c.customer_id)}
                    onRepay={() =>
                      setRepaying({ id: c.customer_id, name: c.name, balance: Number(c.balance_usd) })
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {statementFor != null && (
        <StatementModal
          key={`${statementFor}-${statementKey}`}
          customerId={statementFor}
          canAdjust={canAdjust}
          onRepay={(s) => setRepaying({ id: s.customer.id, name: s.customer.name, balance: Number(s.balance_usd) })}
          onAdjusted={(name, balance) => afterChange(t('{name}: balance is now {amount}.', { name, amount: formatUsd(balance) }))}
          onClose={() => setStatementFor(null)}
        />
      )}

      {repaying && (
        <RepayModal
          customer={repaying}
          onSaved={(amount, balance) => {
            const name = repaying.name
            setRepaying(null)
            afterChange(t('Received {amount} from {name}. Still owes {balance}.', { amount: formatUsd(amount), name, balance: formatUsd(balance) }))
          }}
          onClose={() => setRepaying(null)}
        />
      )}
    </div>
  )
}

// ---------------- One row ----------------

function BalanceRow({ c, onStatement, onRepay }: { c: CustomerBalance; onStatement: () => void; onRepay: () => void }) {
  const t = useT()
  const balance = Number(c.balance_usd)
  const limit = Number(c.credit_limit_usd)
  const used = limit > 0 ? (balance / limit) * 100 : null
  const over = balance > 0 && balance > limit

  return (
    <tr className="border-b border-slate-50 hover:bg-slate-50">
      <td className="px-5 py-3">
        <button onClick={onStatement} className="text-left font-semibold text-slate-800 hover:text-blue-600">
          {c.name}
        </button>
        {!c.is_active && <span className="ml-2 text-xs text-red-500">{t('Inactive')}</span>}
        {c.phone ? (
          <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-xs text-blue-600">
            <Phone size={12} /> {c.phone}
          </a>
        ) : (
          <p className="text-xs text-slate-400">{t('No phone')}</p>
        )}
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-right">
        <span className={`text-base font-bold ${balance > 0 ? 'text-slate-900' : balance < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
          {formatUsd(Math.abs(balance))}
        </span>
        {balance < 0 && <p className="text-xs text-emerald-600">{t('in credit')}</p>}
      </td>
      <td className="hidden px-5 py-3 md:table-cell">
        {balance <= 0 ? (
          <span className="text-slate-400">—</span>
        ) : limit === 0 ? (
          <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600">{t('No credit allowed')}</span>
        ) : (
          <div className="w-40">
            <div className="flex justify-between text-xs">
              <span className={over ? 'font-semibold text-red-600' : 'text-slate-500'}>
                {over ? translate('Over limit') : `${Math.round(used ?? 0)}%`}
              </span>
              <span className="text-slate-400">{t('of {amount}', { amount: formatUsd(limit) })}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100">
              <div
                className={`h-1.5 rounded-full ${over ? 'bg-red-500' : (used ?? 0) >= 80 ? 'bg-amber-500' : 'bg-blue-500'}`}
                style={{ width: `${Math.min(100, used ?? 0)}%` }}
              />
            </div>
          </div>
        )}
      </td>
      <td className="hidden whitespace-nowrap px-5 py-3 text-slate-500 lg:table-cell">
        {c.last_repayment_at ? formatDate(c.last_repayment_at) : translate('Never')}
      </td>
      <td className="px-5 py-3">
        <div className="flex justify-end gap-1">
          {balance > 0 && (
            <button
              onClick={onRepay}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <HandCoins size={14} /> {t('Receive payment')}
            </button>
          )}
          <button
            onClick={onStatement}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            title={t('Statement')}
            aria-label={t('Statement for {name}', { name: c.name })}
          >
            <FileText size={17} />
          </button>
        </div>
      </td>
    </tr>
  )
}

// ---------------- Statement ----------------

function StatementModal({
  customerId,
  canAdjust,
  onRepay,
  onAdjusted,
  onClose,
}: {
  customerId: number
  canAdjust: boolean
  onRepay: (s: Statement) => void
  onAdjusted: (name: string, balance: number) => void
  onClose: () => void
}) {
  const t = useT()
  const [statement, setStatement] = useState<Statement | null>(null)
  const [error, setError] = useState('')
  const [adjusting, setAdjusting] = useState(false)

  useEffect(() => {
    let active = true
    ledgerService
      .statement(customerId)
      .then((s) => active && setStatement(s))
      .catch((err) => active && setError(apiError(err, translate('Failed to load the statement.'))))
    return () => {
      active = false
    }
  }, [customerId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !adjusting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, adjusting])

  const balance = statement ? Number(statement.balance_usd) : 0

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-4xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{statement?.customer.name ?? 'Statement'}</h2>
            {statement && (
              <p className="mt-0.5 text-sm text-slate-500">
                {statement.customer.phone || t('No phone')} · {t('credit limit {amount}', { amount: formatUsd(statement.customer.credit_limit_usd) })}
              </p>
            )}
          </div>
          <div className="flex items-start gap-3">
            {statement && (
              <div className="text-right">
                <p className="text-xs text-slate-500">{balance < 0 ? 'Shop owes' : 'Owes'}</p>
                <p className={`text-2xl font-bold ${balance > 0 ? 'text-slate-900' : 'text-emerald-600'}`}>
                  {formatUsd(Math.abs(balance))}
                </p>
              </div>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label={t('Close')}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          {!statement ? (
            !error && <p className="py-10 text-center text-sm text-slate-400">{t('Loading…')}</p>
          ) : statement.entries.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">{t('No credit history for this customer.')}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs text-slate-500">
                    <th className="px-4 py-2.5">{t('Date')}</th>
                    <th className="px-4 py-2.5">{t('Details')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Amount')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.entries.map((e) => {
                    const amount = Number(e.amount_usd)
                    return (
                      <tr key={e.id} className="border-t border-slate-50 align-top">
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{formatDate(e.created_at, true)}</td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-800">
                            {t(TYPE_LABEL[e.type])}
                            {e.invoice_no && (
                              <>
                                {' · '}
                                <Link
                                  to={`/sales?q=${encodeURIComponent(e.invoice_no)}`}
                                  className="font-normal text-blue-600 hover:underline"
                                >
                                  {e.invoice_no}
                                </Link>
                              </>
                            )}
                            {e.sale_status && e.sale_status !== 'completed' && (
                              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal capitalize text-slate-600">
                                {t(e.sale_status)}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {e.payment_method && (
                              <>
                                {t(METHODS.find((m) => m.value === e.payment_method)?.label ?? e.payment_method)}
                                {e.payment_currency === 'KHR' && e.payment_amount && ` · ${formatKhr(e.payment_amount)}`}
                                {' · '}
                              </>
                            )}
                            {e.note && !e.note.startsWith('Credit sale:') && <>{e.note} · </>}
                            {e.user_name}
                          </p>
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold ${
                            amount > 0 ? 'text-slate-800' : 'text-emerald-600'
                          }`}
                        >
                          {amount > 0 ? '+' : '−'}
                          {formatUsd(Math.abs(amount))}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-600">
                          {formatUsd(e.balance_usd)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 p-5">
          <div className="flex gap-2">
            {canAdjust && statement && (
              <button
                onClick={() => setAdjusting(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal size={16} /> {t('Adjust balance')}
              </button>
            )}
            {statement && (
              <Link
                to={`/sales?customer=${statement.customer.id}`}
                className="flex items-center rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('All sales')}
              </Link>
            )}
          </div>
          {statement && balance > 0 && (
            <button
              onClick={() => onRepay(statement)}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <HandCoins size={16} /> {t('Receive payment')}
            </button>
          )}
        </div>
      </div>

      {adjusting && statement && (
        <AdjustModal
          name={statement.customer.name}
          customerId={statement.customer.id}
          balance={balance}
          onSaved={(newBalance) => {
            setAdjusting(false)
            onAdjusted(statement.customer.name, newBalance)
          }}
          onClose={() => setAdjusting(false)}
        />
      )}
    </div>
  )
}

// ---------------- Receive payment ----------------

function RepayModal({
  customer,
  onSaved,
  onClose,
}: {
  customer: { id: number; name: string; balance: number }
  onSaved: (amountUsd: number, balanceUsd: number) => void
  onClose: () => void
}) {
  const t = useT()
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<(typeof METHODS)[number]['value']>('cash')
  const [note, setNote] = useState('')
  const [rate, setRate] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    posService
      .getLatestRate()
      .then((r) => setRate(r.usd_buy_rate ? Number(r.usd_buy_rate) : null))
      .catch(() => setRate(null))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const value = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(value) && value > 0
  // Preview only — the server converts with the same latest rate
  const inUsd = !valid ? 0 : currency === 'USD' ? value : rate ? Math.round((value / rate) * 100) / 100 : 0
  const after = Math.round((customer.balance - inUsd) * 100) / 100
  const tooMuch = inUsd > customer.balance + 0.0001

  const payAll = () => {
    if (currency === 'USD') setAmount(customer.balance.toFixed(2))
    // Exact riel (not rounded up to 100៛), so it never comes to more than the debt
    else if (rate) setAmount(String(Math.round(customer.balance * rate)))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!valid) return setError('Enter the amount received.')
    if (currency === 'KHR' && !rate) return setError('No exchange rate is set, so riel can’t be taken.')
    if (tooMuch) return setError(`That is more than ${customer.name} owes (${formatUsd(customer.balance)}).`)
    setSaving(true)
    try {
      const res = await ledgerService.repay({
        customer_id: customer.id,
        currency,
        amount: currency === 'USD' ? Math.round(value * 100) / 100 : Math.round(value),
        method,
        note: note.trim() || null,
      })
      onSaved(Number(res.amount_usd), Number(res.balance_usd))
    } catch (err) {
      setError(apiError(err, translate('Could not save the payment.')))
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <form onSubmit={handleSubmit} className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Receive Payment')}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {customer.name} owes <b className="text-slate-800">{formatUsd(customer.balance)}</b>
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

        <div className="space-y-4 p-5">
          <Segmented
            value={currency}
            onChange={(v) => {
              setCurrency(v)
              setAmount('')
            }}
            options={[
              ['USD', 'US Dollar ($)'],
              ['KHR', 'Riel (៛)'],
            ]}
          />

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700">{t('Amount received')}</label>
              <button type="button" onClick={payAll} className="text-xs font-semibold text-blue-600 hover:underline">
                {t('Pay all')}
              </button>
            </div>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              min={0}
              step={currency === 'USD' ? '0.01' : '100'}
              placeholder={currency === 'USD' ? '0.00' : '0'}
              disabled={saving}
              autoFocus
              className={`${inputClass} text-lg font-semibold`}
            />
            {currency === 'KHR' && (
              <p className="mt-1 text-xs text-slate-500">
                {rate ? t('Rate {rate}៛ = $1', { rate: rate.toLocaleString() }) : t('No exchange rate set')}
                {valid && rate ? ` · ${formatKhr(value)} = ${formatUsd(inUsd)}` : ''}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Method')}</label>
            <div className="grid grid-cols-4 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setMethod(m.value)}
                  className={`rounded-lg border py-2 text-sm font-semibold ${
                    method === m.value
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t(m.label)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t('Note')} <span className="font-normal text-slate-400">{t('(optional)')}</span>
            </label>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} disabled={saving} className={inputClass} />
          </div>

          <div className="grid grid-cols-3 rounded-lg bg-slate-50 p-3 text-center text-sm">
            <div>
              <p className="text-xs text-slate-500">{t('Owes now')}</p>
              <p className="font-bold text-slate-800">{formatUsd(customer.balance)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t('Paying')}</p>
              <p className="font-bold text-emerald-600">−{formatUsd(inUsd)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t('Still owes')}</p>
              <p className={`font-bold ${tooMuch ? 'text-red-600' : 'text-slate-800'}`}>{formatUsd(after)}</p>
            </div>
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
            className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? t('Saving…') : t('Save payment')}
          </button>
        </div>
      </form>
    </div>
  )
}

// ---------------- Adjust balance (admin / manager) ----------------

function AdjustModal({
  name,
  customerId,
  balance,
  onSaved,
  onClose,
}: {
  name: string
  customerId: number
  balance: number
  onSaved: (balance: number) => void
  onClose: () => void
}) {
  const t = useT()
  const [direction, setDirection] = useState<'decrease' | 'increase'>('decrease')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const value = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(value) && value > 0
  const signed = valid ? (direction === 'increase' ? value : -value) : 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!valid) return setError('Enter an amount above 0.')
    if (!note.trim()) return setError('Write the reason — it shows on the statement.')
    setSaving(true)
    try {
      const res = await ledgerService.adjust(customerId, Math.round(signed * 100) / 100, note.trim())
      onSaved(Number(res.balance_usd))
    } catch (err) {
      setError(apiError(err, translate('Could not save the adjustment.')))
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={(e) => e.stopPropagation()}>
      <form onSubmit={handleSubmit} className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Adjust Balance')}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {name} · now {formatUsd(balance)}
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
        <div className="space-y-4 p-5">
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            {t('For corrections only (mistakes, discounts given, debt written off). Money the customer pays goes through “Receive payment”.')}
          </p>
          <Segmented
            value={direction}
            onChange={setDirection}
            options={[
              ['decrease', 'Reduce debt'],
              ['increase', 'Add debt'],
            ]}
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Amount ($)')}</label>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              min={0}
              step="0.01"
              autoFocus
              disabled={saving}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t('Reason')} <span className="text-red-500">*</span>
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder={t('e.g. wrong price charged on INV-…')}
              disabled={saving}
              className={inputClass}
            />
          </div>
          <p className="text-sm text-slate-600">
            {t('New balance:')} <b>{formatUsd(Math.round((balance + signed) * 100) / 100)}</b>
          </p>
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
            {saving ? t('Saving…') : t('Save adjustment')}
          </button>
        </div>
      </form>
    </div>
  )
}

// ---------------- Small pieces ----------------

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: [T, string][]
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`flex-1 rounded-lg py-2 text-sm font-semibold ${
            value === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {translate(label)}
        </button>
      ))}
    </div>
  )
}

function Stat({
  label,
  value,
  valueClass = 'text-slate-900',
  hint,
  active = false,
  onClick,
}: {
  label: string
  value: string | undefined
  valueClass?: string
  hint?: string
  active?: boolean
  onClick?: () => void
}) {
  const body: ReactNode = (
    <>
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
      {hint && <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">{hint}</p>}
    </>
  )
  if (!onClick) return <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">{body}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 hover:shadow-sm sm:p-5 ${
        active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
      }`}
    >
      {body}
    </button>
  )
}
