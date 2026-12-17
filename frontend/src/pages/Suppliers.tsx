import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Edit, Phone, Plus, RefreshCw, Search, ShoppingBag, Trash2, Truck, X } from 'lucide-react'

import { supplierService } from '../services/supplierService'
import { apiError } from '../services/customerService'
import type { SupplierInput, SupplierWithStats } from '../types/supplier'
import { formatUsd } from '../utils/money'

import ConfirmDialog from '../components/ConfirmDialog'
import { dateLocale, translate, useT } from '../i18n'

type UsageFilter = 'all' | 'used' | 'unused'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Suppliers() {
  const t = useT()
  const [suppliers, setSuppliers] = useState<SupplierWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [search, setSearch] = useState('')
  const [usage, setUsage] = useState<UsageFilter>('all')

  const [formSupplier, setFormSupplier] = useState<SupplierWithStats | null | undefined>(undefined) // undefined = closed
  const [deleting, setDeleting] = useState<SupplierWithStats | null>(null)
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setSuppliers(await supplierService.getWithStats())
    } catch (err) {
      setError(apiError(err, translate('Failed to load suppliers.')))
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return suppliers.filter((s) => {
      if (usage === 'used' && s.purchase_count === 0) return false
      if (usage === 'unused' && s.purchase_count > 0) return false
      return (
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q) ||
        (s.address ?? '').toLowerCase().includes(q)
      )
    })
  }, [suppliers, search, usage])

  const used = suppliers.filter((s) => s.purchase_count > 0).length
  const totalSpent = suppliers.reduce((n, s) => n + Number(s.total_usd), 0)

  const handleSave = async (data: SupplierInput) => {
    if (formSupplier) {
      await supplierService.update(formSupplier.id, data)
      setNotice({ type: 'ok', text: translate('Updated {name}.', { name: data.name }) })
    } else {
      await supplierService.create(data)
      setNotice({ type: 'ok', text: translate('Added {name}.', { name: data.name }) })
    }
    setFormSupplier(undefined)
    await load()
  }

  const runDelete = async () => {
    if (!deleting || working) return
    setWorking(true)
    try {
      await supplierService.remove(deleting.id)
      setNotice({ type: 'ok', text: translate('Deleted {name}.', { name: deleting.name }) })
      await load()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, translate('Could not delete the supplier.')) })
    } finally {
      setWorking(false)
      setDeleting(null)
    }
  }

  const iconButton = 'rounded-lg p-2 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30'

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Suppliers')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('The companies and people you buy stock from.')}</p>
        </div>
        <button
          onClick={() => setFormSupplier(null)}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> {t('Add Supplier')}
        </button>
      </div>

      {/* Summary (click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label={t('Suppliers')}
          hint={t('Show all')}
          value={loading ? undefined : String(suppliers.length)}
          active={usage === 'all' && !search}
          onClick={() => {
            setUsage('all')
            setSearch('')
          }}
        />
        <Stat
          label={t('Bought from')}
          hint={usage === 'used' ? translate('Showing these') : translate('Show these')}
          value={loading ? undefined : String(used)}
          valueClass="text-emerald-600"
          active={usage === 'used'}
          onClick={() => setUsage(usage === 'used' ? 'all' : 'used')}
        />
        <Stat
          label={t('No purchases yet')}
          hint={usage === 'unused' ? translate('Showing these') : translate('Show these')}
          value={loading ? undefined : String(suppliers.length - used)}
          active={usage === 'unused'}
          onClick={() => setUsage(usage === 'unused' ? 'all' : 'unused')}
        />
        <Stat
          label={t('Total purchased')}
          hint={t('Open Purchases →')}
          value={loading ? undefined : formatUsd(totalSpent)}
          valueClass="text-blue-600"
          to="/purchases"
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
            <h2 className="font-bold text-slate-800">{t('Supplier List')}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {loading ? t('Loading…') : t('{n} of {total} suppliers', { n: filtered.length, total: suppliers.length })}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search name, phone or address…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={usage}
              onChange={(e) => setUsage(e.target.value as UsageFilter)}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Usage')}
            >
              <option value="all">{t('All suppliers')}</option>
              <option value="used">{t('Bought from')}</option>
              <option value="unused">{t('No purchases yet')}</option>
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

        {loading && suppliers.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading suppliers…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Truck size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No suppliers found')}</p>
            <p className="mt-1 text-sm text-slate-400">{t('Try another search or add a new supplier.')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="px-5 py-4">{t('Supplier')}</th>
                  <th className="hidden px-5 py-4 lg:table-cell">{t('Address')}</th>
                  <th className="px-5 py-4 text-right">{t('Purchases')}</th>
                  <th className="hidden px-5 py-4 text-right md:table-cell">{t('Total bought')}</th>
                  <th className="hidden px-5 py-4 md:table-cell">{t('Last purchase')}</th>
                  <th className="px-5 py-4 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-800">{s.name}</p>
                      {s.phone ? (
                        <a href={`tel:${s.phone}`} className="flex items-center gap-1 text-xs text-blue-600">
                          <Phone size={12} /> {s.phone}
                        </a>
                      ) : (
                        <p className="text-xs text-slate-400">{t('No phone')}</p>
                      )}
                    </td>
                    <td className="hidden max-w-xs px-5 py-3 text-slate-600 lg:table-cell">
                      <p className="line-clamp-2">{s.address || '—'}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {s.purchase_count ? (
                        <Link
                          to={`/purchases?supplier=${s.id}`}
                          className="font-medium text-blue-600 hover:underline"
                          title={t('Show these purchases')}
                        >
                          {s.purchase_count}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap px-5 py-3 text-right font-medium text-slate-800 md:table-cell">
                      {s.purchase_count ? formatUsd(s.total_usd) : '—'}
                    </td>
                    <td className="hidden whitespace-nowrap px-5 py-3 text-slate-500 md:table-cell">
                      {s.last_purchase_at ? formatDate(s.last_purchase_at) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Link
                          to={`/purchases?supplier=${s.id}&new=1`}
                          className={`${iconButton} text-emerald-600`}
                          title={t('New purchase from this supplier')}
                          aria-label={t('New purchase from {name}', { name: s.name })}
                        >
                          <ShoppingBag size={17} />
                        </Link>
                        <button
                          onClick={() => setFormSupplier(s)}
                          className={`${iconButton} text-blue-600`}
                          title={t('Edit')}
                          aria-label={t('Edit {name}', { name: s.name })}
                        >
                          <Edit size={17} />
                        </button>
                        <button
                          onClick={() => setDeleting(s)}
                          disabled={s.purchase_count > 0}
                          className={`${iconButton} text-red-500`}
                          title={s.purchase_count > 0 ? translate("Suppliers with purchases can't be deleted") : translate('Delete')}
                          aria-label={t('Delete {name}', { name: s.name })}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formSupplier !== undefined && (
        <SupplierFormModal supplier={formSupplier} onSave={handleSave} onClose={() => setFormSupplier(undefined)} />
      )}

      {deleting && (
        <ConfirmDialog
          danger
          title={t('Delete this supplier?')}
          message={
            <>
              <b>{deleting.name}</b> {t('will be removed permanently.')}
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
  to,
}: {
  label: string
  value: string | undefined
  valueClass?: string
  hint?: string
  active?: boolean
  onClick?: () => void
  to?: string
}) {
  const className = `group block rounded-xl border bg-white p-3 text-left transition hover:border-blue-300 hover:shadow-sm sm:p-5 ${
    active ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
  }`
  const body = (
    <>
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
      {hint && <p className="mt-1 text-xs text-slate-400 group-hover:text-blue-600">{hint}</p>}
    </>
  )
  return to ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-pressed={active} className={className}>
      {body}
    </button>
  )
}

export function SupplierFormModal({
  supplier,
  onSave,
  onClose,
}: {
  supplier: SupplierWithStats | null // null = add new
  onSave: (data: SupplierInput) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [address, setAddress] = useState(supplier?.address ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!name.trim()) {
      setError(translate('Supplier name is required.'))
      return
    }
    setSaving(true)
    try {
      await onSave({ name: name.trim(), phone: phone.trim() || null, address: address.trim() || null })
    } catch (err) {
      setError(apiError(err, translate('Could not save the supplier.')))
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700'

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h2 className="text-xl font-semibold text-slate-800">{supplier ? t('Edit Supplier') : t('Add Supplier')}</h2>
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
              <label className={labelClass}>
                {t('Name')} <span className="text-red-500">*</span>
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('Company or person')}
                maxLength={150}
                disabled={saving}
                className={inputClass}
                autoFocus
              />
            </div>
            <div>
              <label className={labelClass}>{t('Phone')}</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="012 345 678"
                type="tel"
                maxLength={30}
                disabled={saving}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>{t('Address')}</label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                disabled={saving}
                className={inputClass}
              />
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
              {saving ? t('Saving…') : supplier ? t('Save Changes') : t('Add Supplier')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
