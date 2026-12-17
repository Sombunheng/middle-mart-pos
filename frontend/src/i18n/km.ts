// Khmer translations, keyed by the English text used in t('...').
// Split by area; run `npm run i18n:check` to list text with no Khmer yet.
import { common } from './km/common'
import { pos } from './km/pos'
import { dashboard } from './km/dashboard'
import { products } from './km/products'
import { stock } from './km/stock'
import { people } from './km/people'
import { sales } from './km/sales'
import { staff } from './km/staff'
import { admin } from './km/admin'

export const km: Record<string, string> = {
  ...common,
  ...pos,
  ...dashboard,
  ...products,
  ...stock,
  ...people,
  ...sales,
  ...staff,
  ...admin,
}
