import api from './api'
import type {
  ProductUnit,
  ProductUnitCreate,
  ProductUnitPrice,
  ProductUnitUpdate,
} from '../types/productUnit'

const PRODUCT_UNIT_URL = '/product-units/'

export const productUnitService = {
  getAll: async (): Promise<ProductUnit[]> => {
    const response = await api.get<ProductUnit[]>(PRODUCT_UNIT_URL)
    return response.data
  },

  getByProduct: async (productId: number): Promise<ProductUnit[]> => {
    const response = await api.get<ProductUnit[]>(`${PRODUCT_UNIT_URL}product/${productId}`)
    return response.data
  },

  create: async (data: ProductUnitCreate): Promise<ProductUnit> => {
    const response = await api.post<ProductUnit>(PRODUCT_UNIT_URL, data)
    return response.data
  },

  update: async (id: number, data: ProductUnitUpdate): Promise<ProductUnit> => {
    const response = await api.put<ProductUnit>(`${PRODUCT_UNIT_URL}${id}`, data)
    return response.data
  },

  // Selling prices of every product unit
  getPrices: async (): Promise<ProductUnitPrice[]> => {
    const response = await api.get<ProductUnitPrice[]>(`${PRODUCT_UNIT_URL}prices`)
    return response.data
  },

  // Set a selling price, or clear it with null
  setPrice: async (id: number, priceUsd: number | null): Promise<ProductUnitPrice> => {
    const response = await api.put<ProductUnitPrice>(`${PRODUCT_UNIT_URL}${id}/price`, {
      price_usd: priceUsd,
    })
    return response.data
  },

  remove: async (id: number): Promise<void> => {
    await api.delete(`${PRODUCT_UNIT_URL}${id}`)
  },
}
