import api from './api'

import type {
  Customer,
  ExchangeRate,
  PosProduct,
  SaleCreateInput,
  SaleEditInput,
  SaleResult,
  Shift,
} from '../types/pos'

export const posService = {
  getCatalog: async (): Promise<PosProduct[]> => {
    const response = await api.get<PosProduct[]>('/pos/catalog')
    return response.data
  },

  // Returns null when the cashier has no open shift
  getCurrentShift: async (): Promise<Shift | null> => {
    try {
      const response = await api.get<Shift>('/shifts/current')
      return response.data
    } catch (err: any) {
      if (err.response?.status === 404) return null
      throw err
    }
  },

  openShift: async (
    opening_cash_usd: number,
    opening_cash_khr: number
  ): Promise<Shift> => {
    const response = await api.post<Shift>('/shifts/open', {
      opening_cash_usd,
      opening_cash_khr,
    })
    return response.data
  },

  getLatestRate: async (): Promise<ExchangeRate> => {
    const response = await api.get<ExchangeRate>('/exchange-rates/latest')
    return response.data
  },

  getCustomers: async (): Promise<Customer[]> => {
    const response = await api.get<Customer[]>('/customers/')
    return response.data.filter((c) => c.is_active)
  },

  createSale: async (data: SaleCreateInput): Promise<SaleResult> => {
    const response = await api.post<SaleResult>('/sales/', data)
    return response.data
  },

  // Change a sold invoice; it keeps its number. change_amount in the result is
  // what to give back now.
  editSale: async (saleId: number, data: SaleEditInput): Promise<SaleResult> => {
    const response = await api.post<SaleResult>(`/sales/${saleId}/edit`, data)
    return response.data
  },
}
