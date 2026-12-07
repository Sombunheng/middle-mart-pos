import api from './api'
import type { InventoryRow, MovementPage, MovementSearch } from '../types/inventory'

export const inventoryService = {
  getStock: async (): Promise<InventoryRow[]> => {
    const response = await api.get<InventoryRow[]>('/inventory/')
    return response.data
  },

  getMovements: async (params: MovementSearch): Promise<MovementPage> => {
    const response = await api.get<MovementPage>('/inventory/movements', {
      params: {
        ...params,
        q: params.q || undefined,
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
      },
    })
    return response.data
  },

  // Add (positive) or remove (negative) stock, in base units
  adjust: async (variantId: number, qtyBase: number, note: string): Promise<void> => {
    await api.post('/stock-movements/adjustment', {
      variant_id: variantId,
      qty_base: qtyBase,
      note,
    })
  },
}
