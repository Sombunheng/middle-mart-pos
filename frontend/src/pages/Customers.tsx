import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Edit,
  Globe,
  MapPin,
  Phone,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { apiError, customerService } from '../services/customerService'
import type { Customer, CustomerInput, CustomerPage } from '../types/customer'

import Pagination from '../components/Pagination'
import ConfirmDialog from '../components/ConfirmDialog'
import CustomerFormModal from '../components/customers/CustomerFormModal'
import LocationQrModal from '../components/customers/LocationQrModal'
import OnlineAccessModal from '../components/customers/OnlineAccessModal'
import { formatUsd } from '../utils/money'
import { translate, useT } from '../i18n'

type StatusFilter = 'all' | 'active' | 'inactive'

// What the confirm popup is asking about
type PendingAction =
  | { kind: 'deactivate' | 'activate'; customer: Customer }
  | { kind: 'delete'; customer: Customer }

export default function Customers() {
  const t = useT()
  const { can } = useAuth()
  const canDelete = can('customers.delete')
  // Matches the server: only admin and manager give online shop logins
  const canManageOnline = can('customers.online_access')

  const [result, setResult] = useState<CustomerPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [formCustomer, setFormCustomer] = useState<Customer | null | undefined>(undefined) // undefined = closed
  const [onlineCustomer, setOnlineCustomer] = useState<Customer | null>(null)
  const [qrCustomer, setQrCustomer] = useState<(Customer & { map_url: string }) | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [working, setWorking] = useState(false)

  const requestId = useRef(0)

  const loadCustomers = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = await customerService.search({
        page,
        page_size: pageSize,
        q: search,
        status: statusFilter,
      })
      if (id !== requestId.current) return
      const lastPage = Math.max(1, Math.ceil(data.total / pageSize))
      if (page > lastPage) {
        setPage(lastPage)
        return
      }
      setResult(data)
    } catch (err) {
      if (id !== requestId.current) return
      setError(apiError(err, translate('Failed to load customers.')))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, search, statusFilter])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  // Search after the user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Hide the success / error note after a few seconds
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const handleSave = async (data: CustomerInput) => {
    if (formCustomer) {
      await customerService.update(formCustomer.id, data)
      setNotice({ type: 'ok', text: translate('Updated {name}.', { name: data.name }) })
    } else {
      await customerService.create(data)
      setNotice({ type: 'ok', text: translate('Added {name}.', { name: data.name }) })
    }
    setFormCustomer(undefined)
    await loadCustomers()
  }

  const runPending = async () => {
    if (!pending || working) return
    const { kind, customer } = pending
    setWorking(true)
    try {
      if (kind === 'delete') {
        await customerService.remove(customer.id)
        setNotice({ type: 'ok', text: translate('Deleted {name}.', { name: customer.name }) })
      } else {
        await customerService.setActive(customer.id, kind === 'activate')
        setNotice({
          type: 'ok',
          text: `${customer.name} is now ${kind === 'activate' ? 'active' : 'inactive'}.`,
        })
      }
      await loadCustomers()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, translate('Something went wrong.')) })
    } finally {
      setWorking(false)
      setPending(null)
    }
  }

  const showQr = (customer: Customer) => {
    if (customer.map_url) setQrCustomer({ ...customer, map_url: customer.map_url })
  }

  const customers = result?.items ?? []

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Customers')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('Customer details, credit limits and home locations.')}</p>
        </div>
        <button
          onClick={() => setFormCustomer(null)}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> {t('Add Customer')}
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label={t('Total Customers')} value={result?.total_all} icon={<Users size={20} />} />
        <StatCard label={t('Active')} value={result?.total_active} valueClass="text-emerald-600" />
        <StatCard label={t('Inactive')} value={result?.total_inactive} valueClass="text-red-500" />
        <StatCard label={t('With home location')} value={result?.total_with_map} valueClass="text-blue-600" />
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

      {/* List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-bold text-slate-800">{t('Customer List')}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {result ? t('{n} customers found', { n: result.total }) : t('Loading…')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('Search name, phone or address…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter)
                setPage(1)
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Status')}
            >
              <option value="all">{t('All Status')}</option>
              <option value="active">{t('Active')}</option>
              <option value="inactive">{t('Inactive')}</option>
            </select>
            <button
              onClick={loadCustomers}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {loading && !result ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading customers…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={loadCustomers} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="py-16 text-center">
            <Users size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No customers found')}</p>
            <p className="mt-1 text-sm text-slate-400">{t('Try another search or add a new customer.')}</p>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            {/* Phones: cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {customers.map((c) => (
                <li key={c.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-slate-800">{c.name}</p>
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="mt-0.5 flex items-center gap-1 text-sm text-blue-600">
                          <Phone size={13} /> {c.phone}
                        </a>
                      )}
                      {c.address && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{c.address}</p>}
                      <p className="mt-1 text-xs text-slate-500">
                        {t('Credit limit:')} <b className="text-slate-700">{formatUsd(c.credit_limit_usd)}</b>
                      </p>
                    </div>
                    <StatusBadge active={c.is_active} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <LocationButton customer={c} onShow={showQr} onAdd={() => setFormCustomer(c)} />
                    <RowActions
                      customer={c}
                      canDelete={canDelete}
                      onEdit={() => setFormCustomer(c)}
                      onToggle={() => setPending({ kind: c.is_active ? 'deactivate' : 'activate', customer: c })}
                      onDelete={() => setPending({ kind: 'delete', customer: c })}
                    />
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablets / desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <th className="px-5 py-4">{t('Customer')}</th>
                    <th className="hidden px-5 py-4 lg:table-cell">{t('Address')}</th>
                    <th className="px-5 py-4 text-right">{t('Credit limit')}</th>
                    <th className="px-5 py-4">{t('Home location')}</th>
                    <th className="px-5 py-4">{t('Status')}</th>
                    <th className="px-5 py-4 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                          {c.name}
                          {c.has_online_account && (
                            <span
                              title={t('Can sign in to the online shop')}
                              className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700"
                            >
                              <Globe size={10} /> {t('Online')}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">{c.phone || '—'}</p>
                        {c.address && (
                          <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-400 lg:hidden">{c.address}</p>
                        )}
                      </td>
                      <td className="hidden max-w-xs px-5 py-3 text-slate-600 lg:table-cell">
                        <p className="line-clamp-2">{c.address || '—'}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-800">
                        {formatUsd(c.credit_limit_usd)}
                      </td>
                      <td className="px-5 py-3">
                        <LocationButton customer={c} onShow={showQr} onAdd={() => setFormCustomer(c)} />
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge active={c.is_active} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          {canManageOnline && (
                            <button
                              onClick={() => setOnlineCustomer(c)}
                              className={`rounded-lg p-2 hover:bg-slate-100 ${c.has_online_account ? 'text-blue-600' : 'text-slate-400'}`}
                              title={c.has_online_account ? translate('Online shop login') : translate('Create online shop login')}
                              aria-label={t('Online shop login for {name}', { name: c.name })}
                            >
                              <Globe size={17} />
                            </button>
                          )}
                          <RowActions
                            customer={c}
                            canDelete={canDelete}
                            onEdit={() => setFormCustomer(c)}
                            onToggle={() => setPending({ kind: c.is_active ? 'deactivate' : 'activate', customer: c })}
                            onDelete={() => setPending({ kind: 'delete', customer: c })}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result && result.total > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={result.total}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setPage(1)
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Popups */}
      {formCustomer !== undefined && (
        <CustomerFormModal
          customer={formCustomer}
          onSave={handleSave}
          onClose={() => setFormCustomer(undefined)}
        />
      )}

      {onlineCustomer && (
        <OnlineAccessModal
          customer={onlineCustomer}
          onChanged={(updated) => {
            setOnlineCustomer(updated)
            setResult((r) => (r ? { ...r, items: r.items.map((x) => (x.id === updated.id ? updated : x)) } : r))
          }}
          onClose={() => setOnlineCustomer(null)}
        />
      )}

      {qrCustomer && <LocationQrModal customer={qrCustomer} onClose={() => setQrCustomer(null)} />}

      {pending && (
        <ConfirmDialog
          danger={pending.kind !== 'activate'}
          title={
            pending.kind === 'delete'
              ? translate('Delete this customer?')
              : pending.kind === 'deactivate'
                ? translate('Deactivate this customer?')
                : translate('Activate this customer?')
          }
          message={
            pending.kind === 'delete' ? (
              <>
                <b>{pending.customer.name}</b>{' '}
                {translate("will be removed permanently. Customers with sales or debt history can't be deleted — deactivate them instead.")}
              </>
            ) : pending.kind === 'deactivate' ? (
              <>
                <b>{pending.customer.name}</b>{' '}
                {translate('will no longer appear in the POS customer list. Their history is kept and you can activate them again later.')}
              </>
            ) : (
              <>
                <b>{pending.customer.name}</b> {translate('will appear in the POS customer list again.')}
              </>
            )
          }
          confirmLabel={
            working
              ? translate('Working…')
              : pending.kind === 'delete'
                ? translate('Yes, delete')
                : pending.kind === 'deactivate'
                  ? translate('Yes, deactivate')
                  : translate('Yes, activate')
          }
          onConfirm={runPending}
          onCancel={() => !working && setPending(null)}
        />
      )}
    </div>
  )
}

// ---------------- Small pieces ----------------

function StatCard({
  label,
  value,
  icon,
  valueClass = 'text-slate-900',
}: {
  label: string
  value: number | undefined
  icon?: ReactNode
  valueClass?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex items-center gap-3">
        {icon && <div className="hidden rounded-lg bg-blue-50 p-3 text-blue-600 sm:block">{icon}</div>}
        <div>
          <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
          <p className={`mt-1 text-xl font-bold sm:text-2xl ${valueClass}`}>{value ?? '–'}</p>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
        active ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
      }`}
    >
      {active ? translate('Active') : translate('Inactive')}
    </span>
  )
}

function LocationButton({
  customer,
  onShow,
  onAdd,
}: {
  customer: Customer
  onShow: (c: Customer) => void
  onAdd: () => void
}) {
  const t = useT()
  if (customer.map_url) {
    return (
      <button
        onClick={() => onShow(customer)}
        className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
      >
        <QrCode size={15} /> {t('Show QR')}
      </button>
    )
  }
  return (
    <button
      onClick={onAdd}
      className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-blue-400 hover:text-blue-600"
    >
      <MapPin size={14} /> {t('Add location')}
    </button>
  )
}

function RowActions({
  customer,
  canDelete,
  onEdit,
  onToggle,
  onDelete,
}: {
  customer: Customer
  canDelete: boolean
  onEdit: () => void
  onToggle: () => void
  onDelete: () => void
}) {
  const t = useT()
  const iconButton = 'rounded-lg p-2 hover:bg-slate-100'
  return (
    <>
      <button onClick={onEdit} className={`${iconButton} text-blue-600`} title="Edit" aria-label={`Edit ${customer.name}`}>
        <Edit size={17} />
      </button>
      <button
        onClick={onToggle}
        className={`${iconButton} ${customer.is_active ? 'text-amber-600' : 'text-emerald-600'}`}
        title={customer.is_active ? translate('Deactivate') : translate('Activate')}
        aria-label={`${customer.is_active ? translate('Deactivate') : translate('Activate')} ${customer.name}`}
      >
        <Power size={17} />
      </button>
      {canDelete && (
        <button
          onClick={onDelete}
          className={`${iconButton} text-red-500`}
          title={t('Delete')}
          aria-label={translate('Delete {name}', { name: customer.name })}
        >
          <Trash2 size={17} />
        </button>
      )}
    </>
  )
}
