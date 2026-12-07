import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { CUSTOMER_TOKEN_KEY } from '../services/shopService'
import type { ShopCustomer, ShopSession } from '../types/shop'

// ---------------- Cart (kept in the browser) ----------------

export interface ShopCartLine {
  variant_id: number
  product_unit_id: number
  qty: number
}

interface CartState {
  lines: ShopCartLine[]
  add: (line: ShopCartLine) => void
  setQty: (variant_id: number, product_unit_id: number, qty: number) => void
  clear: () => void
}

const same = (a: ShopCartLine, variant_id: number, product_unit_id: number) =>
  a.variant_id === variant_id && a.product_unit_id === product_unit_id

export const useShopCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (line) =>
        set((s) => {
          const existing = s.lines.find((l) => same(l, line.variant_id, line.product_unit_id))
          if (!existing) return { lines: [...s.lines, line] }
          return {
            lines: s.lines.map((l) =>
              same(l, line.variant_id, line.product_unit_id) ? { ...l, qty: Math.min(999, l.qty + line.qty) } : l
            ),
          }
        }),
      setQty: (variant_id, product_unit_id, qty) =>
        set((s) => ({
          lines:
            qty <= 0
              ? s.lines.filter((l) => !same(l, variant_id, product_unit_id))
              : s.lines.map((l) => (same(l, variant_id, product_unit_id) ? { ...l, qty: Math.min(999, qty) } : l)),
        })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'shop_cart' }
  )
)

// ---------------- Signed-in customer ----------------

interface CustomerState {
  customer: ShopCustomer | null
  signIn: (session: ShopSession) => void
  update: (customer: ShopCustomer) => void
  signOut: () => void
}

export const useShopCustomer = create<CustomerState>()(
  persist(
    (set) => ({
      customer: null,
      signIn: (session) => {
        localStorage.setItem(CUSTOMER_TOKEN_KEY, session.access_token)
        set({ customer: session.customer })
      },
      update: (customer) => set({ customer }),
      signOut: () => {
        localStorage.removeItem(CUSTOMER_TOKEN_KEY)
        set({ customer: null })
      },
    }),
    { name: 'shop_customer' }
  )
)
