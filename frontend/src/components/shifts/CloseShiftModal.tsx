import { useEffect, useState, type FormEvent } from 'react'
import { Lock, X } from 'lucide-react'

import { shiftService } from '../../services/shiftService'
import { apiError } from '../../services/customerService'
import type { ShiftSummary } from '../../types/shift'
import { formatKhr, formatUsd } from '../../utils/money'
import { dateLocale, translate, useT } from '../../i18n'

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', aba: 'ABA', wing: 'Wing', card: 'Card' }

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(dateLocale(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Count the drawer, compare with what the system expects, and close the shift.
export default function CloseShiftModal({
  shiftId,
  warning,
  onClosed,
  onClose,
}: {
  shiftId: number
  warning?: string // e.g. "There are items in the cart"
  onClosed: (summary: ShiftSummary) => void
  onClose: () => void
}) {
  const t = useT()
  const [summary, setSummary] = useState<ShiftSummary | null>(null)
  const [usd, setUsd] = useState('')
  const [khr, setKhr] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    shiftService
      .summary(shiftId)
      .then((s) => active && setSummary(s))
      .catch((err) => active && setError(apiError(err, translate('Could not load the shift.'))))
    return () => {
      active = false
    }
  }, [shiftId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const countedUsd = Number(usd)
  const countedKhr = Number(khr)
  const usdOk = usd.trim() !== '' && Number.isFinite(countedUsd) && countedUsd >= 0
  const khrOk = khr.trim() !== '' && Number.isFinite(countedKhr) && countedKhr >= 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!usdOk || !khrOk) return setError(t('Count both currencies (enter 0 if there is none).'))
    setSaving(true)
    try {
      await shiftService.close(shiftId, Math.round(countedUsd * 100) / 100, Math.round(countedKhr))
      onClosed(await shiftService.summary(shiftId))
    } catch (err) {
      setError(apiError(err, t('Could not close the shift.')))
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-800">{t('Close Shift')}</h2>
            {summary && (
              <p className="mt-0.5 text-sm text-slate-500">
                {summary.cashier_name} · {t('opened {time}', { time: formatDateTime(summary.opened_at) })}
              </p>
            )}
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

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {warning && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{warning}</p>}

          {!summary ? (
            !error && <p className="py-8 text-center text-sm text-slate-400">{t('Loading…')}</p>
          ) : (
            <>
              {/* What happened in the shift */}
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <Mini label={t('Sales')} value={String(summary.sales_count)} />
                <Mini label={t('Sales total')} value={formatUsd(summary.sales_total_usd)} />
                <Mini label={t('On credit')} value={formatUsd(summary.credit_usd)} />
              </div>
              {Object.keys(summary.by_method_usd).length > 0 && (
                <p className="text-xs text-slate-500">
                  {t('Money taken:')}{' '}
                  {Object.entries(summary.by_method_usd)
                    .map(([m, v]) => `${t(METHOD_LABEL[m] ?? m)} ${formatUsd(v)}`)
                    .join(' · ')}
                  {Number(summary.repayments_usd) > 0 && ' ' + t('(incl. {amount} debt repaid)', { amount: formatUsd(summary.repayments_usd) })}
                </p>
              )}

              {/* Count the drawer */}
              <CountBlock
                label={t('US Dollars in the drawer')}
                cash={summary.cash.USD}
                format={formatUsd}
                value={usd}
                onChange={setUsd}
                step="0.01"
                disabled={saving}
                autoFocus
              />
              <CountBlock
                label={t('Riel in the drawer')}
                cash={summary.cash.KHR}
                format={formatKhr}
                value={khr}
                onChange={setKhr}
                step="100"
                disabled={saving}
              />
              <p className="text-xs text-slate-400">
                {t("ABA / Wing / card money isn't in the drawer, so it isn't counted here.")}
              </p>
            </>
          )}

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
            disabled={saving || !summary}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Lock size={16} /> {saving ? t('Closing…') : t('Close shift')}
          </button>
        </div>
      </form>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-bold text-slate-800">{value}</p>
    </div>
  )
}

function CountBlock({
  label,
  cash,
  format,
  value,
  onChange,
  step,
  disabled,
  autoFocus = false,
}: {
  label: string
  cash: ShiftSummary['cash']['USD']
  format: (v: number | string) => string
  value: string
  onChange: (v: string) => void
  step: string
  disabled: boolean
  autoFocus?: boolean
}) {
  const t = useT()
  const expected = Number(cash.expected)
  const counted = Number(value)
  const has = value.trim() !== '' && Number.isFinite(counted)
  const diff = has ? Math.round((counted - expected) * 100) / 100 : null

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-sm font-medium text-slate-700">{label}</label>
        <span className="text-xs text-slate-500">
          {t('Expected')} <b className="text-slate-800">{format(expected)}</b>
        </span>
      </div>
      <p className="mb-2 text-[11px] text-slate-400">
        {t('opening {a} + cash taken {b} − change {c}', { a: format(cash.opening), b: format(cash.cash_in), c: format(cash.change_out) })}
      </p>
      <div className="flex items-center gap-3">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          type="number"
          min={0}
          step={step}
          placeholder={t('Counted')}
          disabled={disabled}
          autoFocus={autoFocus}
          className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-lg font-semibold outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
        />
        <button
          type="button"
          onClick={() => onChange(String(expected))}
          disabled={disabled}
          className="shrink-0 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          title={t('Fill in the expected amount')}
        >
          = {t('Expected')}
        </button>
      </div>
      {diff != null && (
        <p
          className={`mt-1.5 text-sm font-semibold ${
            diff === 0 ? 'text-emerald-600' : diff > 0 ? 'text-blue-600' : 'text-red-600'
          }`}
        >
          {diff === 0 ? t('✓ Matches') : diff > 0 ? t('Over by {amount}', { amount: format(diff) }) : t('Short by {amount}', { amount: format(-diff) })}
        </p>
      )}
    </div>
  )
}
