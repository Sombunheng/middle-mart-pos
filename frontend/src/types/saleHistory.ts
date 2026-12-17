export type SaleStatus = 'completed' | 'voided' | 'refunded'

export interface SaleRow {
  id: number
  invoice_no: string
  created_at: string
  sale_type: 'small' | 'big'
  status: SaleStatus
  customer_id: number | null
  customer_name: string | null
  cashier_name: string | null
  lines: number
  edits: number // how many times the invoice was edited
  total_usd: string
  paid_usd: string
  debt_usd: string
}

export interface SalePage {
  total: number
  page: number
  page_size: number
  summary: { completed: number; total_usd: string; credit_usd: string } // completed sales only
  items: SaleRow[]
}

export interface SaleSearch {
  page: number
  page_size: number
  q?: string
  status?: SaleStatus
  cashier_id?: number
  customer_id?: number
  credit_only?: boolean
  date_from?: string
  date_to?: string
}

export interface SaleDetail {
  sale: {
    id: number
    invoice_no: string
    sale_type: 'small' | 'big'
    status: SaleStatus
    subtotal_usd: string
    discount_usd: string
    total_usd: string
    usd_buy_rate: string | null
    usd_sell_rate: string | null
    paid_usd: string
    debt_usd: string
    change_currency: 'USD' | 'KHR'
    change_amount: string
    created_at: string
  }
  cashier_name: string
  customer: {
    id: number
    name: string
    phone: string | null
    address: string | null
    map_url: string | null
    credit_limit_usd: string
    is_active: boolean
  } | null
  items: {
    id: number
    product_id: number
    product_name_en: string
    product_name_km: string
    variant_id: number
    variant_name: string
    unit_id: number
    unit_name_en: string
    unit_name_km: string
    qty: number
    factor: number
    unit_price_usd: string
    discount_usd: string
    line_total_usd: string
  }[]
  payments: { id: number; method: string; currency: 'USD' | 'KHR'; amount: string; amount_usd: string }[]
  ledger: { id: number; type: string; amount_usd: string; note: string | null; created_at: string }[]
  // Changes made after the sale, newest first
  edits: SaleEditRecord[]
}

export interface SaleEditRecord {
  id: number
  edited_at: string
  edited_by: string
  reason: string | null
  old_total_usd: string
  new_total_usd: string
  old_debt_usd: string
  new_debt_usd: string
  old_items: string // one line per item, as it was before this edit
  change_currency: 'USD' | 'KHR'
  change_amount: string // given back during this edit
}
