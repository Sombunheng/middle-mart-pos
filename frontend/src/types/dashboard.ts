// GET /dashboard/?days=7|30|90 (money values are strings, in USD)
export type DashboardDays = 7 | 30 | 90

export interface Totals {
  revenue_usd: string
  invoices: number
  avg_sale_usd: string
  profit_usd: string // estimate, at current cost prices
}

export interface TotalsWithPrevious extends Totals {
  previous: Totals
}

export interface DayPoint {
  date: string // YYYY-MM-DD
  revenue_usd: string
  invoices: number
  profit_usd: string
}

export interface Dashboard {
  days: DashboardDays
  today: TotalsWithPrevious
  period: TotalsWithPrevious
  sales_by_day: DayPoint[]
  payment_methods: { method: string; amount_usd: string; count: number }[]
  top_products: { product_id: number; name_en: string; name_km: string; qty_base: number; revenue_usd: string }[]
  top_categories: { category_id: number; name_en: string; revenue_usd: string }[]
  recent_sales: {
    id: number
    invoice_no: string
    created_at: string
    customer_name: string | null
    cashier_name: string | null
    total_usd: string
    debt_usd: string
    status: 'completed' | 'voided' | 'refunded'
  }[]
  stock: {
    low_count: number
    out_count: number
    items: {
      variant_id: number
      variant_name: string
      product_id: number
      product_name_en: string
      stock_base: number
      min_stock_base: number
    }[]
  }
  debt: { total_usd: string; customers: number }
  open_shifts: number
}
