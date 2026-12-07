import api from './api'
import type { OrderStatus, StaffOnlineOrder } from '../types/shop'

export interface OnlineOrderPage {
  items: StaffOnlineOrder[]
  total: number
  page: number
  page_size: number
}

export const onlineOrderService = {
  counts: async (): Promise<Record<OrderStatus, number>> =>
    (await api.get<Record<OrderStatus, number>>('/online-orders/counts')).data,

  list: async (params: { status?: string; q?: string; page?: number; page_size?: number }): Promise<OnlineOrderPage> =>
    (await api.get<OnlineOrderPage>('/online-orders/', { params })).data,

  get: async (id: number): Promise<StaffOnlineOrder> => (await api.get<StaffOnlineOrder>(`/online-orders/${id}`)).data,

  setStatus: async (id: number, status: 'confirmed' | 'ready' | 'cancelled', reason?: string): Promise<StaffOnlineOrder> =>
    (await api.post<StaffOnlineOrder>(`/online-orders/${id}/status`, { status, reason })).data,
}
