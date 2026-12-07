import api from './api'
import type { PriceListProduct } from '../types/priceList'

export const priceListService = {
  getAll: async (): Promise<PriceListProduct[]> => {
    const response = await api.get<PriceListProduct[]>('/price-list/')
    return response.data
  },

  // Set the price of one unit in a price group (creates or updates it)
  setGroupPrice: async (groupId: number, productUnitId: number, priceUsd: number): Promise<void> => {
    await api.post(`/price-groups/${groupId}/prices`, {
      product_unit_id: productUnitId,
      price_usd: priceUsd,
    })
  },
}
