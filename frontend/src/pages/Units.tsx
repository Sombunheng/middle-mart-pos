import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Edit, Plus, RefreshCw, Ruler, Search, Trash2, X } from 'lucide-react'

import { unitService } from '../services/unitService'
import { productUnitService } from '../services/productUnitService'
import { apiError } from '../services/customerService'
import type { Unit, UnitInput } from '../types/unit'

import ConfirmDialog from '../components/ConfirmDialog'
import { translate, useT } from '../i18n'

export default function Units() {
  const t = useT()
  const [units, setUnits] = useState<Unit[]>([])
  const [usage, setUsage] = useState<Record<number, number>>({}) // unit id -> products using it
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [search, setSearch] = useState('')

  const [formUnit, setFormUnit] = useState<Unit | null | undefined>(undefined) // undefined = closed
  const [deleting, setDeleting] = useState<Unit | null>(null)
  const [working, setWorking] = useState(false)

  const loadUnits = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [unitList, productUnits] = await Promise.all([
        unitService.getAll(),
        productUnitService.getAll().catch(() => []), // usage counts are a nice-to-have
      ])
      const counts: Record<number, number> = {}
      for (const pu of productUnits) counts[pu.unit_id] = (counts[pu.unit_id] ?? 0) + 1
      setUnits(unitList)
      setUsage(counts)
    } catch (err) {
      setError(apiError(err, translate('Failed to load units.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUnits()
  }, [loadUnits])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return units
    return units.filter((u) => u.name_en.toLowerCase().includes(q) || u.name_km.includes(q))
  }, [units, search])

  const handleSave = async (data: UnitInput) => {
    if (formUnit) {
      await unitService.update(formUnit.id, data)
      setNotice({ type: 'ok', text: translate('Updated {name}.', { name: data.name_en }) })
    } else {
      await unitService.create(data)
      setNotice({ type: 'ok', text: translate('Added {name}.', { name: data.name_en }) })
    }
    setFormUnit(undefined)
    await loadUnits()
  }

  const runDelete = async () => {
    if (!deleting || working) return
    setWorking(true)
    try {
      await unitService.remove(deleting.id)
      setNotice({ type: 'ok', text: translate('Deleted {name}.', { name: deleting.name_en }) })
      await loadUnits()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, translate('Could not delete the unit.')) })
    } finally {
      setWorking(false)
      setDeleting(null)
    }
  }

  const iconButton = 'rounded-lg p-2 hover:bg-slate-100'

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Units')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('Units of measure used to sell and buy products (Can, Pack, Case…).')}</p>
        </div>
        <button
          onClick={() => setFormUnit(null)}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> {t('Add Unit')}
        </button>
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
            <h2 className="font-bold text-slate-800">{t('Unit List')}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {loading ? t('Loading…') : t('{n} of {total} units', { n: filtered.length, total: units.length })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-64">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search unit name…')}
                className="w-full text-sm outline-none"
              />
            </div>
            <button
              onClick={loadUnits}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh')}
            </button>
          </div>
        </div>

        {loading && units.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('Loading units…')}</div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={loadUnits} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Ruler size={40} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">{t('No units found')}</p>
            <p className="mt-1 text-sm text-slate-400">{t('Try another search or add a new unit.')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <th className="hidden px-5 py-4 sm:table-cell">#</th>
                  <th className="px-5 py-4">{t('Name (English)')}</th>
                  <th className="px-5 py-4">{t('Name (Khmer)')}</th>
                  <th className="px-5 py-4 text-right">{t('Used by')}</th>
                  <th className="px-5 py-4 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="hidden px-5 py-3 text-slate-400 sm:table-cell">{u.id}</td>
                    <td className="px-5 py-3 font-semibold text-slate-800">{u.name_en}</td>
                    <td className="px-5 py-3 text-slate-700">{u.name_km}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {usage[u.id] ? `${usage[u.id]} product${usage[u.id] > 1 ? 's' : ''}` : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setFormUnit(u)}
                          className={`${iconButton} text-blue-600`}
                          title={t('Edit')}
                          aria-label={t('Edit {name}', { name: u.name_en })}
                        >
                          <Edit size={17} />
                        </button>
                        <button
                          onClick={() => setDeleting(u)}
                          className={`${iconButton} text-red-500`}
                          title={t('Delete')}
                          aria-label={t('Delete {name}', { name: u.name_en })}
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

      {formUnit !== undefined && (
        <UnitFormModal unit={formUnit} onSave={handleSave} onClose={() => setFormUnit(undefined)} />
      )}

      {deleting && (
        <ConfirmDialog
          danger
          title={t('Delete this unit?')}
          message={
            <>
              <b>{deleting.name_en}</b> ({deleting.name_km}) {t("will be removed permanently. Units used by a product can't be deleted.")}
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

// ---------------- Add / edit popup ----------------

function UnitFormModal({
  unit,
  onSave,
  onClose,
}: {
  unit: Unit | null // null = add new
  onSave: (data: UnitInput) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const [nameEn, setNameEn] = useState(unit?.name_en ?? '')
  const [nameKm, setNameKm] = useState(unit?.name_km ?? '')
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
      setError(translate('Both English and Khmer names are required.'))
      return
    }
    setSaving(true)
    try {
      await onSave({ name_en: nameEn.trim(), name_km: nameKm.trim() })
    } catch (err) {
      setError(apiError(err, translate('Could not save the unit.')))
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
          <h2 className="text-xl font-semibold text-slate-800">{unit ? 'Edit Unit' : 'Add Unit'}</h2>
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
                {t('Name (English)')} <span className="text-red-500">*</span>
              </label>
              <input
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder={t('e.g. Can')}
                maxLength={50}
                disabled={saving}
                className={inputClass}
                autoFocus
              />
            </div>
            <div>
              <label className={labelClass}>
                {t('Name (Khmer)')} <span className="text-red-500">*</span>
              </label>
              <input
                value={nameKm}
                onChange={(e) => setNameKm(e.target.value)}
                placeholder="ឧ. កំប៉ុង"
                maxLength={50}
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
              {saving ? t('Saving…') : unit ? t('Save Changes') : t('Add Unit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
