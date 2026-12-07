// A unit a product is sold/bought in, e.g. Can (factor 1), Case (factor 24)
export interface ProductUnit {
  id: number
  product_id: number
  unit_id: number
  level: number // 1 = base unit, 2, 3… = bigger packs
  factor: number // base units inside one of this unit
}

export interface ProductUnitCreate {
  product_id: number
  unit_id: number
  level: number
  factor: number
}

export interface ProductUnitUpdate {
  level?: number
  factor?: number
}

// Selling price in the product's main price group (null = no price yet)
export interface ProductUnitPrice {
  product_unit_id: number
  price_usd: string | number | null
}
