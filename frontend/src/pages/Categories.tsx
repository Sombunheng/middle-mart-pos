import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Edit, Plus, RefreshCw, Search, Tags, Trash2, X } from 'lucide-react'

import { categoryService } from '../services/categoryService'
import { apiError } from '../services/customerService'
import type { CategoryInput, CategoryWithCounts } from '../types/category'

import ConfirmDialog from '../components/ConfirmDialog'

type UsageFilter = 'all' | 'used' | 'empty'

export default function Categories() {
  const [categories, setCategories] = useState<CategoryWithCounts[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [search, setSearch] = useState('')
  const [usage, setUsage] = useState<UsageFilter>('all')

  const [formCategory, setFormCategory] = useState<CategoryWithCounts | null | undefined>(undefined) // undefined = closed
  const [deleting, setDeleting] = useState<CategoryWithCounts | null>(null)
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setCategories(await categoryService.getWithCounts())
    } catch (err) {
      setError(apiError(err, 'Failed to load categories.'))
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
    return categories.filter((c) => {
      if (usage === 'used' && c.product_count === 0) return false
      if (usage === 'empty' && c.product_count > 0) return false
      return !q || c.name_en.toLowerCase().includes(q) || c.name_km.includes(q)
    })
  }, [categories, search, usage])

  const inUse = categories.filter((c) => c.product_count > 0).length
  const totalProducts = categories.reduce((n, c) => n + c.product_count, 0)

  const handleSave = async (data: CategoryInput) => {
    if (formCategory) {
      await categoryService.update(formCategory.id, data)
      setNotice({ type: 'ok', text: `Updated ${data.name_en}.` })
    } else {
      await categoryService.create(data)
      setNotice({ type: 'ok', text: `Added ${data.name_en}.` })
    }
    setFormCategory(undefined)
    await load()
  }

  const runDelete = async () => {
    if (!deleting || working) return
    setWorking(true)
    try {
      await categoryService.remove(deleting.id)
      setNotice({ type: 'ok', text: `Deleted ${deleting.name_en}.` })
      await load()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, 'Could not delete the category.') })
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
          <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
          <p className="mt-1 text-sm text-slate-500">Groups for products, used for filtering in Products and the POS.</p>
        </div>
        <button
          onClick={() => setFormCategory(null)}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> Add Category
        </button>
      </div>

      {/* Summary (click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label="Categories"
          hint="Show all"
          value={loading ? undefined : categories.length}
          active={usage === 'all' && !search}
          onClick={() => {
            setUsage('all')
            setSearch('')
          }}
        />
        <Stat
          label="In use"
          hint={usage === 'used' ? 'Showing these' : 'Show these'}
          value={loading ? undefined : inUse}
          valueClass="text-emerald-600"
          active={usage === 'used'}
          onClick={() => setUsage(usage === 'used' ? 'all' : 'used')}
        />
        <Stat
          label="Empty (no products)"
          hint={usage === 'empty' ? 'Showing these' : 'Show these'}
          value={loading ? undefined : categories.length - inUse}
          valueClass={categories.length - inUse ? 'text-amber-600' : 'text-slate-900'}
          active={usage === 'empty'}
          onClick={() => setUsage(usage === 'empty' ? 'all' : 'empty')}
        />
        <Stat label="Products" hint="Open Products →" value={loading ? undefined : totalProducts} to="/products" />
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
            <h2 className="font-bold text-slate-800">Category List</h2>
            <p className="mt-1 text-xs text-slate-400">
              {loading ? 'Loading…' : `${filtered.length} of ${categories.length} categories`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search category name…"
                className="w-full text-sm outline-none"
              />
            </div>
            <select
              value={usage}
              onChange={(e) => setUsage(e.target.value as UsageFilter)}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label="Usage"
            >
              <option value="all">All categories</option>
              <option value="used">In use</option>
              <option value="empty">Empty</option>
            </select>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {loading && categories.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">Loading categories…</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Tags size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">No categories found</p>
            <p className="mt-1 text-sm text-slate-400">Try another search or add a new category.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="hidden px-5 py-4 sm:table-cell">#</th>
                  <th className="px-5 py-4">Name (English)</th>
                  <th className="px-5 py-4">Name (Khmer)</th>
                  <th className="px-5 py-4 text-right">Products</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="hidden px-5 py-3 text-slate-400 sm:table-cell">{c.id}</td>
                    <td className="px-5 py-3 font-semibold text-slate-800">{c.name_en}</td>
                    <td className="px-5 py-3 text-slate-700">{c.name_km}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {c.product_count ? (
                        <Link
                          to={`/products?category=${c.id}`}
                          className="font-medium text-blue-600 hover:underline"
                          title="Show these products"
                        >
                          {c.product_count} product{c.product_count > 1 ? 's' : ''}
                          {c.active_product_count < c.product_count && (
                            <span className="ml-1 text-xs font-normal text-slate-400">
                              ({c.product_count - c.active_product_count} inactive)
                            </span>
                          )}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setFormCategory(c)}
                          className={`${iconButton} text-blue-600`}
                          title="Edit"
                          aria-label={`Edit ${c.name_en}`}
                        >
                          <Edit size={17} />
                        </button>
                        <button
                          onClick={() => setDeleting(c)}
                          disabled={c.product_count > 0}
                          className={`${iconButton} text-red-500`}
                          title={
                            c.product_count > 0
                              ? 'Move its products to another category before deleting'
                              : 'Delete'
                          }
                          aria-label={`Delete ${c.name_en}`}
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

      {formCategory !== undefined && (
        <CategoryFormModal
          category={formCategory}
          onSave={handleSave}
          onClose={() => setFormCategory(undefined)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          danger
          title="Delete this category?"
          message={
            <>
              <b>{deleting.name_en}</b> ({deleting.name_km}) will be removed permanently.
            </>
          }
          confirmLabel={working ? 'Deleting…' : 'Yes, delete'}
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
  value: number | undefined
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

function CategoryFormModal({
  category,
  onSave,
  onClose,
}: {
  category: CategoryWithCounts | null // null = add new
  onSave: (data: CategoryInput) => Promise<void>
  onClose: () => void
}) {
  const [nameEn, setNameEn] = useState(category?.name_en ?? '')
  const [nameKm, setNameKm] = useState(category?.name_km ?? '')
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
    if (!nameEn.trim() || !nameKm.trim()) {
      setError('Both English and Khmer names are required.')
      return
    }
    setSaving(true)
    try {
      await onSave({ name_en: nameEn.trim(), name_km: nameKm.trim() })
    } catch (err) {
      setError(apiError(err, 'Could not save the category.'))
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h2 className="text-xl font-semibold text-slate-800">{category ? 'Edit Category' : 'Add Category'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <div>
              <label className={labelClass}>
                Name (English) <span className="text-red-500">*</span>
              </label>
              <input
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Drinks"
                maxLength={50}
                disabled={saving}
                className={inputClass}
                autoFocus
              />
            </div>
            <div>
              <label className={labelClass}>
                Name (Khmer) <span className="text-red-500">*</span>
              </label>
              <input
                value={nameKm}
                onChange={(e) => setNameKm(e.target.value)}
                placeholder="ឧ. ភេសជ្ជៈ"
                maxLength={50}
                disabled={saving}
                className={inputClass}
              />
            </div>
            {category && category.product_count > 0 && (
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                Renaming updates it everywhere — {category.product_count} product
                {category.product_count > 1 ? 's' : ''} use this category.
              </p>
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving…' : category ? 'Save Changes' : 'Add Category'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
