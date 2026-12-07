export type BalanceFilter = 'owing' | 'all' | 'over_limit' | 'credit'

export interface CustomerBalance {
  customer_id: number
  name: string
  phone: string | null
  is_active: boolean
  credit_limit_usd: string
  balance_usd: string // + = owes the shop, - = shop owes them
  last_activity_at: string | null
  last_repayment_at: string | null
}

export interface BalancesResult {
  items: CustomerBalance[]
  summary: {
    total_owed_usd: string
    customers_owing: number
    over_limit: number
    customers_in_credit: number
  }
}

export type LedgerType = 'credit_sale' | 'repayment' | 'adjustment'

export interface StatementEntry {
  id: number
  created_at: string
  type: LedgerType
  amount_usd: string
  balance_usd: string // running balance after this entry
  note: string | null
  sale_id: number | null
  invoice_no: string | null
  sale_status: string | null
  payment_method: string | null
  payment_currency: 'USD' | 'KHR' | null
  payment_amount: string | null
  user_name: string | null
}

export interface Statement {
  customer: {
    id: number
    name: string
    phone: string | null
    address: string | null
    is_active: boolean
    credit_limit_usd: string
  }
  balance_usd: string
  entries: StatementEntry[] // newest first
}

export interface RepaymentInput {
  customer_id: number
  currency: 'USD' | 'KHR'
  amount: number
  method: 'cash' | 'aba' | 'wing' | 'card'
  note: string | null
}
