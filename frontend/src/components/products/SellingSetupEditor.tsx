import { Plus, Trash2 } from 'lucide-react'

import type { FlavorRow, UnitRow } from './sellingRows'
import { newRowKey } from './sellingRows'
import type { Unit } from '../../types/unit'

// ---------- Editor ----------

interface SellingSetupEditorProps {
  baseUnitId: number
  units: Unit[]
  unitRows: UnitRow[]
  flavorRows: FlavorRow[]
  onUnitRows: (rows: UnitRow[]) => void
  onFlavorRows: (rows: FlavorRow[]) => void
  disabled?: boolean
}

export default function SellingSetupEditor({
  baseUnitId,
  units,
  unitRows,
  flavorRows,
  onUnitRows,
  onFlavorRows,
  disabled,
}: SellingSetupEditorProps) {
  const unitName = (id: number) => {
    const u = units.find((x) => x.id === id)
    return u ? `${u.name_km} · ${u.name_en}` : '—'
  }
  const baseName = units.find((u) => u.id === baseUnitId)?.name_km ?? 'base unit'

  const setUnit = (key: string, patch: Partial<UnitRow>) =>
    onUnitRows(unitRows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const setFlavor = (key: string, patch: Partial<FlavorRow>) =>
    onFlavorRows(flavorRows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const input =
    'w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'
  const removeButton = 'rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:opacity-40'

  return (
    <div className="space-y-5">
      {/* ---------- Units & prices ---------- */}
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Selling units & prices</h3>
        <p className="mb-2 text-xs text-slate-500">
          The price for one base unit is required. Add bigger units (pack, carton…) if you sell them too.
        </p>

        <div className="space-y-2">
          {unitRows.map((row, index) => {
            const isBase = index === 0
            return (
              <div key={row.key} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-lg bg-slate-50 p-2.5 sm:grid-cols-[1.4fr_0.8fr_1fr_auto]">
                <label className="col-span-2 text-xs text-slate-500 sm:col-span-1">
                  Unit
                  {isBase ? (
                    <div className="mt-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700">
                      {baseUnitId ? unitName(baseUnitId) : 'Select base unit above'}
                      <span className="ml-1 text-xs font-normal text-slate-400">(base)</span>
                    </div>
                  ) : (
                    <select
                      value={row.unit_id}
                      onChange={(e) => setUnit(row.key, { unit_id: Number(e.target.value) })}
                      aria-label="Bigger unit"
                      disabled={disabled}
                      className={`${input} mt-1 bg-white`}
                    >
                      <option value={0}>Choose unit</option>
                      {units
                        .filter((u) => u.id !== baseUnitId)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name_km} · {u.name_en}
                          </option>
                        ))}
                    </select>
                  )}
                </label>

                <label className="text-xs text-slate-500">
                  Contains
                  {isBase ? (
                    <div className="mt-1 px-1 py-2 text-sm text-slate-500">1 {baseName}</div>
                  ) : (
                    <input
                      type="number"
                      min={2}
                      step={1}
                      value={row.factor}
                      onChange={(e) => setUnit(row.key, { factor: e.target.value })}
                      disabled={disabled}
                      placeholder="24"
                      className={`${input} mt-1 bg-white`}
                      aria-label={`How many ${baseName} in this unit`}
                    />
                  )}
                </label>

                <label className="text-xs text-slate-500">
                  Price ($)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.price}
                    onChange={(e) => setUnit(row.key, { price: e.target.value })}
                    disabled={disabled}
                    placeholder="0.00"
                    className={`${input} mt-1 bg-white`}
                    aria-label={isBase ? 'Base unit price' : 'Unit price'}
                  />
                </label>

                {isBase ? (
                  <span className="hidden w-9 sm:block" />
                ) : (
                  <button
                    type="button"
                    onClick={() => onUnitRows(unitRows.filter((r) => r.key !== row.key))}
                    disabled={disabled}
                    className={removeButton}
                    aria-label="Remove unit"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => onUnitRows([...unitRows, { key: newRowKey(), unit_id: 0, factor: '', price: '' }])}
          disabled={disabled || unitRows.length >= 10}
          className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-40"
        >
          <Plus size={16} /> Add bigger unit
        </button>
      </div>

      {/* ---------- Flavors ---------- */}
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Flavors / types</h3>
        <p className="mb-2 text-xs text-slate-500">
          At least one. Use "Regular" if the product has only one kind. Opening stock is counted in {baseName}.
        </p>

        <div className="space-y-2">
          {flavorRows.map((row) => (
            <div key={row.key} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-lg bg-slate-50 p-2.5 sm:grid-cols-[1.2fr_1.2fr_0.8fr_auto]">
              <label className="col-span-2 text-xs text-slate-500 sm:col-span-1">
                Name
                <input
                  value={row.name}
                  onChange={(e) => setFlavor(row.key, { name: e.target.value })}
                  disabled={disabled}
                  maxLength={100}
                  placeholder="Regular"
                  className={`${input} mt-1 bg-white`}
                  aria-label="Flavor name"
                />
              </label>
              <label className="text-xs text-slate-500">
                Barcode
                <input
                  value={row.barcode}
                  onChange={(e) => setFlavor(row.key, { barcode: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} // scanners press Enter
                  disabled={disabled}
                  maxLength={100}
                  placeholder="Scan or type"
                  className={`${input} mt-1 bg-white font-mono`}
                  aria-label="Barcode"
                />
              </label>
              <label className="text-xs text-slate-500">
                {row.id ? 'In stock' : 'Opening stock'}
                {row.id ? (
                  <div className="mt-1 px-1 py-2 text-sm font-medium text-slate-700">{row.stock_base ?? 0}</div>
                ) : (
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={row.opening}
                    onChange={(e) => setFlavor(row.key, { opening: e.target.value })}
                    disabled={disabled}
                    placeholder="0"
                    className={`${input} mt-1 bg-white`}
                    aria-label="Opening stock"
                  />
                )}
              </label>
              <button
                type="button"
                onClick={() => onFlavorRows(flavorRows.filter((r) => r.key !== row.key))}
                disabled={disabled || flavorRows.length <= 1}
                className={removeButton}
                aria-label="Remove flavor"
                title={row.id ? 'Hide this flavor (its history is kept)' : 'Remove'}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onFlavorRows([...flavorRows, { key: newRowKey(), name: '', barcode: '', opening: '' }])}
          disabled={disabled}
          className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-40"
        >
          <Plus size={16} /> Add flavor
        </button>
      </div>
    </div>
  )
}
