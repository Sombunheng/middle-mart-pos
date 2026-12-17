import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Info, Plus, Trash2, X } from 'lucide-react'

import ConfirmDialog from '../components/ConfirmDialog'
import { apiError } from '../services/customerService'
import {
  REQUEST_LABELS,
  STATUS_STYLES,
  formatDate,
  formatMonth,
  staffService,
  thisMonth,
  today,
} from '../services/staffService'
import type {
  Employee,
  LoanCut,
  Payroll,
  PayrollRow,
  RequestStatus,
  StaffLoan,
  StaffRequest,
} from '../types/staff'
import { formatUsd, round2 } from '../utils/money'
import { Card, Field, PayslipLines, RequestDetails } from './MyWork'
import { translate, useT } from '../i18n'

const INPUT =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50'
const BTN = 'rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60'
const PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700`
const SECONDARY = `${BTN} border border-slate-200 text-slate-700 hover:bg-slate-50`

type Tab = 'requests' | 'employees' | 'payroll'

// Admin page (permission "staff.manage"): answer staff requests, set salaries
// and loans, and make monthly payslips.
export default function StaffPayroll() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('requests')
  const [pending, setPending] = useState(0)

  const refreshCount = useCallback(() => {
    staffService.counts().then((c) => setPending(c.pending)).catch(() => undefined)
  }, [])
  useEffect(refreshCount, [refreshCount])

  const tabs: { id: Tab; label: ReactNode }[] = [
    {
      id: 'requests',
      label: (
        <>
          {t('Requests')}
          {pending > 0 && <span className="ml-2 rounded-full bg-red-500 px-2 text-xs font-bold text-white">{pending}</span>}
        </>
      ),
    },
    { id: 'employees', label: 'Salaries & loans' },
    { id: 'payroll', label: 'Payroll' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Staff & Payroll')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('Answer staff requests, set salaries and loans, and pay salaries each month.')}</p>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            onClick={() => setTab(tb.id)}
            className={`-mb-px flex items-center border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === tb.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {typeof tb.label === 'string' ? t(tb.label) : tb.label}
          </button>
        ))}
      </div>

      {tab === 'requests' && <Requests onChange={refreshCount} />}
      {tab === 'employees' && <Employees />}
      {tab === 'payroll' && <PayrollTab />}
    </div>
  )
}

// ---------------- Requests ----------------

const FILTERS: (RequestStatus | 'all')[] = ['pending', 'approved', 'rejected', 'cancelled', 'all']

function Requests({ onChange }: { onChange: () => void }) {
  const t = useT()
  const [status, setStatus] = useState<RequestStatus | 'all'>('pending')
  const [list, setList] = useState<StaffRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [answering, setAnswering] = useState<{ req: StaffRequest; approve: boolean } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await staffService.requests(status))
      setError('')
    } catch (err) {
      setError(apiError(err, translate('Could not load requests.')))
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setStatus(f)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              status === f ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {f === 'all' ? t('All') : t(STATUS_STYLES[f].label)}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="text-sm text-slate-400">{t('Loading…')}</p>
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
          {status === 'pending' ? translate('No requests waiting. 🎉') : translate('Nothing here.')}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">{r.full_name}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">{t(REQUEST_LABELS[r.type])}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[r.status].className}`}>
                  {t(STATUS_STYLES[r.status].label)}
                </span>
                <span className="ml-auto text-xs text-slate-400">{formatDate(r.created_at)}</span>
              </div>
              <p className="mt-2 font-medium text-slate-800">{r.title}</p>
              <RequestDetails r={r} />
              {r.admin_note && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  <span className="font-semibold">{r.reviewed_by_name ?? t('Admin')}:</span> {r.admin_note}
                </p>
              )}
              {r.status === 'pending' && (
                <div className="mt-3 flex gap-2">
                  <button onClick={() => setAnswering({ req: r, approve: true })} className={`${PRIMARY} flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700`}>
                    <Check size={16} /> {t('Approve')}
                  </button>
                  <button onClick={() => setAnswering({ req: r, approve: false })} className={`${SECONDARY} flex items-center gap-1.5 text-red-600`}>
                    <X size={16} /> {t('Reject')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {answering && (
        <AnswerDialog
          req={answering.req}
          approve={answering.approve}
          onClose={() => setAnswering(null)}
          onDone={() => {
            setAnswering(null)
            load()
            onChange()
          }}
        />
      )}
    </div>
  )
}

function AnswerDialog({
  req,
  approve,
  onClose,
  onDone,
}: {
  req: StaffRequest
  approve: boolean
  onClose: () => void
  onDone: () => void
}) {
  const t = useT()
  const [note, setNote] = useState('')
  const [paid, setPaid] = useState<boolean | null>(null)
  const [amount, setAmount] = useState(req.amount_usd ?? '')
  const [installment, setInstallment] = useState(req.installment_usd ?? req.amount_usd ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (approve) {
        await staffService.approve(req.id, {
          admin_note: note || undefined,
          ...(req.type === 'leave' ? { leave_paid: paid ?? undefined } : {}),
          ...(req.type === 'advance' ? { amount_usd: amount, installment_usd: installment } : {}),
        })
      } else {
        await staffService.reject(req.id, note || undefined)
      }
      onDone()
    } catch (err) {
      setError(apiError(err, translate('Could not save the answer.')))
      setSaving(false)
    }
  }

  return (
    <Modal title={`${approve ? t('Approve') : t('Reject')}: ${req.title}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-sm font-semibold text-slate-700">
            {req.full_name} · {t(REQUEST_LABELS[req.type])}
          </p>
          <RequestDetails r={req} />
        </div>

        {approve && req.type === 'leave' && (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600">{t('Is this day off paid?')}</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { v: true, label: 'Paid', hint: 'No salary cut' },
                { v: false, label: 'Unpaid', hint: 'Cut from salary' },
              ].map((o) => (
                <button
                  type="button"
                  key={o.label}
                  onClick={() => setPaid(o.v)}
                  className={`rounded-lg border p-3 text-left ${paid === o.v ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}
                >
                  <span className="block text-sm font-semibold text-slate-800">{t(o.label)}</span>
                  <span className="block text-xs text-slate-500">{t(o.hint)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {approve && req.type === 'advance' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Amount to give (USD)')}>
              <input type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} />
            </Field>
            <Field label={t('Cut each payday (USD)')}>
              <input type="number" required min="0.01" step="0.01" value={installment} onChange={(e) => setInstallment(e.target.value)} className={INPUT} />
            </Field>
            {Number(amount) > 0 && Number(installment) > 0 && (
              <p className="col-span-2 text-xs text-slate-500">
                Paid back in about {Math.ceil(Number(amount) / Number(installment))} month(s). Give the employee the money now.
              </p>
            )}
          </div>
        )}

        <Field label={approve ? translate('Message to the employee (optional)') : translate('Reason (optional, the employee sees it)')}>
          <textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} />
        </Field>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY}>{t('Cancel')}</button>
          <button
            type="submit"
            disabled={saving || (approve && req.type === 'leave' && paid === null)}
            className={approve ? `${PRIMARY} bg-emerald-600 hover:bg-emerald-700` : `${PRIMARY} bg-red-600 hover:bg-red-700`}
          >
            {saving ? t('Saving…') : approve ? t('Approve') : t('Reject')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------- Salaries & loans ----------------

function Employees() {
  const t = useT()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loans, setLoans] = useState<StaffLoan[]>([])
  const [salaries, setSalaries] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<number | null>(null)
  const [addingLoan, setAddingLoan] = useState<Employee | null>(null)
  const [deleting, setDeleting] = useState<StaffLoan | null>(null)

  const load = useCallback(async () => {
    try {
      const [e, l] = await Promise.all([staffService.employees(), staffService.loans()])
      setEmployees(e)
      setLoans(l)
      setSalaries(Object.fromEntries(e.map((x) => [x.user_id, x.monthly_salary_usd])))
      setError('')
    } catch (err) {
      setError(apiError(err, translate('Could not load employees.')))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const saveSalary = async (emp: Employee) => {
    try {
      await staffService.setSalary(emp.user_id, salaries[emp.user_id] || '0')
      setSaved(emp.user_id)
      window.setTimeout(() => setSaved(null), 2000)
      load()
    } catch (err) {
      setError(apiError(err, translate('Could not save the salary.')))
    }
  }

  const deleteLoan = async () => {
    if (!deleting) return
    try {
      await staffService.deleteLoan(deleting.id)
      load()
    } catch (err) {
      setError(apiError(err, translate('Could not delete the loan.')))
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <Card title={t('Monthly salaries')}>
        <p className="-mt-2 mb-4 text-xs text-slate-500">{t('Only employees with a salary appear in Payroll. Staff accounts are added in Users & Roles.')}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr>
                <th className="py-2 pr-3 font-medium">{t('Employee')}</th>
                <th className="py-2 pr-3 font-medium">{t('Monthly salary (USD)')}</th>
                <th className="py-2 pr-3 font-medium">{t('Still owes')}</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => {
                const changed = Number(salaries[e.user_id] || 0) !== Number(e.monthly_salary_usd)
                return (
                  <tr key={e.user_id}>
                    <td className="py-2 pr-3">
                      <p className="font-medium text-slate-800">{e.full_name}</p>
                      <p className="text-xs text-slate-400">{e.role_name}</p>
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={salaries[e.user_id] ?? ''}
                          onChange={(ev) => setSalaries((s) => ({ ...s, [e.user_id]: ev.target.value }))}
                          className={`${INPUT} w-32`}
                        />
                        {changed && (
                          <button onClick={() => saveSalary(e)} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                            {t('Save')}
                          </button>
                        )}
                        {saved === e.user_id && <Check size={16} className="text-emerald-600" />}
                      </div>
                    </td>
                    <td className={`py-2 pr-3 ${Number(e.owed_usd) > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}`}>
                      {formatUsd(e.owed_usd)}
                    </td>
                    <td className="py-2 text-right">
                      <button onClick={() => setAddingLoan(e)} className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
                        <Plus size={14} /> {t('Lend money')}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t('Loans')}>
        {loans.length === 0 ? (
          <p className="text-sm text-slate-400">{t('No loans yet.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t('Date')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Employee')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Note')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Amount')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Cut / month')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Still owed')}</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3">{formatDate(l.loan_date)}</td>
                    <td className="py-2 pr-3 font-medium">{l.full_name}</td>
                    <td className="py-2 pr-3 text-slate-500">{l.note}</td>
                    <td className="py-2 pr-3">{formatUsd(l.amount_usd)}</td>
                    <td className="py-2 pr-3">{formatUsd(l.installment_usd)}</td>
                    <td className={`py-2 pr-3 font-semibold ${Number(l.remaining_usd) > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                      {Number(l.remaining_usd) > 0 ? formatUsd(l.remaining_usd) : translate('Paid off')}
                    </td>
                    <td className="py-2 text-right">
                      {Number(l.paid_usd) === 0 && (
                        <button onClick={() => setDeleting(l)} title="Delete loan" className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {addingLoan && (
        <LoanDialog
          employee={addingLoan}
          onClose={() => setAddingLoan(null)}
          onDone={() => {
            setAddingLoan(null)
            load()
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t('Delete this loan?')}
          message={`${t('{amount} lent to {name}.', { amount: formatUsd(deleting.amount_usd), name: deleting.full_name ?? '' })} ${
            deleting.request_id ? t('The request goes back to “Waiting”.') : ''
          }`}
          confirmLabel={t('Delete')}
          danger
          onConfirm={deleteLoan}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function LoanDialog({ employee, onClose, onDone }: { employee: Employee; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const [amount, setAmount] = useState('')
  const [installment, setInstallment] = useState('')
  const [note, setNote] = useState('')
  const [day, setDay] = useState(today())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await staffService.addLoan({
        user_id: employee.user_id,
        amount_usd: amount,
        installment_usd: installment || amount,
        note: note || undefined,
        loan_date: day,
      })
      onDone()
    } catch (err) {
      setError(apiError(err, translate('Could not save the loan.')))
      setSaving(false)
    }
  }

  return (
    <Modal title={t('Lend money to {name}', { name: employee.full_name })} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Amount (USD)')}>
            <input type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} />
          </Field>
          <Field label={t('Cut each payday (USD)')}>
            <input type="number" min="0.01" step="0.01" value={installment} onChange={(e) => setInstallment(e.target.value)} className={INPUT} placeholder={amount || 'All at once'} />
          </Field>
          <Field label={t('Date')}>
            <input type="date" required value={day} onChange={(e) => setDay(e.target.value)} className={INPUT} />
          </Field>
          <Field label={t('Note')}>
            <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} placeholder="e.g. Hospital bill" />
          </Field>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY}>{t('Cancel')}</button>
          <button type="submit" disabled={saving} className={PRIMARY}>{saving ? 'Saving…' : 'Save loan'}</button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------- Payroll ----------------

function PayrollTab() {
  const t = useT()
  const [month, setMonth] = useState(thisMonth())
  const [data, setData] = useState<Payroll | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<PayrollRow | null>(null)
  const [confirm, setConfirm] = useState<{ row: PayrollRow; action: 'pay' | 'unpay' | 'delete' } | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await staffService.payroll(month))
      setError('')
    } catch (err) {
      setError(apiError(err, translate('Could not load payroll.')))
    }
  }, [month])

  useEffect(() => {
    load()
  }, [load])

  const act = async () => {
    if (!confirm?.row.payslip) return
    const id = confirm.row.payslip.id
    try {
      if (confirm.action === 'pay') await staffService.pay(id)
      if (confirm.action === 'unpay') await staffService.unpay(id)
      if (confirm.action === 'delete') await staffService.deletePayslip(id)
      load()
    } catch (err) {
      setError(apiError(err, translate('Could not save.')))
    } finally {
      setConfirm(null)
    }
  }

  const rows = data?.rows ?? []
  const total = rows.reduce((sum, r) => sum + Number(r.payslip?.net_usd ?? 0), 0)
  const paidTotal = rows.reduce((sum, r) => sum + (r.payslip?.status === 'paid' ? Number(r.payslip.net_usd) : 0), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('Month')}>
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={INPUT} />
        </Field>
        <div className="ml-auto text-right text-sm">
          <p className="text-slate-500">Payslips total: <span className="font-bold text-slate-900">{formatUsd(total)}</span></p>
          <p className="text-slate-500">Paid: <span className="font-semibold text-emerald-700">{formatUsd(paidTotal)}</span></p>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <Card title={t('Payroll for {month}', { month: formatMonth(month) })}>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-400">{t('Nobody has a salary yet. Set salaries in “Salaries & loans” first.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t('Employee')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Salary')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Absent')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Cuts')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Take home')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Status')}</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const p = r.payslip
                  const cuts = p ? Number(p.absence_cut_usd) + Number(p.loan_cut_usd) + Number(p.other_cut_usd) : 0
                  return (
                    <tr key={r.user_id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-800">{r.full_name}</p>
                        <p className="text-xs text-slate-400">{r.role_name}</p>
                      </td>
                      <td className="py-3 pr-3">{formatUsd(p?.base_salary_usd ?? r.monthly_salary_usd)}</td>
                      <td className="py-3 pr-3">
                        {p ? t('{n} day(s)', { n: p.absent_days }) : <span className="text-slate-400">{t('~{n} suggested', { n: r.suggestion?.absent_days ?? 0 })}</span>}
                      </td>
                      <td className="py-3 pr-3 text-red-600">{p && cuts > 0 ? `-${formatUsd(cuts)}` : '—'}</td>
                      <td className="py-3 pr-3 font-bold text-slate-900">{p ? formatUsd(p.net_usd) : '—'}</td>
                      <td className="py-3 pr-3">
                        {!p ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">{t('Not made')}</span>
                        ) : p.status === 'paid' ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">{t('Paid')}</span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">{t('Draft')}</span>
                        )}
                      </td>
                      <td className="py-3">
                        <div className="flex justify-end gap-2 whitespace-nowrap">
                          {(!p || p.status === 'draft') && r.suggestion && (
                            <button onClick={() => setEditing(r)} className="text-xs font-semibold text-blue-600 hover:underline">
                              {p ? translate('Edit') : translate('Make payslip')}
                            </button>
                          )}
                          {p?.status === 'draft' && (
                            <>
                              <button onClick={() => setConfirm({ row: r, action: 'pay' })} className="text-xs font-semibold text-emerald-600 hover:underline">
                                {t('Mark paid')}
                              </button>
                              <button onClick={() => setConfirm({ row: r, action: 'delete' })} className="text-xs font-semibold text-red-600 hover:underline">
                                {t('Delete')}
                              </button>
                            </>
                          )}
                          {p?.status === 'paid' && (
                            <button onClick={() => setConfirm({ row: r, action: 'unpay' })} className="text-xs font-semibold text-slate-500 hover:underline">
                              {t('Undo paid')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && data && (
        <PayslipDialog
          row={editing}
          month={month}
          loans={data.loans.filter((l) => l.user_id === editing.user_id)}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            load()
          }}
        />
      )}
      {confirm?.row.payslip && (
        <ConfirmDialog
          title={
            confirm.action === 'pay' ? translate('Mark as paid?') : confirm.action === 'unpay' ? translate('Undo the payment?') : translate('Delete this payslip?')
          }
          message={
            confirm.action === 'pay' ? (
              <>
                {t('Pay {name} {amount} for {month}. The employee will see this payslip, and loan cuts are taken off what they owe.', {
                  name: confirm.row.full_name,
                  amount: formatUsd(confirm.row.payslip.net_usd),
                  month: formatMonth(month),
                })}
              </>
            ) : confirm.action === 'unpay' ? (
              translate('The payslip goes back to draft so you can change it. Loan cuts are given back until it is paid again.')
            ) : (
              translate('The draft payslip will be deleted. You can make it again.')
            )
          }
          confirmLabel={confirm.action === 'pay' ? translate('Mark paid') : confirm.action === 'unpay' ? translate('Undo paid') : translate('Delete')}
          danger={confirm.action !== 'pay'}
          onConfirm={act}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}

function PayslipDialog({
  row,
  month,
  loans,
  onClose,
  onDone,
}: {
  row: PayrollRow
  month: string
  loans: StaffLoan[]
  onClose: () => void
  onDone: () => void
}) {
  const t = useT()
  const s = row.suggestion!
  const p = row.payslip
  const [workDays, setWorkDays] = useState(String(p?.work_days ?? s.work_days))
  const [absent, setAbsent] = useState(p?.absent_days ?? s.absent_days)
  const [bonus, setBonus] = useState(p?.bonus_usd ?? '0')
  const [otherCut, setOtherCut] = useState(p?.other_cut_usd ?? '0')
  const [note, setNote] = useState(p?.note ?? '')
  const [cuts, setCuts] = useState<Record<number, string>>(() =>
    Object.fromEntries((p ? p.loan_cuts : s.loan_cuts).map((c) => [c.loan_id, c.amount_usd]))
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Loans that are still owed, plus any already on this payslip
  const openLoans = loans.filter((l) => Number(l.remaining_usd) > 0 || cuts[l.id] !== undefined)

  const base = Number(p?.base_salary_usd ?? row.monthly_salary_usd)
  const calc = useMemo(() => {
    const days = Math.max(1, Number(workDays) || 1)
    const absenceCut = Math.min(base, round2((base / days) * (Number(absent) || 0)))
    const loanCut = round2(Object.values(cuts).reduce((sum, v) => sum + (Number(v) || 0), 0))
    const net = round2(base - absenceCut - loanCut - (Number(otherCut) || 0) + (Number(bonus) || 0))
    return { absenceCut, loanCut, net, perDay: round2(base / days) }
  }, [base, workDays, absent, cuts, otherCut, bonus])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const loanCuts: LoanCut[] = Object.entries(cuts)
        .filter(([, v]) => Number(v) > 0)
        .map(([id, v]) => ({ loan_id: Number(id), amount_usd: v }))
      await staffService.savePayslip({
        user_id: row.user_id,
        month,
        work_days: Number(workDays),
        absent_days: absent || '0',
        bonus_usd: bonus || '0',
        other_cut_usd: otherCut || '0',
        note: note || undefined,
        loan_cuts: loanCuts,
      })
      onDone()
    } catch (err) {
      setError(apiError(err, translate('Could not save the payslip.')))
      setSaving(false)
    }
  }

  return (
    <Modal title={t('Payslip: {name}, {month}', { name: row.full_name, month: formatMonth(month) })} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
          <Info size={16} className="shrink-0" />
          <div>
            <p className="font-semibold">{t('What the app found this month')}</p>
            <p className="mt-1">
              {t('{a} paid day(s) off · {b} unpaid day(s) off · checked in on {c} day(s)', { a: s.paid_leave_days, b: s.unpaid_leave_days, c: s.days_checked_in })}
              {s.days_checked_in > 0
                ? ` · ${t('{n} day(s) with no check-in or approved day off', { n: s.no_show_days })}`
                : ` ${t('(attendance not used, so no-shows are not counted)')}`}
            </p>
            <p className="mt-1">
              {t('Suggested absent days:')} <b>{s.absent_days}</b>.{' '}
              {absent !== s.absent_days && (
                <button type="button" onClick={() => setAbsent(s.absent_days)} className="font-semibold underline">
                  {t('Use suggestion')}
                </button>
              )}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Work days in the month')}>
            <input type="number" required min="1" max="31" value={workDays} onChange={(e) => setWorkDays(e.target.value)} className={INPUT} />
          </Field>
          <Field label={t('Absent days (each costs {amount})', { amount: formatUsd(calc.perDay) })}>
            <input type="number" required min="0" max="31" step="0.5" value={absent} onChange={(e) => setAbsent(e.target.value)} className={INPUT} />
          </Field>
          <Field label={t('Bonus (USD)')}>
            <input type="number" min="0" step="0.01" value={bonus} onChange={(e) => setBonus(e.target.value)} className={INPUT} />
          </Field>
          <Field label={t('Other cut (USD)')}>
            <input type="number" min="0" step="0.01" value={otherCut} onChange={(e) => setOtherCut(e.target.value)} className={INPUT} />
          </Field>
        </div>

        {openLoans.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600">{t('Loan cuts')}</p>
            <div className="space-y-2">
              {openLoans.map((l) => (
                <div key={l.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 text-sm">
                  <div className="flex-1">
                    <p className="font-medium text-slate-700">{l.note || t('Loan')} · {formatDate(l.loan_date)}</p>
                    <p className="text-xs text-slate-500">
                      {t('Owes {a} of {b} · usual cut {c}', { a: formatUsd(l.remaining_usd), b: formatUsd(l.amount_usd), c: formatUsd(l.installment_usd) })}
                    </p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max={l.remaining_usd}
                    value={cuts[l.id] ?? ''}
                    placeholder="0"
                    onChange={(e) => setCuts((c) => ({ ...c, [l.id]: e.target.value }))}
                    className={`${INPUT} w-28`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <Field label={t('Note on the payslip (optional)')}>
          <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} />
        </Field>

        <div className="rounded-lg bg-slate-50 p-3">
          <PayslipLines
            p={{
              base_salary_usd: String(base),
              work_days: Number(workDays) || 0,
              absent_days: absent || '0',
              absence_cut_usd: String(calc.absenceCut),
              loan_cut_usd: String(calc.loanCut),
              other_cut_usd: otherCut || '0',
              bonus_usd: bonus || '0',
              net_usd: String(calc.net),
              note: null,
            }}
          />
          {calc.net < 0 && <p className="mt-2 text-sm font-semibold text-red-600">{t('The cuts are more than the salary.')}</p>}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY}>{t('Cancel')}</button>
          <button type="submit" disabled={saving || calc.net < 0} className={PRIMARY}>
            {saving ? t('Saving…') : t('Save draft')}
          </button>
        </div>
        <p className="text-right text-xs text-slate-400">{t('After saving, click “Mark paid” when you give the money.')}</p>
      </form>
    </Modal>
  )
}

// ---------------- Popup ----------------

function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const t = useT()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`my-8 w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} rounded-2xl bg-white p-6 shadow-xl`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label={t('Close')}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
