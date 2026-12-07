import api from './api'
import type { DebtsReport, ProductsReport, SalesReport, StockReport } from '../types/report'

export const reportService = {
  sales: async (start: string, end: string): Promise<SalesReport> => {
    const response = await api.get<SalesReport>('/reports/sales', { params: { start, end } })
    return response.data
  },

  products: async (start: string, end: string): Promise<ProductsReport> => {
    const response = await api.get<ProductsReport>('/reports/products', { params: { start, end } })
    return response.data
  },

  stock: async (): Promise<StockReport> => {
    const response = await api.get<StockReport>('/reports/stock')
    return response.data
  },

  debts: async (): Promise<DebtsReport> => {
    const response = await api.get<DebtsReport>('/reports/debts')
    return response.data
  },
}
