import api from './api'
import type { Unit, UnitInput } from '../types/unit'

const UNIT_URL = '/units/'

export const unitService = {
  getAll: async (): Promise<Unit[]> => {
    const response = await api.get<Unit[]>(UNIT_URL)
    return response.data
  },

  create: async (data: UnitInput): Promise<Unit> => {
    const response = await api.post<Unit>(UNIT_URL, data)
    return response.data
  },

  update: async (id: number, data: Partial<UnitInput>): Promise<Unit> => {
    const response = await api.put<Unit>(`${UNIT_URL}${id}`, data)
    return response.data
  },

  remove: async (id: number): Promise<void> => {
    await api.delete(`${UNIT_URL}${id}`)
  },
}
