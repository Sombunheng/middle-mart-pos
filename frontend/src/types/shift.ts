export interface DrawerCash {
  opening: string
  cash_in: string // cash payments taken in this currency
  change_out: string // change given back in this currency
  expected: string // what should be in the drawer
  counted: string | null // what was counted at close
  difference: string | null // counted - expected (+ over, - short)
}

export interface ShiftSummary {
  id: number
  cashier_id: number
  cashier_name: string | null
  opened_at: string
  closed_at: string | null
  is_open: boolean
  sales_count: number
  voided_count: number
  sales_total_usd: string
  credit_usd: string
  repayments_usd: string
  by_method_usd: Record<string, string> // cash / aba / wing / card, in USD
  cash: { USD: DrawerCash; KHR: DrawerCash }
}

export interface ShiftPage {
  total: number
  open_count: number
  page: number
  page_size: number
  can_see_all: boolean // admin / manager
  items: ShiftSummary[]
}
