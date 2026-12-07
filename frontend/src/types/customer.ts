import type { Customer } from './pos'

export type { Customer }

export interface CustomerInput {
  name: string
  phone: string | null
  address: string | null
  map_url: string | null // Google Maps link or "lat, lng"
  credit_limit_usd: number
}

export interface CustomerPage {
  items: Customer[]
  total: number // rows matching the current search / filter
  page: number
  page_size: number
  total_all: number
  total_active: number
  total_inactive: number
  total_with_map: number
}

export interface CustomerSearchParams {
  page: number
  page_size: number
  q?: string
  status?: 'all' | 'active' | 'inactive'
}
