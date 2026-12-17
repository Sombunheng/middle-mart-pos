// Permission keys come from the backend (app/core/permissions.py).

// Which permission is needed to open each page. Pages not listed here are
// open to every staff member (Settings) or handled by the page (Users).
export const PAGE_PERMISSION: Record<string, string> = {
  '/': 'dashboard.view',
  '/pos': 'pos.use',
  '/products': 'products.view',
  '/categories': 'products.view',
  '/units': 'products.view',
  '/product-units': 'products.view',
  '/price-list': 'products.view',
  '/inventory': 'inventory.view',
  '/purchases': 'purchases.view',
  '/suppliers': 'purchases.view',
  '/online-orders': 'online_orders.manage',
  '/customers': 'customers.view',
  '/customer-ledger': 'ledger.view',
  '/sales': 'sales.view',
  '/shifts': 'shifts.view',
  '/payments': 'payments.view',
  '/reports': 'reports.view',
  '/staff': 'staff.manage',
}

/** Permission needed for a path like "/products/12" (uses its first part). */
export function permissionForPath(path: string): string | undefined {
  if (path === '/' || path === '') return PAGE_PERMISSION['/']
  const first = '/' + path.split('/').filter(Boolean)[0]
  return PAGE_PERMISSION[first]
}
