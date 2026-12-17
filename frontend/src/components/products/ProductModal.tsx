
import type { Product, ProductCreate, SellingSetup } from '../../types/product'
import type { Category } from '../../types/category'
import type { Unit } from '../../types/unit'

import ProductForm, { type ImageChange } from './ProductForm'
import { useT } from '../../i18n'

interface ProductModalProps {
  product?: Product | null
  categories: Category[]
  units: Unit[]
  onSubmit: (data: ProductCreate, image: ImageChange, selling: SellingSetup) => Promise<void>
  onClose: () => void
}

export default function ProductModal({
  product,
  categories,
  units,
  onSubmit,
  onClose,
}: ProductModalProps) {
  const t = useT()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">

      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">

        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white p-6">
          <h2 className="text-xl font-semibold text-slate-800">
            {product ? t('Edit Product') : t('Add Product')}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            &times;
          </button>
        </div>

        {/* Modal Form */}
        <div className="p-6">
          <ProductForm
            product={product}
            categories={categories}
            units={units}
            onSubmit={onSubmit}
            onCancel={onClose}
          />
        </div>

      </div>
    </div>
  )
}
