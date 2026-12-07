import api from './api'
import type { SaleDetail, SalePage, SaleSearch, SaleStatus } from '../types/saleHistory'

export const saleHistoryService = {
  list: async (params: SaleSearch): Promise<SalePage> => {
    const response = await api.get<SalePage>('/sales/history', {
      params: {
        ...params,
        q: params.q || undefined,
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
        credit_only: params.credit_only || undefined,
      },
    })
    return response.data
  },

  cashiers: async (): Promise<{ id: number; name: string }[]> => {
    const response = await api.get<{ id: number; name: string }[]>('/sales/cashiers')
    return response.data
  },

  detail: async (id: number): Promise<SaleDetail> => {
    const response = await api.get<SaleDetail>(`/sales/${id}/detail`)
    return response.data
  },

  // Admin / manager: stock goes back and the sale's credit is cancelled
  void: async (id: number, status: Exclude<SaleStatus, 'completed'>, reason: string): Promise<void> => {
    await api.post(`/sales/${id}/void`, { status, reason })
  },
}
