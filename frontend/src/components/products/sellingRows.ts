import type { SellingSetup } from '../../types/product'

// ---------- Form rows (strings while typing) ----------

export interface UnitRow {
  key: string
  unit_id: number
  factor: string
  price: string
}

export interface FlavorRow {
  key: string
  id?: number
  name: string
  barcode: string
  stock_base?: number // existing flavors
  opening: string // new flavors: opening stock
}

let counter = 0
export const newRowKey = () => `row-${++counter}`

export function emptyUnitRows(): UnitRow[] {
  return [{ key: newRowKey(), unit_id: 0, factor: '1', price: '' }]
}

export function emptyFlavorRows(): FlavorRow[] {
  return [{ key: newRowKey(), name: 'Regular', barcode: '', opening: '' }]
}

export function rowsFromSetup(setup: SellingSetup): { units: UnitRow[]; flavors: FlavorRow[] } {
  return {
    units: setup.units.length
      ? setup.units.map((u) => ({
          key: newRowKey(),
          unit_id: u.unit_id,
          factor: String(u.factor),
          price: u.price_usd == null ? '' : String(Number(u.price_usd)),
        }))
      : emptyUnitRows(),
    flavors: setup.variants.length
      ? setup.variants.map((v) => ({
          key: newRowKey(),
          id: v.id,
          name: v.name,
          barcode: v.barcode ?? '',
          stock_base: v.stock_base,
          opening: '',
        }))
      : emptyFlavorRows(),
  }
}

// Check the rows and build the request, or return an error message
export function buildSetup(
  baseUnitId: number,
  units: UnitRow[],
  flavors: FlavorRow[]
): { setup: SellingSetup } | { error: string } {
  const outUnits: SellingSetup['units'] = []

  for (const [index, row] of units.entries()) {
    const isBase = index === 0
    const unitId = isBase ? baseUnitId : row.unit_id
    const factor = isBase ? 1 : Number(row.factor)
    const price = Number(row.price)

    if (!unitId) return { error: isBase ? 'Select a base unit first.' : 'Choose a unit for every bigger unit row.' }
    if (!isBase && (!Number.isInteger(factor) || factor < 2))
      return { error: 'A bigger unit must contain 2 or more base units.' }
    if (row.price.trim() === '' || !Number.isFinite(price) || price < 0)
      return { error: isBase ? 'Enter the selling price for the base unit.' : 'Enter a price for every unit.' }

    outUnits.push({ unit_id: unitId, factor, price_usd: Math.round(price * 10000) / 10000 })
  }

  if (new Set(outUnits.map((u) => u.unit_id)).size !== outUnits.length)
    return { error: 'Each unit can only be added once.' }
  if (new Set(outUnits.map((u) => u.factor)).size !== outUnits.length)
    return { error: 'Two units cannot contain the same number of base units.' }

  const outFlavors: SellingSetup['variants'] = []
  for (const row of flavors) {
    const name = row.name.trim()
    if (!name) return { error: 'Every flavor needs a name (use "Regular" if there is only one).' }
    const opening = row.opening.trim() === '' ? 0 : Number(row.opening)
    if (!Number.isInteger(opening) || opening < 0) return { error: 'Opening stock must be a whole number, 0 or more.' }
    outFlavors.push({
      id: row.id,
      name,
      barcode: row.barcode.trim() || null,
      ...(row.id ? {} : { opening_stock: opening }),
    })
  }
  if (!outFlavors.length) return { error: 'Add at least one flavor.' }
  if (new Set(outFlavors.map((f) => f.name.toLowerCase())).size !== outFlavors.length)
    return { error: 'Flavor names must be different.' }
  const codes = outFlavors.map((f) => f.barcode).filter(Boolean)
  if (new Set(codes).size !== codes.length) return { error: 'Two flavors cannot have the same barcode.' }

  return { setup: { units: outUnits, variants: outFlavors } }
}
