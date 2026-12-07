import api from './api'
import type { Supplier, SupplierInput, SupplierWithStats } from '../types/supplier'

const SUPPLIER_URL = '/suppliers/'

export const supplierService = {
  getAll: async (): Promise<Supplier[]> => {
    const response = await api.get<Supplier[]>(SUPPLIER_URL)
    return response.data
  },

  getWithStats: async (): Promise<SupplierWithStats[]> => {
    const response = await api.get<SupplierWithStats[]>(`${SUPPLIER_URL}with-stats`)
    return response.data
  },

  create: async (data: SupplierInput): Promise<Supplier> => {
    const response = await api.post<Supplier>(SUPPLIER_URL, data)
    return response.data
  },

  update: async (id: number, data: SupplierInput): Promise<Supplier> => {
    const response = await api.put<Supplier>(`${SUPPLIER_URL}${id}`, data)
    return response.data
  },

  remove: async (id: number): Promise<void> => {
    await api.delete(`${SUPPLIER_URL}${id}`)
  },
}
