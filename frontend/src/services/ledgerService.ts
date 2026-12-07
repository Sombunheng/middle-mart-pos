import api from './api'
import type { BalanceFilter, BalancesResult, RepaymentInput, Statement } from '../types/ledger'

export const ledgerService = {
  balances: async (status: BalanceFilter, q: string): Promise<BalancesResult> => {
    const response = await api.get<BalancesResult>('/customer-ledger/balances', {
      params: { status, q: q || undefined },
    })
    return response.data
  },

  statement: async (customerId: number): Promise<Statement> => {
    const response = await api.get<Statement>(`/customer-ledger/customer/${customerId}/statement`)
    return response.data
  },

  // Customer pays back debt (payment + ledger entry, saved together)
  repay: async (data: RepaymentInput): Promise<{ amount_usd: string; balance_usd: string }> => {
    const response = await api.post('/customer-ledger/repayment', data)
    return response.data
  },

  // Admin / manager: + adds debt, - removes debt
  adjust: async (customerId: number, amountUsd: number, note: string): Promise<{ balance_usd: string }> => {
    const response = await api.post('/customer-ledger/adjustment', {
      customer_id: customerId,
      amount_usd: amountUsd,
      note,
    })
    return response.data
  },
}
