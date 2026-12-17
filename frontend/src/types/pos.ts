// Data returned by GET /pos/catalog

export interface PosUnit {
  product_unit_id: number
  unit_id: number
  name_en: string
  name_km: string
  factor: number // how many base units (e.g. cans) are in this unit
  level: number
}

export interface PosVariant {
  id: number
  name: string // flavor, e.g. "Original", "Zero"
  sku: string
  barcode: string | null
  image_url: string | null
  price_group_id: number | null
  stock_base: number
}

export interface PosProduct {
  id: number
  sku: string
  name_en: string
  name_km: string
  category_id: number
  category_name: string | null
  category_name_km: string | null
  image_url: string | null
  units: PosUnit[]
  variants: PosVariant[]
  // prices[price_group_id][product_unit_id] = "0.5000"
  prices: Record<string, Record<string, string>>
}

// One line in the cart: one flavor, in one unit
export interface CartLine {
  key: string // `${variantId}-${productUnitId}`
  product: PosProduct
  variant: PosVariant
  unit: PosUnit
  qty: number
  unitPrice: number // price charged for one unit (may be a custom price)
  listPrice: number // price from the price group
}

export interface Shift {
  id: number
  cashier_id: number
  opened_at: string
  closed_at: string | null
  opening_cash_usd: string
  opening_cash_khr: string
}

export interface ExchangeRate {
  id: number
  usd_buy_rate: string | null // riel per $1, used to convert riel the customer pays
  usd_sell_rate: string | null // riel per $1, used to give change in riel
  effective_at: string
}

export interface Customer {
  id: number
  name: string
  phone: string | null
  address: string | null
  map_url: string | null // Google Maps link to the customer's home
  credit_limit_usd: string
  is_active: boolean
  has_online_account?: boolean // can sign in to the online shop
}

export type PaymentMethod = 'cash' | 'aba' | 'wing' | 'card'
export type Currency = 'USD' | 'KHR'

// small = 80mm receipt, big = A5 invoice
export type SaleType = 'small' | 'big'

export interface SalePaymentInput {
  currency: Currency
  amount: number
  method: PaymentMethod
}

export interface SaleCreateInput {
  shift_id: number
  sale_type: SaleType
  customer_id: number | null
  discount_usd: number
  change_currency: Currency
  payments: SalePaymentInput[]
  items: {
    variant_id: number
    product_unit_id: number
    qty: number
    unit_price_usd?: number // only sent when the cashier changed the price
  }[]
  online_order_id?: number // completing an order from the online shop
}

// Edit a sold invoice in place (same invoice number)
export interface SaleEditInput {
  shift_id: number
  customer_id: number | null
  sale_type: SaleType
  discount_usd: number
  change_currency: Currency
  payments: SalePaymentInput[] // extra money taken now
  items: SaleCreateInput['items']
  reason?: string
}

export interface SaleResult {
  id: number
  invoice_no: string
  sale_type: SaleType
  subtotal_usd: string
  discount_usd: string
  total_usd: string
  usd_buy_rate: string | null
  usd_sell_rate: string | null
  paid_usd: string
  debt_usd: string
  change_currency: Currency
  change_amount: string
  created_at: string
}
