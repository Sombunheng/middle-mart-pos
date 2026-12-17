
import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import type { ChangeEvent, FormEvent } from 'react'

import type { Product, ProductCreate, SellingSetup } from '../../types/product'
import type { Category } from '../../types/category'
import type { Unit } from '../../types/unit'
import { fileUrl } from '../../services/api'
import { productService } from '../../services/productService'
import { apiError } from '../../services/customerService'
import SellingSetupEditor from './SellingSetupEditor'
import {
  buildSetup,
  emptyFlavorRows,
  emptyUnitRows,
  rowsFromSetup,
  type FlavorRow,
  type UnitRow,
} from './sellingRows'
import { translate, useT } from '../../i18n'

// What to do with the product photo when the form is saved
export interface ImageChange {
  file: File | null // new photo to upload
  remove: boolean // remove the current photo
}

const MAX_IMAGE_MB = 5

interface ProductFormProps {
  product?: Product | null
  categories: Category[]
  units: Unit[]
  onSubmit: (data: ProductCreate, image: ImageChange, selling: SellingSetup) => Promise<void>
  onCancel: () => void
}

export default function ProductForm({
  product,
  categories,
  units,
  onSubmit,
  onCancel,
}: ProductFormProps) {
  const t = useT()
  const [form, setForm] = useState<ProductCreate>({
    sku: product?.sku ?? '',
    name_en: product?.name_en ?? '',
    name_km: product?.name_km ?? '',
    category_id: product?.category_id ?? 0,
    base_unit_id: product?.base_unit_id ?? 0,
    cost_usd: product?.cost_usd ?? 0,
    min_stock_base: product?.min_stock_base ?? 0,
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Units, prices and flavors (what the POS needs to sell it)
  const [unitRows, setUnitRows] = useState<UnitRow[]>(emptyUnitRows)
  const [flavorRows, setFlavorRows] = useState<FlavorRow[]>(emptyFlavorRows)
  const [setupLoading, setSetupLoading] = useState(!!product)
  const [setupError, setSetupError] = useState('')

  useEffect(() => {
    if (!product) return
    let cancelled = false
    productService
      .getSelling(product.id)
      .then((setup) => {
        if (cancelled) return
        const rows = rowsFromSetup(setup)
        setUnitRows(rows.units)
        setFlavorRows(rows.flavors)
      })
      .catch((err) => !cancelled && setSetupError(apiError(err, translate('Could not load units and flavors.'))))
      .finally(() => !cancelled && setSetupLoading(false))
    return () => {
      cancelled = true
    }
  }, [product])

  const [imageFile, setImageFile] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  // Preview of the newly picked file
  const previewUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile]
  )
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const shownImage =
    previewUrl ?? (removeImage ? null : fileUrl(product?.image_url))

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError(translate('Please choose an image file.'))
      return
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(translate('Image must be {n} MB or smaller.', { n: MAX_IMAGE_MB }))
      return
    }
    setError('')
    setImageFile(file)
    setRemoveImage(false)
  }

  const handleImageRemove = () => {
    setImageFile(null)
    setRemoveImage(!!product?.image_url)
  }

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target
  
    const newValue = [
      'category_id',
      'base_unit_id',
      'cost_usd',
      'min_stock_base',
    ].includes(name)
      ? Number(value)
      : value
  
    console.log('Field Changed:', name)
    console.log('Selected Value:', newValue)
      setForm((prev) => ({
      ...prev,
      [name]: newValue,
    }))
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')

    // Validate category and base unit
    if (!form.category_id || !form.base_unit_id) {
      setError(translate('Please select a category and base unit.'))
      return
    }

    if (form.cost_usd < 0 || form.min_stock_base < 0) {
      setError(translate('Cost and minimum stock cannot be negative.'))
      return
    }

    if (setupLoading || setupError) {
      setError(translate('Units and flavors are not loaded yet.'))
      return
    }
    const built = buildSetup(form.base_unit_id, unitRows, flavorRows)
    if ('error' in built) {
      setError(built.error)
      return
    }

    try {
      setSaving(true)
      await onSubmit(form, { file: imageFile, remove: removeImage }, built.setup)
    } catch (err: any) {
      setError(apiError(err, translate('Unable to save product. Please try again.')))
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">

      {/* Image */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Product Image')}
        </label>
        <div className="flex items-center gap-4">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {shownImage ? (
              <img src={shownImage} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus size={28} className="text-slate-300" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImagePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={saving}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              {shownImage ? translate('Change image') : translate('Choose image')}
            </button>
            {shownImage && (
              <button
                type="button"
                onClick={handleImageRemove}
                disabled={saving}
                className="flex items-center gap-1 text-sm font-medium text-red-500 hover:text-red-600 disabled:opacity-50"
              >
                <X size={14} /> {t('Remove')}
              </button>
            )}
            <p className="text-xs text-slate-400">{t('JPG, PNG, WEBP or GIF, up to {n} MB', { n: MAX_IMAGE_MB })}</p>
          </div>
        </div>
      </div>

      {/* SKU */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          SKU
        </label>
        <input
          name="sku"
          value={form.sku}
          onChange={handleChange}
          placeholder={t('Enter product SKU')}
          required
          disabled={saving}
          className={inputClass}
        />
      </div>

      {/* English Name */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Product Name (English)')}
        </label>
        <input
          name="name_en"
          value={form.name_en}
          onChange={handleChange}
          placeholder={t('Enter English product name')}
          required
          disabled={saving}
          className={inputClass}
        />
      </div>

      {/* Khmer Name */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Product Name (Khmer)')}
        </label>
        <input
          name="name_km"
          value={form.name_km ?? ''}
          onChange={handleChange}
          placeholder={t('Enter Khmer product name')}
          disabled={saving}
          className={inputClass}
        />
      </div>

      {/* Category */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Category')}
        </label>

        <select
          name="category_id"
          value={form.category_id}
          onChange={handleChange}
          required
          disabled={saving}
          className={inputClass}
        >
          <option value={0}>{t('Select category')}</option>

          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name_km} - {category.name_en}
            </option>
          ))}
        </select>
      </div>

      {/* Base Unit */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Base Unit')}
        </label>
        <select
          name="base_unit_id"
          value={form.base_unit_id}
          onChange={handleChange}
          required
          disabled={saving}
          className={inputClass}
        >
          <option value={0}>{t('Select base unit')}</option>

          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name_km} - {unit.name_en}
            </option>
          ))}
        </select>
      </div>

      {/* Cost */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Cost (USD)')}
        </label>
        <input
          type="number"
          name="cost_usd"
          value={form.cost_usd}
          onChange={handleChange}
          min="0"
          step="0.0001"
          required
          disabled={saving}
          className={inputClass}
        />
      </div>

      {/* Minimum Stock */}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {t('Minimum Stock (Base Unit)')}
        </label>
        <input
          type="number"
          name="min_stock_base"
          value={form.min_stock_base}
          onChange={handleChange}
          min="0"
          step="1"
          required
          disabled={saving}
          className={inputClass}
        />
      </div>

      {/* Selling setup */}
      <div className="rounded-xl border border-slate-200 p-4">
        {setupLoading ? (
          <p className="py-4 text-center text-sm text-slate-400">{t('Loading units and flavors…')}</p>
        ) : setupError ? (
          <p className="py-4 text-center text-sm text-red-600">{setupError}</p>
        ) : (
          <SellingSetupEditor
            baseUnitId={form.base_unit_id}
            units={units}
            unitRows={unitRows}
            flavorRows={flavorRows}
            onUnitRows={(rows) => {
              setUnitRows(rows)
              setError('')
            }}
            onFlavorRows={(rows) => {
              setFlavorRows(rows)
              setError('')
            }}
            disabled={saving}
          />
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Buttons */}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          {t('Cancel')}
        </button>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t('Saving...') : product ? t('Update Product') : t('Save Product')}
        </button>
      </div>

    </form>
  )
}
