// GET /inventory/ — one row per flavor
export interface InventoryUnit {
  name_en: string
  name_km: string
  factor: number // base units inside one
}

export interface InventoryRow {
  variant_id: number
  variant_name: string
  variant_sku: string
  barcode: string | null
  variant_active: boolean
  product_id: number
  product_name_en: string
  product_name_km: string
  product_sku: string
  product_active: boolean
  category_id: number
  category_name: string | null
  base_unit: string | null
  units: InventoryUnit[] // by level, smallest first
  cost_usd: string // per base unit
  stock_base: number
  min_stock_base: number
  last_movement_at: string | null
}

export type MovementType = 'purchase' | 'sale' | 'return' | 'adjustment'

export interface Movement {
  id: number
  created_at: string
  type: MovementType
  qty_base: number
  note: string | null
  ref_table: string | null
  ref_id: number | null
  variant_id: number
  variant_name: string
  product_id: number
  product_name_en: string
  user_name: string | null
}

export interface MovementPage {
  total: number
  page: number
  page_size: number
  items: Movement[]
}

export interface MovementSearch {
  page: number
  page_size: number
  variant_id?: number
  type?: MovementType
  q?: string
  date_from?: string
  date_to?: string
}
