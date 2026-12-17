export interface ShopSettings {
  name_en: string
  name_km: string
  address: string
  phone: string
  receipt_footer: string | null
  big_invoice_min_usd: string
  telegram_url: string | null
  // Admin switch: sell items even when stock is 0 (stock may go negative)
  allow_negative_stock: boolean
  updated_at?: string
}

export interface ShopSettingsInput {
  name_en: string
  name_km: string
  address: string
  phone: string
  receipt_footer: string | null
  big_invoice_min_usd: number
  telegram_url: string | null
}
