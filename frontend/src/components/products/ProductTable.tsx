import { Edit, Eye, Package } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Product } from '../../types/product'
import { fileUrl } from '../../services/api'
import { translate, useT } from '../../i18n'

interface ProductTableProps {
  products: Product[]
  categoryNames: Record<number, string>
  onEdit: (product: Product) => void
}

function ProductThumb({ product, size }: { product: Product; size: string }) {
  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100`}
    >
      {product.image_url ? (
        <img
          src={fileUrl(product.image_url) ?? ''}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <Package size={18} className="text-slate-300" />
      )}
    </div>
  )
}

// One-tap way to the detail page (for touch screens and keyboard users)
function ViewButton({ product, onOpen }: { product: Product; onOpen: (p: Product) => void }) {
  const t = useT()
  return (
    <button
      onClick={() => onOpen(product)}
      onDoubleClick={(e) => e.stopPropagation()}
      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
      title={t('View product detail')}
      aria-label={translate('View {name}', { name: product.name_en })}
    >
      <Eye size={17} />
    </button>
  )
}

// Shown when the POS can't sell the product yet
function SetupBadge({ issue }: { issue: string | null }) {
  const t = useT()
  if (!issue) return null
  return (
    <span
      className="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
      title={t('Open Edit and fill in units, prices and flavors so the POS can sell it')}
    >
      Can't sell: {issue}
    </span>
  )
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
        active ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
      }`}
    >
      {active ? translate('Active') : translate('Inactive')}
    </span>
  )
}

export default function ProductTable({
  products,
  categoryNames,
  onEdit,
}: ProductTableProps) {
  const t = useT()
  const navigate = useNavigate()
  const openDetail = (product: Product) => navigate(`/products/${product.id}`)

  if (products.length === 0) {
    return (
      <div className="py-16 text-center">
        <Package size={40} className="mx-auto text-slate-300" />
        <p className="mt-3 font-medium text-slate-600">
          {t('No products found')}
        </p>
        <p className="mt-1 text-sm text-slate-400">
          {t('Try another search or add a new product.')}
        </p>
      </div>
    )
  }

  const categoryOf = (product: Product) =>
    categoryNames[product.category_id] ?? `#${product.category_id}`

  return (
    <>
      {/* Phones / small tablets: cards */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {products.map((product) => (
          <li
            key={product.id}
            onDoubleClick={() => openDetail(product)}
            title={t('Double-click to see product detail')}
            className="flex cursor-pointer select-none items-center gap-3 p-4 active:bg-slate-50"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
            <ProductThumb product={product} size="h-14 w-14" />

            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-slate-800">
                {product.name_km || product.name_en}
              </p>
              {product.name_km && (
                <p className="truncate text-xs text-slate-400">
                  {product.name_en}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="font-mono">{product.sku}</span>
                <span>{categoryOf(product)}</span>
                <span className="font-medium text-slate-700">
                  ${Number(product.cost_usd).toFixed(2)}
                </span>
              </div>
            </div>
            </div>

            <div className="flex flex-col items-end gap-2">
              <StatusBadge active={product.is_active} />
              <SetupBadge issue={product.setup_issue} />
              <div className="flex">
                <ViewButton product={product} onOpen={openDetail} />
                <button
                  onClick={() => onEdit(product)}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                  title={t('Edit product')}
                  aria-label={translate('Edit {name}', { name: product.name_en })}
                >
                  <Edit size={17} />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets / desktop: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
              <th className="px-5 py-4">{t('Product')}</th>
              <th className="hidden px-5 py-4 xl:table-cell">SKU</th>
              <th className="px-5 py-4">{t('Category')}</th>
              <th className="px-5 py-4 text-right">{t('Cost')}</th>
              <th className="hidden whitespace-nowrap px-5 py-4 text-right xl:table-cell">{t('Min Stock')}</th>
              <th className="px-5 py-4">{t('Status')}</th>
              <th className="px-5 py-4">{t('Action')}</th>
            </tr>
          </thead>

          <tbody>
            {products.map((product) => (
              <tr
                key={product.id}
                onDoubleClick={() => openDetail(product)}
                title={t('Double-click to see product detail')}
                className="cursor-pointer select-none border-b border-slate-50 hover:bg-blue-50/40"
              >
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <ProductThumb product={product} size="h-10 w-10" />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-slate-800">
                        {product.name_km || product.name_en}
                      </p>
                      {product.name_km && (
                        <p className="mt-0.5 text-xs text-slate-400">
                          {product.name_en}
                        </p>
                      )}
                      <p className="mt-0.5 font-mono text-xs text-slate-500 xl:hidden">
                        {product.sku}
                      </p>
                    </div>
                  </div>
                </td>

                <td className="hidden whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-600 xl:table-cell">
                  {product.sku}
                </td>

                <td className="px-5 py-3 text-slate-600">
                  {categoryOf(product)}
                </td>

                <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-800">
                  ${Number(product.cost_usd).toFixed(4)}
                </td>

                <td className="hidden px-5 py-3 text-right text-slate-600 xl:table-cell">
                  {product.min_stock_base}
                </td>

                <td className="px-5 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge active={product.is_active} />
                    <SetupBadge issue={product.setup_issue} />
                  </div>
                </td>

                <td className="px-5 py-3">
                  <div className="flex">
                    <ViewButton product={product} onOpen={openDetail} />
                    <button
                      onClick={() => onEdit(product)}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                      title={t('Edit product')}
                      aria-label={translate('Edit {name}', { name: product.name_en })}
                    >
                      <Edit size={17} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
