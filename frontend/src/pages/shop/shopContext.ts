import { useOutletContext } from 'react-router-dom'

import type { ShopInfo, ShopProduct } from '../../types/shop'

// Shared by the shop pages; provided by ShopLayout
export interface ShopContext {
  info: ShopInfo | null
  catalog: ShopProduct[] | null
  catalogError: string
  reloadCatalog: () => Promise<void>
}

export function useShopContext() {
  return useOutletContext<ShopContext>()
}
