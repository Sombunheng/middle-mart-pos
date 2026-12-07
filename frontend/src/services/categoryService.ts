import api from './api'
import type { Category, CategoryInput, CategoryWithCounts } from '../types/category'

const CATEGORY_URL = '/categories/'

export const categoryService = {
  getAll: async (): Promise<Category[]> => {
    const response = await api.get<Category[]>(CATEGORY_URL)
    return response.data
  },

  // With how many products use each category
  getWithCounts: async (): Promise<CategoryWithCounts[]> => {
    const response = await api.get<CategoryWithCounts[]>(`${CATEGORY_URL}with-counts`)
    return response.data
  },

  create: async (data: CategoryInput): Promise<Category> => {
    const response = await api.post<Category>(CATEGORY_URL, data)
    return response.data
  },

  update: async (id: number, data: Partial<CategoryInput>): Promise<Category> => {
    const response = await api.put<Category>(`${CATEGORY_URL}${id}`, data)
    return response.data
  },

  remove: async (id: number): Promise<void> => {
    await api.delete(`${CATEGORY_URL}${id}`)
  },
}
