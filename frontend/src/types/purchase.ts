export interface PurchaseListItem {
  id: number
  created_at: string
  supplier_id: number
  supplier_name: string
  created_by_name: string | null
  total_usd: string
  lines: number
}

export interface PurchasePage {
  total: number
  total_usd: string // sum over all matching purchases
  page: number
  page_size: number
  items: PurchaseListItem[]
}

export interface PurchaseSearch {
  page: number
  page_size: number
  supplier_id?: number
  q?: string
  date_from?: string
  date_to?: string
}

export interface PurchaseDetail {
  id: number
  created_at: string
  supplier: { id: number; name: string; phone: string | null }
  created_by_name: string | null
  total_usd: string
  items: {
    id: number
    product_id: number
    product_name_en: string
    variant_id: number
    variant_name: string
    unit_name: string
    qty: number
    factor: number
    qty_base: number
    cost_usd: string // per unit bought
    line_total_usd: string
  }[]
}

export interface ReceiveItem {
  variant_id: number
  product_unit_id: number
  qty: number
  cost_usd: number // per unit bought
}

export interface ReceiveInput {
  supplier_id: number
  items: ReceiveItem[]
  note: string | null
  update_cost: boolean
}

export interface ReceiveResult {
  id: number
  total_usd: string
  lines: number
  updated_costs: { product_id: number; name_en: string; old_cost_usd: string; new_cost_usd: string }[]
}
