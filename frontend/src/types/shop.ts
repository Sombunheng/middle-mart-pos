// Online shop (customer side) and online orders (staff side)

export interface ShopInfo {
  name_en: string
  name_km: string
  address: string
  phone: string
  telegram_url: string | null // where customers ask for an account
}

export interface ShopUnit {
  product_unit_id: number
  name_en: string
  name_km: string
  factor: number
}

export interface ShopVariant {
  id: number
  name: string
  image_url: string | null
  in_stock: boolean
  // prices[product_unit_id] = "0.5000"
  prices: Record<string, string>
}

export interface ShopProduct {
  id: number
  name_en: string
  name_km: string
  image_url: string | null
  category_id: number
  category_name: string | null
  category_name_km: string | null
  units: ShopUnit[]
  variants: ShopVariant[]
}

export interface ShopCustomer {
  id: number
  name: string
  phone: string | null
  last_address: string | null
  last_map_url: string | null
}

export interface ShopSession {
  access_token: string
  token_type: string
  customer: ShopCustomer
}

export type OrderStatus = 'pending' | 'confirmed' | 'ready' | 'completed' | 'cancelled'
export type Fulfillment = 'delivery' | 'pickup'

export interface OrderItem {
  id: number
  variant_id: number
  product_unit_id: number
  product_id: number
  product_name_en: string
  product_name_km: string
  variant_name: string
  unit_name_en: string
  unit_name_km: string
  image_url: string | null
  qty: number
  unit_price_usd: string
  line_total_usd: string
}

export interface OnlineOrder {
  id: number
  order_no: string
  status: OrderStatus
  fulfillment: Fulfillment
  contact_name: string
  phone: string
  address: string | null
  map_url: string | null
  note: string | null
  subtotal_usd: string
  final_total_usd: string | null
  cancel_reason: string | null
  created_at: string
  updated_at: string
  items: OrderItem[]
}

// Staff view adds these
export interface StaffOnlineOrder extends OnlineOrder {
  customer_id: number
  customer_name: string | null
  sale_id: number | null
  invoice_no: string | null
}

export interface OrderInput {
  fulfillment: Fulfillment
  contact_name: string
  phone: string
  address: string | null
  map_url: string | null
  note: string | null
  items: { variant_id: number; product_unit_id: number; qty: number }[]
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Waiting for the shop',
  confirmed: 'Confirmed',
  ready: 'Ready / on the way',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const ORDER_STATUS_BADGE: Record<OrderStatus, string> = {
  pending: 'bg-amber-50 text-amber-700',
  confirmed: 'bg-blue-50 text-blue-700',
  ready: 'bg-violet-50 text-violet-700',
  completed: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-600',
}
