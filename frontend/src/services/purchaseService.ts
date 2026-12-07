import api from './api'
import type { PurchaseDetail, PurchasePage, PurchaseSearch, ReceiveInput, ReceiveResult } from '../types/purchase'

export const purchaseService = {
  list: async (params: PurchaseSearch): Promise<PurchasePage> => {
    const response = await api.get<PurchasePage>('/purchases/list', {
      params: {
        ...params,
        q: params.q || undefined,
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
      },
    })
    return response.data
  },

  detail: async (id: number): Promise<PurchaseDetail> => {
    const response = await api.get<PurchaseDetail>(`/purchases/${id}/detail`)
    return response.data
  },

  // Save purchase + lines and add the stock, in one step
  receive: async (data: ReceiveInput): Promise<ReceiveResult> => {
    const response = await api.post<ReceiveResult>('/purchases/receive', data)
    return response.data
  },

  // Remove a purchase entered by mistake and take its stock back out
  undo: async (id: number): Promise<void> => {
    await api.delete(`/purchases/${id}`)
  },
}
