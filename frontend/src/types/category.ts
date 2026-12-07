export interface Category {
  id: number
  name_en: string
  name_km: string
}

export interface CategoryInput {
  name_en: string
  name_km: string
}

// GET /categories/with-counts
export interface CategoryWithCounts extends Category {
  product_count: number
  active_product_count: number
}
