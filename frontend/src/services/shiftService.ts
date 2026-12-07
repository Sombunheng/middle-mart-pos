import api from './api'
import type { ShiftPage, ShiftSummary } from '../types/shift'

export const shiftService = {
  history: async (params: {
    page: number
    page_size: number
    cashier_id?: number
    open_only?: boolean
    date_from?: string
    date_to?: string
  }): Promise<ShiftPage> => {
    const response = await api.get<ShiftPage>('/shifts/history', {
      params: {
        ...params,
        open_only: params.open_only || undefined,
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
      },
    })
    return response.data
  },

  summary: async (id: number): Promise<ShiftSummary> => {
    const response = await api.get<ShiftSummary>(`/shifts/${id}/summary`)
    return response.data
  },

  close: async (id: number, closingUsd: number, closingKhr: number): Promise<void> => {
    await api.post(`/shifts/${id}/close`, {
      closing_cash_usd: closingUsd,
      closing_cash_khr: closingKhr,
    })
  },
}
