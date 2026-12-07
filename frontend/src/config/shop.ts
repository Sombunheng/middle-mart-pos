// Fallback shop details, used only until the saved ones load.
// Change the real values on the Settings page.

export const SHOP = {
  name_en: 'MIDDLE MART',
  name_km: 'មីឌល ម៉ាត',
  address: 'Your shop address, Phnom Penh',
  phone: '012 345 678',
}

// Fallback for the big-invoice amount; the real value is on the Settings page.
// Sales at or above this amount (USD) default to the big A5 invoice.
// The cashier can still switch the invoice type on the payment screen.
export const BIG_INVOICE_MIN_USD = 50
