import api from './api'
import type { Permission, Role, StaffUser, UserCreate, UserUpdate } from '../types/user'

export const BUILT_IN_ROLES = ['admin', 'manager', 'cashier']

export const userService = {
  list: async (): Promise<StaffUser[]> => (await api.get<StaffUser[]>('/users/with-stats')).data,
  create: async (data: UserCreate): Promise<void> => {
    await api.post('/users/', data)
  },
  update: async (id: number, data: UserUpdate): Promise<void> => {
    await api.put(`/users/${id}`, data)
  },
  resetPassword: async (id: number, password: string): Promise<void> => {
    await api.post(`/users/${id}/password`, { password })
  },

  roles: async (): Promise<Role[]> => (await api.get<Role[]>('/roles/')).data,
  createRole: async (name: string): Promise<void> => {
    await api.post('/roles/', { name })
  },
  renameRole: async (id: number, name: string): Promise<void> => {
    await api.put(`/roles/${id}`, { name })
  },
  deleteRole: async (id: number): Promise<void> => {
    await api.delete(`/roles/${id}`)
  },

  // Permissions (admins only)
  permissions: async (): Promise<Permission[]> => (await api.get<Permission[]>('/roles/permissions')).data,
  /** null = back to the role's starting permissions */
  setRolePermissions: async (id: number, permissions: string[] | null): Promise<void> => {
    await api.put(`/roles/${id}/permissions`, { permissions })
  },
  /** null = same as the user's role */
  setUserPermissions: async (id: number, permissions: string[] | null): Promise<void> => {
    await api.put(`/users/${id}/permissions`, { permissions })
  },
}
