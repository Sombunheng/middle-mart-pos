export interface Role {
  id: number
  name: string
  effective_permissions: string[]
}

export interface Permission {
  key: string
  label: string
  group: string
}

export interface StaffUser {
  id: number
  username: string
  full_name: string
  role_id: number
  role_name: string | null
  is_active: boolean
  created_at: string
  sales_count: number
  last_sale_at: string | null
  open_shift_id: number | null
  is_me: boolean
  custom_permissions: boolean
  effective_permissions: string[]
}

export interface UserCreate {
  username: string
  password: string
  full_name: string
  role_id: number
}

export interface UserUpdate {
  username?: string
  full_name?: string
  role_id?: number
  is_active?: boolean
}
