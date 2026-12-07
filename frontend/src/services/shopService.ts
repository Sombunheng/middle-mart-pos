// Online shop API for customers. Uses its own token (customer_token), never
// the staff token, so a customer session and a staff session don't mix.
import axios from 'axios'

import { API_BASE_URL } from './api'
import type { OnlineOrder, OrderInput, ShopCustomer, ShopInfo, ShopProduct, ShopSession } from '../types/shop'

export const CUSTOMER_TOKEN_KEY = 'customer_token'

const shopApi = axios.create({ baseURL: API_BASE_URL, headers: { 'Content-Type': 'application/json' } })

shopApi.interceptors.request.use((config) => {
  const token = localStorage.getItem(CUSTOMER_TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const shopService = {
  info: async (): Promise<ShopInfo> => (await shopApi.get<ShopInfo>('/shop/info')).data,
  catalog: async (): Promise<ShopProduct[]> => (await shopApi.get<ShopProduct[]>('/shop/catalog')).data,

  login: async (phone: string, password: string): Promise<ShopSession> =>
    (await shopApi.post<ShopSession>('/shop/auth/login', { phone, password })).data,
  me: async (): Promise<ShopCustomer> => (await shopApi.get<ShopCustomer>('/shop/me')).data,

  placeOrder: async (data: OrderInput): Promise<OnlineOrder> =>
    (await shopApi.post<OnlineOrder>('/shop/orders', data)).data,
  myOrders: async (): Promise<OnlineOrder[]> => (await shopApi.get<OnlineOrder[]>('/shop/orders')).data,
  cancel: async (id: number): Promise<OnlineOrder> =>
    (await shopApi.post<OnlineOrder>(`/shop/orders/${id}/cancel`)).data,
}
