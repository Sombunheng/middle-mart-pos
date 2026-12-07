export type PayMethod = 'cash' | 'aba' | 'wing' | 'card'

export interface PaymentRow {
  id: number
  created_at: string
  kind: 'sale' | 'repayment'
  sale_id: number | null
  invoice_no: string | null
  sale_status: string | null
  customer_id: number | null
  customer_name: string | null
  method: PayMethod
  currency: 'USD' | 'KHR'
  amount: string // in its own currency
  exchange_rate: string
  amount_usd: string
  cashier_name: string | null
}

export interface PaymentDay {
  date: string
  total_usd: string
  cash?: string
  aba?: string
  wing?: string
  card?: string
}

export interface PaymentPage {
  total: number
  page: number
  page_size: number
  summary: {
    total_usd: string
    by_method: { method: PayMethod; amount_usd: string; count: number }[]
    cash_by_currency: { USD?: string; KHR?: string }
    by_day: PaymentDay[] // newest first, up to 31 days
  }
  items: PaymentRow[]
}

export interface PaymentSearch {
  page: number
  page_size: number
  method?: PayMethod
  currency?: 'USD' | 'KHR'
  kind?: 'sale' | 'repayment'
  cashier_id?: number
  q?: string
  include_voided?: boolean
  date_from?: string
  date_to?: string
}
