export interface SalesReport {
  start: string
  end: string
  summary: {
    revenue_usd: string
    invoices: number
    avg_sale_usd: string
    subtotal_usd: string
    discount_usd: string
    cost_usd: string
    profit_usd: string
    credit_given_usd: string
    debt_repaid_usd: string
    voided: { count: number; total_usd: string }
    refunded: { count: number; total_usd: string }
  }
  by_day: { date: string; invoices: number; revenue_usd: string; profit_usd: string }[]
  payments: { method: string; currency: 'USD' | 'KHR'; count: number; amount: string; amount_usd: string }[]
  by_cashier: { cashier_id: number; name: string; invoices: number; revenue_usd: string }[]
  by_category: { category_id: number; name_en: string; qty_base: number; revenue_usd: string; profit_usd: string }[]
}

export interface ProductReportItem {
  product_id: number
  sku: string
  name_en: string
  name_km: string
  category: string | null
  invoices: number
  qty_base: number
  revenue_usd: string
  cost_usd: string
  profit_usd: string
  margin_pct: string | null
}

export interface ProductsReport {
  start: string
  end: string
  items: ProductReportItem[]
}

export type StockStatus = 'ok' | 'low' | 'out'

export interface StockReportItem {
  variant_id: number
  variant_name: string
  sku: string
  product_id: number
  product_name_en: string
  category: string | null
  stock_base: number
  min_stock_base: number
  cost_usd: string
  value_usd: string
  status: StockStatus
}

export interface StockReport {
  summary: { flavors: number; value_usd: string; ok_count: number; low_count: number; out_count: number }
  items: StockReportItem[]
}

export interface DebtReportItem {
  customer_id: number
  name: string
  phone: string | null
  credit_limit_usd: string
  balance_usd: string
  over_limit: boolean
  last_credit_at: string | null
  last_repayment_at: string | null
}

export interface DebtsReport {
  summary: { customers: number; total_usd: string; over_limit: number }
  items: DebtReportItem[]
}
