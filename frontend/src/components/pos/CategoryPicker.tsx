import { useMemo, useState } from 'react'
import { LayoutGrid, Search, X } from 'lucide-react'

import { useT } from '../../i18n'

export interface PosCategory {
  id: number
  name_en: string
  name_km: string
  count: number // products in this category
}

interface CategoryPickerProps {
  categories: PosCategory[]
  totalCount: number
  selected: number | 'all'
  onSelect: (id: number | 'all') => void
  onClose: () => void
}

// Popup grid of every category, with a filter box (English or Khmer).
export default function CategoryPicker({
  categories,
  totalCount,
  selected,
  onSelect,
  onClose,
}: CategoryPickerProps) {
  const t = useT()
  const [filter, setFilter] = useState('')

  const visible = useMemo(() => {
    const keyword = filter.trim().toLowerCase()
    if (!keyword) return categories
    return categories.filter(
      (c) =>
        c.name_en.toLowerCase().includes(keyword) ||
        c.name_km.toLowerCase().includes(keyword)
    )
  }, [categories, filter])

  const choose = (id: number | 'all') => {
    onSelect(id)
    onClose()
  }

  const tile = (active: boolean) =>
    `flex min-h-[4.5rem] flex-col justify-between rounded-xl border p-3 text-left transition ${
      active
        ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
        : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50'
    }`

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t('Choose category')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="flex max-h-[85vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-3xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <LayoutGrid size={20} className="text-blue-600" />
            {t('Categories')}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label={t('Close')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Filter */}
        <div className="border-b border-slate-100 p-4">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 focus-within:border-blue-500">
            <Search size={18} className="text-slate-400" />
            <input
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                // Enter picks the first match
                if (e.key === 'Enter' && visible.length) choose(visible[0].id)
              }}
              placeholder={t('Find category…')}
              className="w-full text-sm outline-none"
            />
            {filter && (
              <button onClick={() => setFilter('')} className="text-slate-400 hover:text-slate-600" aria-label={t('Clear')}>
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
          {!filter.trim() && (
            <button onClick={() => choose('all')} className={tile(selected === 'all')}>
              <span className="block">
                <span className="block text-base font-semibold">{t('All')}</span>
                <span className={`block text-xs ${selected === 'all' ? 'text-blue-100' : 'text-slate-500'}`}>{t('All products')}</span>
              </span>
              <span className={`text-xs ${selected === 'all' ? 'text-blue-100' : 'text-slate-400'}`}>
                {t('{n} items', { n: totalCount })}
              </span>
            </button>
          )}

          {visible.map((c) => {
            const active = selected === c.id
            return (
              <button key={c.id} onClick={() => choose(c.id)} className={tile(active)}>
                <span className="block">
                  <span className="line-clamp-2 text-base font-semibold leading-snug">{c.name_km || c.name_en}</span>
                  {c.name_km && (
                    <span className={`block truncate text-xs ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                      {c.name_en}
                    </span>
                  )}
                </span>
                <span className={`mt-1 text-xs ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                  {c.count === 1 ? t('1 item') : t('{n} items', { n: c.count })}
                </span>
              </button>
            )
          })}

          {!visible.length && (
            <p className="col-span-full py-8 text-center text-sm text-slate-400">
              {t('No category matches “{text}”.', { text: filter })}
            </p>
          )}
        </div>
        </div>
      </div>
    </div>
  )
}
