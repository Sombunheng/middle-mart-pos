export interface ShopSettings {
  name_en: string
  name_km: string
  address: string
  phone: string
  receipt_footer: string | null
  big_invoice_min_usd: string
  telegram_url: string | null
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
