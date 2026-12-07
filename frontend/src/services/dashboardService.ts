import api from './api'
import type { Dashboard, DashboardDays } from '../types/dashboard'

export const dashboardService = {
  get: async (days: DashboardDays): Promise<Dashboard> => {
    const response = await api.get<Dashboard>('/dashboard/', { params: { days } })
    return response.data
  },
}
