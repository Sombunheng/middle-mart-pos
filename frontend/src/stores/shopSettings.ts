import { create } from 'zustand'

import { SHOP, BIG_INVOICE_MIN_USD } from '../config/shop'
import { settingsService } from '../services/settingsService'
import type { ShopSettings } from '../types/settings'

// Used until the saved settings arrive (or if they can't be loaded)
const DEFAULTS: ShopSettings = {
  ...SHOP,
  receipt_footer: null,
  big_invoice_min_usd: String(BIG_INVOICE_MIN_USD),
  telegram_url: null,
  allow_negative_stock: false,
}

interface ShopSettingsState {
  settings: ShopSettings
  loaded: boolean
  load: () => Promise<void>
  set: (settings: ShopSettings) => void
}

export const useShopSettings = create<ShopSettingsState>((set) => ({
  settings: DEFAULTS,
  loaded: false,
  load: async () => {
    try {
      set({ settings: await settingsService.get(), loaded: true })
    } catch {
      // Keep the defaults; receipts still print.
    }
  },
  set: (settings) => set({ settings, loaded: true }),
}))

// Shorthand for components that only need the values
export function useShop(): ShopSettings {
  return useShopSettings((s) => s.settings)
}
