// Money helpers. These mirror the rounding used by the backend so the
// preview the cashier sees matches what gets saved. The backend is still
// the final authority on every amount.

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function formatUsd(value: number | string): string {
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatKhr(value: number | string): string {
  return `${Math.round(Number(value)).toLocaleString('en-US')}៛`
}

// Price of one flavor in one unit, or null when no price is set
export function priceFor(
  prices: Record<string, Record<string, string>>,
  priceGroupId: number | null,
  productUnitId: number
): number | null {
  if (priceGroupId == null) return null
  const value = prices[String(priceGroupId)]?.[String(productUnitId)]
  return value == null ? null : Number(value)
}

// Total in riel for a USD amount, rounded up to the nearest 100 riel
export function khrTotal(usd: number, rate: number): number {
  return Math.ceil((usd * rate) / 100) * 100
}
