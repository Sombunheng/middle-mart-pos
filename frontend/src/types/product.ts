
export interface Product {
    id: number
    sku: string
    name_en: string
    name_km: string
    category_id: number
    base_unit_id: number
    cost_usd: number
    min_stock_base: number
    image_url: string | null
    is_active: boolean
    setup_issue: string | null // why the POS can't sell it yet; null = ready
  }
  
  export interface ProductCreate {
    sku: string
    name_en: string
    name_km: string
    category_id: number
    base_unit_id: number
    cost_usd: number
    min_stock_base: number
  }
  
  export interface ProductUpdate {
    sku?: string
    name_en?: string
    name_km?: string
    category_id?: number
    base_unit_id?: number
    cost_usd?: number
    min_stock_base?: number
    is_active?: boolean
  }
  
export interface ProductPage {
  items: Product[]
  total: number // rows matching the current search / filter
  page: number
  page_size: number
  total_all: number // whole catalog
  total_active: number
  total_inactive: number
}

export interface ProductSearchParams {
  page: number
  page_size: number
  q?: string
  status?: 'all' | 'active' | 'inactive'
  category_id?: number
}

// Selling setup: units with prices + flavors (GET/PUT /products/{id}/selling)
export interface SellingUnit {
  product_unit_id?: number
  unit_id: number
  factor: number // base units inside one of this unit
  price_usd: number | string | null
}

export interface SellingVariant {
  id?: number // empty = new flavor
  name: string
  sku?: string
  barcode: string | null
  stock_base?: number // current stock (existing flavors)
  opening_stock?: number // new flavors only
}

export interface SellingSetup {
  units: SellingUnit[]
  variants: SellingVariant[]
}

// GET /products/{id}/detail
export interface NamePair {
  id: number
  name_en: string
  name_km: string
}

export interface DetailUnit {
  product_unit_id: number
  unit: NamePair
  factor: number
  price_usd: string | null
  cost_usd: string
  profit_usd: string | null
  margin_percent: string | null
}

export interface DetailVariant {
  id: number
  name: string
  sku: string
  barcode: string | null
  image_url: string | null
  is_active: boolean
  stock_base: number
  min_stock_base: number
  low_stock: boolean
}

export interface SalesSummary {
  days: number
  invoices: number
  qty_base: number
  revenue_usd: string
}

export interface StockHistoryRow {
  id: number
  created_at: string
  variant_name: string
  type: 'purchase' | 'sale' | 'return' | 'adjustment'
  qty_base: number
  note: string | null
  user_name: string | null
}

export interface ProductDetail {
  product: Product
  category: NamePair | null
  base_unit: NamePair | null
  units: DetailUnit[]
  variants: DetailVariant[]
  total_stock_base: number
  sales_30_days: SalesSummary
  sales_all_time: SalesSummary
  stock_history: StockHistoryRow[]
}
