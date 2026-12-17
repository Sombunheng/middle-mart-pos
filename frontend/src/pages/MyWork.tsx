import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, CalendarDays, CheckCircle2, HandCoins, MessageSquareWarning, Send, Wallet } from 'lucide-react'

import ConfirmDialog from '../components/ConfirmDialog'
import { apiError } from '../services/customerService'
import {
  REQUEST_LABELS,
  STATUS_STYLES,
  formatDate,
  formatMonth,
  staffService,
  today,
} from '../services/staffService'
import type { MyWork as MyWorkData, Payslip, RequestType, StaffRequest } from '../types/staff'
import { formatUsd } from '../utils/money'
import { translate, useT } from '../i18n'

const INPUT =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50'

// Page every staff member can open: ask for a day off, borrow money or report
// a problem, and see their own salary, payslips and loans.
export default function MyWork() {
  const t = useT()
  const [data, setData] = useState<MyWorkData | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setData(await staffService.me())
      setError('')
    } catch (err) {
      setError(apiError(err, translate('Could not load your information.')))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('My Work')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('Ask for a day off, borrow money or tell the admin about a problem. See your salary and payslips.')}
        </p>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Stat icon={<Wallet size={20} />} label={t('Monthly salary')} value={data ? formatUsd(data.monthly_salary_usd) : '…'} />
        <Stat
          icon={<HandCoins size={20} />}
          label={t('Money you still owe')}
          value={data ? formatUsd(data.owed_usd) : '…'}
          warn={!!data && Number(data.owed_usd) > 0}
        />
      </div>

      <NewRequestForm onSent={load} />

      <MyRequests requests={data?.requests ?? []} onChange={load} />

      <MyPayslips payslips={data?.payslips ?? []} />

      {data && data.loans.length > 0 && (
        <Card title={t('Money borrowed')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t('Date')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Amount')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Cut each month')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Paid back')}</th>
                  <th className="py-2 font-medium">{t('Still owe')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.loans.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3">{formatDate(l.loan_date)}</td>
                    <td className="py-2 pr-3">{formatUsd(l.amount_usd)}</td>
                    <td className="py-2 pr-3">{formatUsd(l.installment_usd)}</td>
                    <td className="py-2 pr-3">{formatUsd(l.paid_usd)}</td>
                    <td className={`py-2 font-semibold ${Number(l.remaining_usd) > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                      {Number(l.remaining_usd) > 0 ? formatUsd(l.remaining_usd) : translate('Paid off')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

// ---------------- New request ----------------

const TYPES: { type: RequestType; icon: ReactNode; hint: string }[] = [
  { type: 'leave', icon: <CalendarDays size={20} />, hint: 'Ask for one or more days off' },
  { type: 'advance', icon: <HandCoins size={20} />, hint: 'Borrow money, paid back from salary' },
  { type: 'problem', icon: <MessageSquareWarning size={20} />, hint: 'Report a problem or ask something' },
]

function NewRequestForm({ onSent }: { onSent: () => void }) {
  const t = useT()
  const [type, setType] = useState<RequestType>('leave')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [start, setStart] = useState(today())
  const [end, setEnd] = useState(today())
  const [amount, setAmount] = useState('')
  const [installment, setInstallment] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSent(false)
    try {
      await staffService.sendRequest({
        type,
        title,
        message: message || undefined,
        ...(type === 'leave' ? { start_date: start, end_date: end } : {}),
        ...(type === 'advance' ? { amount_usd: amount, installment_usd: installment || undefined } : {}),
      })
      setTitle('')
      setMessage('')
      setAmount('')
      setInstallment('')
      setSent(true)
      onSent()
    } catch (err) {
      setError(apiError(err, translate('Could not send your request.')))
    } finally {
      setSaving(false)
    }
  }

  const placeholder =
    type === 'leave' ? translate('e.g. Sick, family event') : type === 'advance' ? translate('e.g. Pay rent') : translate('e.g. Scanner at till 2 is broken')

  return (
    <Card title={t('Send a request to the admin')}>
      <div className="grid gap-2 sm:grid-cols-3">
        {TYPES.map((rt) => (
          <button
            key={rt.type}
            type="button"
            onClick={() => {
              setType(rt.type)
              setSent(false)
              setError('')
            }}
            className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
              type === rt.type ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="mt-0.5">{rt.icon}</span>
            <span>
              <span className="block text-sm font-semibold">{t(REQUEST_LABELS[rt.type])}</span>
              <span className="block text-xs text-slate-500">{t(rt.hint)}</span>
            </span>
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3">
        {type === 'leave' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('First day off')}>
              <input type="date" required value={start} onChange={(e) => {
                setStart(e.target.value)
                if (end < e.target.value) setEnd(e.target.value)
              }} className={INPUT} />
            </Field>
            <Field label={t('Last day off')}>
              <input type="date" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} className={INPUT} />
            </Field>
          </div>
        )}
        {type === 'advance' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('How much (USD)')}>
              <input type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} placeholder="100" />
            </Field>
            <Field label={t('Cut from salary each month (optional)')}>
              <input type="number" min="0.01" step="0.01" value={installment} onChange={(e) => setInstallment(e.target.value)} className={INPUT} placeholder="25" />
            </Field>
          </div>
        )}
        <Field label={t('Subject')}>
          <input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT} placeholder={placeholder} />
        </Field>
        <Field label={t('More details (optional)')}>
          <textarea rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className={INPUT} />
        </Field>

        {error && (
          <p className="flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={16} /> {error}
          </p>
        )}
        {sent && (
          <p className="flex items-center gap-2 text-sm text-emerald-600">
            <CheckCircle2 size={16} /> {t('Sent. The admin has been told and will answer soon.')}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          <Send size={16} /> {saving ? t('Sending…') : t('Send request')}
        </button>
      </form>
    </Card>
  )
}

// ---------------- My requests ----------------

export function RequestDetails({ r }: { r: StaffRequest }) {
  return (
    <>
      {r.type === 'leave' && (
        <p className="text-sm text-slate-600">
          {formatDate(r.start_date)}
          {r.end_date !== r.start_date && <> → {formatDate(r.end_date)}</>} · {r.days === 1 ? translate('1 day') : translate('{n} days', { n: r.days ?? 0 })}
          {r.status === 'approved' && r.leave_paid != null && (
            <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${r.leave_paid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {r.leave_paid ? translate('Paid') : translate('Unpaid (cut from salary)')}
            </span>
          )}
        </p>
      )}
      {r.type === 'advance' && r.amount_usd && (
        <p className="text-sm text-slate-600">
          {formatUsd(r.amount_usd)}
          {r.installment_usd && <> · {translate('cut {amount} / month', { amount: formatUsd(r.installment_usd) })}</>}
        </p>
      )}
      {r.message && <p className="mt-1 whitespace-pre-line text-sm text-slate-500">{r.message}</p>}
    </>
  )
}

function MyRequests({ requests, onChange }: { requests: StaffRequest[]; onChange: () => void }) {
  const t = useT()
  const [cancelling, setCancelling] = useState<StaffRequest | null>(null)
  const [error, setError] = useState('')

  const cancel = async () => {
    if (!cancelling) return
    try {
      await staffService.cancelRequest(cancelling.id)
      onChange()
    } catch (err) {
      setError(apiError(err, translate('Could not cancel the request.')))
    } finally {
      setCancelling(null)
    }
  }

  return (
    <Card title={t('My requests')}>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {requests.length === 0 ? (
        <p className="text-sm text-slate-400">{t('You haven’t sent any requests yet.')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {requests.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t(REQUEST_LABELS[r.type])}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[r.status].className}`}>
                  {t(STATUS_STYLES[r.status].label)}
                </span>
                <span className="ml-auto text-xs text-slate-400">{formatDate(r.created_at)}</span>
              </div>
              <p className="mt-1 font-medium text-slate-800">{r.title}</p>
              <RequestDetails r={r} />
              {r.admin_note && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  <span className="font-semibold">{r.reviewed_by_name ?? t('Admin')}:</span> {r.admin_note}
                </p>
              )}
              {r.status === 'pending' && (
                <button onClick={() => setCancelling(r)} className="mt-2 text-xs font-semibold text-red-600 hover:underline">
                  {t('Cancel request')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <ConfirmDialog
          title={t('Cancel this request?')}
          message={`“${cancelling.title}” will be cancelled.`}
          confirmLabel={t('Cancel request')}
          cancelLabel={t('Keep it')}
          danger
          onConfirm={cancel}
          onCancel={() => setCancelling(null)}
        />
      )}
    </Card>
  )
}

// ---------------- Payslips ----------------

type PayslipSummary = Pick<
  Payslip,
  'base_salary_usd' | 'work_days' | 'absent_days' | 'absence_cut_usd' | 'loan_cut_usd' | 'other_cut_usd' | 'bonus_usd' | 'net_usd' | 'note'
>

export function PayslipLines({ p }: { p: PayslipSummary }) {
  const line = (label: string, value: string, sign: '' | '-' | '+' = '') =>
    Number(value) === 0 && sign ? null : (
      <div className="flex justify-between py-1">
        <span className="text-slate-500">{translate(label)}</span>
        <span className={sign === '-' ? 'text-red-600' : sign === '+' ? 'text-emerald-600' : ''}>
          {sign}
          {formatUsd(value)}
        </span>
      </div>
    )
  return (
    <div className="text-sm">
      {line('Salary', p.base_salary_usd)}
      {line(translate('Absent {n} day(s) of {total}', { n: p.absent_days, total: p.work_days }), p.absence_cut_usd, '-')}
      {line('Loan paid back', p.loan_cut_usd, '-')}
      {line('Other cut', p.other_cut_usd, '-')}
      {line('Bonus', p.bonus_usd, '+')}
      <div className="mt-1 flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
        <span>{translate('Take home')}</span>
        <span>{formatUsd(p.net_usd)}</span>
      </div>
      {p.note && <p className="mt-2 text-xs text-slate-500">{p.note}</p>}
    </div>
  )
}

function MyPayslips({ payslips }: { payslips: Payslip[] }) {
  const t = useT()
  const [open, setOpen] = useState<number | null>(null)
  return (
    <Card title={t('My payslips')}>
      {payslips.length === 0 ? (
        <p className="text-sm text-slate-400">{t('No payslips yet. They appear here after the admin pays your salary.')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {payslips.map((p) => (
            <li key={p.id}>
              <button onClick={() => setOpen(open === p.id ? null : p.id)} className="flex w-full items-center justify-between py-3 text-left">
                <span className="font-medium text-slate-800">{formatMonth(p.month)}</span>
                <span className="font-semibold text-slate-900">{formatUsd(p.net_usd)}</span>
              </button>
              {open === p.id && (
                <div className="mb-3 rounded-lg bg-slate-50 p-3">
                  <PayslipLines p={p} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------------- Small pieces ----------------

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-bold text-slate-800">{translate(title)}</h2>
        {action}
      </div>
      {children}
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">{translate(label)}</span>
      {children}
    </label>
  )
}

function Stat({ icon, label, value, warn }: { icon: ReactNode; label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className={`rounded-xl p-3 ${warn ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'}`}>{icon}</div>
      <div>
        <p className="text-xs text-slate-500">{translate(label)}</p>
        <p className="text-xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  )
}
