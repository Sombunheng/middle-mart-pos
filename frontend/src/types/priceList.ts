// GET /price-list/ — every product with its flavors, units and prices
export interface PriceListUnit {
  product_unit_id: number
  unit_id: number
  name_en: string
  name_km: string
  level: number
  factor: number
}

export interface PriceListGroup {
  id: number
  name: string
  prices: Record<string, string> // product_unit_id -> USD
}

export interface PriceListVariant {
  id: number
  name: string
  sku: string
  barcode: string | null
  is_active: boolean
  price_group_id: number | null
}

export interface PriceListProduct {
  id: number
  sku: string
  name_en: string
  name_km: string
  is_active: boolean
  cost_usd: string // per base unit
  category_id: number
  category_name: string | null
  main_price_group_id: number | null
  units: PriceListUnit[]
  price_groups: PriceListGroup[]
  variants: PriceListVariant[]
}
