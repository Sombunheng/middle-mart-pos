import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'

import type {
  Currency,
  Customer,
  PaymentMethod,
  SalePaymentInput,
  SaleType,
} from '../../types/pos'
import { useShop } from '../../stores/shopSettings'
import { formatKhr, formatUsd, khrTotal, round2 } from '../../utils/money'
import { useT } from '../../i18n'

interface PaymentModalProps {
  totalUsd: number
  buyRate: number // riel per $1 when the customer pays in riel
  sellRate: number // riel per $1 when we give change in riel
  customers: Customer[]
  customerId: number | null
  onCustomerChange: (id: number | null) => void
  submitting: boolean
  error: string
  onConfirm: (
    payments: SalePaymentInput[],
    changeCurrency: Currency,
    saleType: SaleType
  ) => void
  onClose: () => void
  // Editing an invoice: money already paid on the old invoice counts here
  alreadyPaidUsd?: number
  editingInvoice?: string
}

const DIGITAL_METHODS: { value: Exclude<PaymentMethod, 'cash'>; label: string }[] = [
  { value: 'aba', label: 'ABA' },
  { value: 'wing', label: 'Wing' },
  { value: 'card', label: 'Card' },
]

const USD_NOTES = [1, 5, 10, 20, 50, 100]
const KHR_NOTES = [1000, 5000, 10000, 20000, 50000, 100000]

export default function PaymentModal({
  totalUsd,
  buyRate,
  sellRate,
  customers,
  customerId,
  onCustomerChange,
  submitting,
  error,
  onConfirm,
  onClose,
  alreadyPaidUsd = 0,
  editingInvoice,
}: PaymentModalProps) {
  const t = useT()
  const [cashUsd, setCashUsd] = useState('')
  const [cashKhr, setCashKhr] = useState('')
  const [digitalMethod, setDigitalMethod] = useState<Exclude<PaymentMethod, 'cash'>>('aba')
  const [digitalCurrency, setDigitalCurrency] = useState<Currency>('USD')
  const [digitalAmount, setDigitalAmount] = useState('')
  const [changeCurrency, setChangeCurrency] = useState<Currency>('KHR')
  // null = follow the automatic rule; set once the cashier picks a type
  const [chosenSaleType, setChosenSaleType] = useState<SaleType | null>(null)
  const bigInvoiceMin = Number(useShop().big_invoice_min_usd)
  const usdInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    usdInput.current?.focus()
  }, [])

  // Still to pay after what was paid earlier on an edited invoice
  const dueUsd = round2(Math.max(totalUsd - alreadyPaidUsd, 0))
  // Riel total, rounded up to the nearest 100 riel
  const totalKhr = khrTotal(dueUsd, buyRate)

  const toUsd = (amount: number, currency: Currency) =>
    currency === 'USD' ? round2(amount) : round2(amount / buyRate)

  // Same calculation the backend does, so the cashier sees the result first
  const calc = useMemo(() => {
    const usd = Number(cashUsd) || 0
    const khr = Number(cashKhr) || 0
    const digital = Number(digitalAmount) || 0

    const cashTotal = round2(toUsd(usd, 'USD') + toUsd(khr, 'KHR'))
    const digitalTotal = toUsd(digital, digitalCurrency)
    const received = round2(cashTotal + digitalTotal + alreadyPaidUsd)
    const paid = Math.min(received, totalUsd)
    const debt = round2(totalUsd - paid)
    const changeUsd = round2(Math.max(received - totalUsd, 0))
    const changeKhr = Math.round(changeUsd * sellRate)

    let problem = ''
    if (digitalTotal > dueUsd) problem = t('Digital payment cannot be more than the total.')
    else if (changeUsd > round2(cashTotal + alreadyPaidUsd)) problem = t('Not enough cash to give change.')
    else if (debt > 0 && customerId == null)
      problem = t('Select a customer to sell the unpaid amount on credit.')

    return { received, debt, changeUsd, changeKhr, problem }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cashUsd, cashKhr, digitalAmount, digitalCurrency, totalUsd, buyRate, sellRate, customerId, alreadyPaidUsd])

  // Big sales and credit sales get the A5 invoice unless the cashier changes it
  const autoSaleType: SaleType =
    totalUsd >= bigInvoiceMin || calc.debt > 0 ? 'big' : 'small'
  const saleType = chosenSaleType ?? autoSaleType

  const handleConfirm = () => {
    if (calc.problem || submitting) return
    const payments: SalePaymentInput[] = []
    if (Number(cashUsd) > 0)
      payments.push({ currency: 'USD', amount: Number(cashUsd), method: 'cash' })
    if (Number(cashKhr) > 0)
      payments.push({ currency: 'KHR', amount: Number(cashKhr), method: 'cash' })
    if (Number(digitalAmount) > 0)
      payments.push({
        currency: digitalCurrency,
        amount: Number(digitalAmount),
        method: digitalMethod,
      })
    onConfirm(payments, changeCurrency, saleType)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const addNote = (setter: (v: string) => void, current: string, note: number) =>
    setter(String((Number(current) || 0) + note))

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-lg font-semibold outline-none focus:border-blue-500'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[95vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
        {/* Header with totals */}
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            {alreadyPaidUsd > 0 && (
              <p className="mb-1 text-xs text-amber-700">
                {t('Editing {invoice}: new total {total} − already paid {paid}', {
                  total: formatUsd(totalUsd),
                  invoice: editingInvoice ?? '',
                  paid: formatUsd(alreadyPaidUsd),
                })}
              </p>
            )}
            <p className="text-sm text-slate-500">{t('Total to pay')}</p>
            <p className="text-3xl font-bold text-slate-900">{formatUsd(dueUsd)}</p>
            <p className="text-lg font-semibold text-slate-500">{formatKhr(totalKhr)}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-2">
          {/* Cash USD */}
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">{t('Cash USD ($)')}</label>
            <input
              ref={usdInput}
              type="number"
              min={0}
              step="0.01"
              value={cashUsd}
              onChange={(e) => setCashUsd(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
              className={inputClass}
            />
            <div className="mt-2 flex flex-wrap gap-1">
              <button
                onClick={() => setCashUsd(String(dueUsd))}
                className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700"
              >
                {t('Exact')}
              </button>
              {USD_NOTES.map((n) => (
                <button
                  key={n}
                  onClick={() => addNote(setCashUsd, cashUsd, n)}
                  className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  +${n}
                </button>
              ))}
            </div>
          </div>

          {/* Cash KHR */}
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">{t('Cash Riel (៛)')}</label>
            <input
              type="number"
              min={0}
              step="100"
              value={cashKhr}
              onChange={(e) => setCashKhr(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
              className={inputClass}
            />
            <div className="mt-2 flex flex-wrap gap-1">
              <button
                onClick={() => setCashKhr(String(totalKhr))}
                className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700"
              >
                {t('Exact')}
              </button>
              {KHR_NOTES.map((n) => (
                <button
                  key={n}
                  onClick={() => addNote(setCashKhr, cashKhr, n)}
                  className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  +{n.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Digital payment */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              {t('Bank / card payment')}
            </label>
            <div className="flex gap-2">
              <div className="flex rounded-lg border border-slate-200 p-1">
                {DIGITAL_METHODS.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setDigitalMethod(m.value)}
                    className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                      digitalMethod === m.value ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {t(m.label)}
                  </button>
                ))}
              </div>
              <select
                value={digitalCurrency}
                onChange={(e) => setDigitalCurrency(e.target.value as Currency)}
                className="rounded-lg border border-slate-200 bg-white px-2 text-sm"
              >
                <option value="USD">USD</option>
                <option value="KHR">KHR</option>
              </select>
              <input
                type="number"
                min={0}
                value={digitalAmount}
                onChange={(e) => setDigitalAmount(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
                placeholder="0"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 font-semibold outline-none focus:border-blue-500"
              />
              <button
                onClick={() =>
                  setDigitalAmount(String(digitalCurrency === 'USD' ? dueUsd : totalKhr))
                }
                className="rounded-lg bg-blue-50 px-3 text-xs font-semibold text-blue-700"
              >
                {t('Full')}
              </button>
            </div>
          </div>

          {/* Invoice type */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-slate-700">{t('Invoice type')}</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['small', 'Small receipt', '80mm receipt printer'],
                  ['big', 'Big invoice', 'A5 paper'],
                ] as [SaleType, string, string][]
              ).map(([value, label, hint]) => (
                <button
                  key={value}
                  onClick={() => setChosenSaleType(value)}
                  className={`rounded-lg border px-3 py-2 text-left ${
                    saleType === value
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-sm font-semibold">{t(label)}</span>
                  <span className="block text-xs opacity-75">{t(hint)}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Customer (needed for credit) */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              {t('Customer')} {calc.debt > 0 && <span className="text-red-600">{t('(required for credit)')}</span>}
            </label>
            <select
              value={customerId ?? ''}
              onChange={(e) => onCustomerChange(e.target.value ? Number(e.target.value) : null)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">{t('Walk-in customer')}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.phone ? ` · ${c.phone}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Result */}
        <div className="space-y-3 border-t border-slate-100 bg-slate-50 p-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-white p-3">
              <p className="text-xs text-slate-500">{t('Received')}</p>
              <p className="text-lg font-bold text-slate-900">{formatUsd(calc.received)}</p>
            </div>
            <div className="rounded-xl bg-white p-3">
              <p className="text-xs text-slate-500">{t('Change')}</p>
              <p className="text-lg font-bold text-emerald-600">
                {changeCurrency === 'USD' ? formatUsd(calc.changeUsd) : formatKhr(calc.changeKhr)}
              </p>
              <div className="mt-1 flex justify-center gap-1">
                {(['KHR', 'USD'] as Currency[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setChangeCurrency(c)}
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${
                      changeCurrency === c ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3">
              <p className="text-xs text-slate-500">{t('Debt')}</p>
              <p className={`text-lg font-bold ${calc.debt > 0 ? 'text-red-600' : 'text-slate-900'}`}>
                {formatUsd(calc.debt)}
              </p>
            </div>
          </div>

          {(calc.problem || error) && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              {error || calc.problem}
            </div>
          )}

          <button
            onClick={handleConfirm}
            disabled={!!calc.problem || submitting}
            className="w-full rounded-xl bg-emerald-600 py-3.5 text-lg font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? t('Saving…') : calc.debt > 0 ? t('Complete sale on credit') : t('Complete sale')}
          </button>
        </div>
      </div>
    </div>
  )
}
