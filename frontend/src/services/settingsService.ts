import api from './api'
import type { ExchangeRate } from '../types/pos'
import type { ShopSettings, ShopSettingsInput } from '../types/settings'

export const settingsService = {
  get: async (): Promise<ShopSettings> => {
    const response = await api.get<ShopSettings>('/settings/')
    return response.data
  },

  update: async (data: ShopSettingsInput): Promise<ShopSettings> => {
    const response = await api.put<ShopSettings>('/settings/', data)
    return response.data
  },

  // Admins only: allow or block selling items that are out of stock
  setAllowNegativeStock: async (allow: boolean): Promise<ShopSettings> => {
    const response = await api.put<ShopSettings>('/settings/stock', { allow_negative_stock: allow })
    return response.data
  },

  // Newest first
  getRates: async (): Promise<ExchangeRate[]> => {
    const response = await api.get<ExchangeRate[]>('/exchange-rates/')
    return response.data
  },

  addRate: async (usd_buy_rate: number, usd_sell_rate: number): Promise<ExchangeRate> => {
    const response = await api.post<ExchangeRate>('/exchange-rates/', { usd_buy_rate, usd_sell_rate })
    return response.data
  },
}
