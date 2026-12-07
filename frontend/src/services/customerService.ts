import api from './api'

import type {
  Customer,
  CustomerInput,
  CustomerPage,
  CustomerSearchParams,
} from '../types/customer'

const URL = '/customers/'

export const customerService = {
  // One page of customers, filtered on the server
  search: async (params: CustomerSearchParams): Promise<CustomerPage> => {
    const response = await api.get<CustomerPage>(`${URL}search`, {
      params: { ...params, q: params.q || undefined },
    })
    return response.data
  },

  create: async (data: CustomerInput): Promise<Customer> => {
    const response = await api.post<Customer>(URL, data)
    return response.data
  },

  update: async (id: number, data: CustomerInput): Promise<Customer> => {
    const response = await api.put<Customer>(`${URL}${id}`, data)
    return response.data
  },

  setActive: async (id: number, active: boolean): Promise<Customer> => {
    const response = await api.patch<Customer>(
      `${URL}${id}/${active ? 'activate' : 'deactivate'}`
    )
    return response.data
  },

  remove: async (id: number): Promise<void> => {
    await api.delete(`${URL}${id}`)
  },

  // Online shop login (admin / manager). Creates the account or resets the password.
  setOnlinePassword: async (id: number, password: string): Promise<Customer> => {
    const response = await api.put<Customer>(`${URL}${id}/online-password`, { password })
    return response.data
  },

  removeOnlineAccess: async (id: number): Promise<Customer> => {
    const response = await api.delete<Customer>(`${URL}${id}/online-password`)
    return response.data
  },
}

// Error text from an API error
export function apiError(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail[0]?.msg) {
    // Pydantic prefixes custom messages with "Value error, "
    return String(detail[0].msg).replace(/^Value error,\s*/i, '')
  }
  return fallback
}
