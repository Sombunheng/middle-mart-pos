import type { CartLine, Customer, SaleResult } from '../../../types/pos'

export interface ReceiptData {
  sale: SaleResult
  lines: CartLine[]
  cashierName: string
  customer: Customer | null
}
