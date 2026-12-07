export interface Supplier {
  id: number
  name: string
  phone: string | null
  address: string | null
}

export interface SupplierInput {
  name: string
  phone: string | null
  address: string | null
}

// GET /suppliers/with-stats
export interface SupplierWithStats extends Supplier {
  purchase_count: number
  total_usd: string
  last_purchase_at: string | null
}
