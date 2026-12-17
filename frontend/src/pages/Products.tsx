
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Plus,
  Search,
  Package,
  RefreshCw,
} from 'lucide-react'

import { productService, saveProductForm } from '../services/productService'
import { categoryService } from '../services/categoryService'
import { unitService } from '../services/unitService'

import type { Product, ProductCreate, ProductPage, SellingSetup } from '../types/product'
import type { Category } from '../types/category'
import type { Unit } from '../types/unit'

import ProductTable from '../components/products/ProductTable'
import ProductModal from '../components/products/ProductModal'
import Pagination from '../components/Pagination'
import type { ImageChange } from '../components/products/ProductForm'
import { translate, useT } from '../i18n'

export default function Products() {
  const t = useT()
  const [result, setResult] = useState<ProductPage | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [units, setUnits] = useState<Unit[]>([])

  // Filters and paging (sent to the server)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('') // debounced searchInput
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  // ?category=ID (e.g. from the Categories page) pre-selects a category
  const [searchParams] = useSearchParams()
  const [categoryFilter, setCategoryFilter] = useState(() => Number(searchParams.get('category')) || 0) // 0 = all
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [modalOpen, setModalOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] =
    useState<Product | null>(null)

  const [loading, setLoading] = useState(true)
  const [loadingOptions, setLoadingOptions] = useState(true)

  const [error, setError] = useState('')
  const [optionsError, setOptionsError] = useState('')

  // Product already created in this form session. If a later step (prices,
  // photo) fails, pressing Save again updates it instead of making a duplicate.
  const savedDraft = useRef<Product | null>(null)

  // Ignore answers to old requests when the filters change quickly
  const requestId = useRef(0)

  // Load the current page of products
  const loadProducts = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')

    try {
      const data = await productService.search({
        page,
        page_size: pageSize,
        q: search,
        status: statusFilter,
        category_id: categoryFilter || undefined,
      })
      if (id !== requestId.current) return

      // The page no longer exists (e.g. after a filter change) → go to the last one
      const lastPage = Math.max(1, Math.ceil(data.total / pageSize))
      if (page > lastPage) {
        setPage(lastPage)
        return
      }

      setResult(data)
    } catch (err: any) {
      if (id !== requestId.current) return
      setError(
        err.response?.data?.detail ||
        translate('Failed to load products.')
      )
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, search, statusFilter, categoryFilter])

  // Load categories and units
  const loadFormOptions = async () => {
    setLoadingOptions(true)
    setOptionsError('')

    try {
      const [categoryData, unitData] = await Promise.all([
        categoryService.getAll(),
        unitService.getAll(),
      ])

      setCategories(categoryData)
      setUnits(unitData)
    } catch (err: any) {
      setOptionsError(
        err.response?.data?.detail ||
        translate('Failed to load categories and units.')
      )
    } finally {
      setLoadingOptions(false)
    }
  }

  // Categories and units, once
  useEffect(() => {
    loadFormOptions()
  }, [])

  // Products, whenever the page or a filter changes
  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  // Wait until the user stops typing before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const categoryNames = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name_km || c.name_en])),
    [categories]
  )

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.name_en.localeCompare(b.name_en)),
    [categories]
  )

  const products = result?.items ?? []

  // Open create modal
  const handleCreate = () => {
    if (loadingOptions || optionsError) return

    setSelectedProduct(null)
    savedDraft.current = null
    setModalOpen(true)
  }

  // Open edit modal
  const handleEdit = (product: Product) => {
    if (loadingOptions || optionsError) return

    setSelectedProduct(product)
    savedDraft.current = null
    setModalOpen(true)
  }

  // Close modal
  const handleClose = () => {
    setModalOpen(false)
    setSelectedProduct(null)
  }

  // Create or update product
  const handleSubmit = async (data: ProductCreate, image: ImageChange, selling: SellingSetup) => {
    const existing = selectedProduct ?? savedDraft.current
    await saveProductForm(existing?.id ?? null, data, image, selling, (saved) => {
      savedDraft.current = saved
    })

    handleClose()

    await loadProducts()
  }

  return (
    <div className="space-y-6">

      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {t('Products')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {t('Manage your supermarket products.')}
          </p>
        </div>

        <div className="flex gap-2">
          {optionsError && (
            <button
              onClick={loadFormOptions}
              disabled={loadingOptions}
              className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600"
            >
              {t('Retry Options')}
            </button>
          )}

          <button
            onClick={handleCreate}
            disabled={loadingOptions || !!optionsError}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={18} />
            {t('Add Product')}
          </button>
        </div>
      </div>

      {/* Options Error */}
      {optionsError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
          {optionsError}
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">

        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="hidden rounded-lg bg-blue-50 p-3 text-blue-600 sm:block">
              <Package size={22} />
            </div>

            <div>
              <p className="text-xs text-slate-500 sm:text-sm">
                {t('Total Products')}
              </p>
              <h3 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {result?.total_all ?? '–'}
              </h3>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">
            {t('Active Products')}
          </p>
          <h3 className="mt-2 text-xl font-bold text-emerald-600 sm:text-2xl">
            {result?.total_active ?? '–'}
          </h3>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <p className="text-xs text-slate-500 sm:text-sm">
            {t('Inactive Products')}
          </p>
          <h3 className="mt-2 text-xl font-bold text-red-500 sm:text-2xl">
            {result?.total_inactive ?? '–'}
          </h3>
        </div>

      </div>

      {/* Product Table Container */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

        {/* Toolbar */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:p-5 xl:flex-row xl:items-center">

          <div>
            <h2 className="font-bold text-slate-800">
              {t('Product List')}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {result ? t('{n} products found · double-click a product to see its detail', { n: result.total }) : t('Loading…')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">

            {/* Search */}
            <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-500 sm:min-w-56 sm:flex-1 xl:flex-none">
              <Search size={17} className="shrink-0 text-slate-400" />

              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('Search SKU or product...')}
                className="w-full text-sm outline-none xl:w-52"
              />
            </div>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(Number(e.target.value))
                setPage(1)
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Category')}
            >
              <option value={0}>{t('All Categories')}</option>
              {sortedCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name_km ? `${category.name_km} · ${category.name_en}` : category.name_en}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter)
                setPage(1)
              }}
              className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              aria-label={t('Status')}
            >
              <option value="all">{t('All Status')}</option>
              <option value="active">{t('Active')}</option>
              <option value="inactive">{t('Inactive')}</option>
            </select>

            {/* Refresh */}
            <button
              onClick={loadProducts}
              disabled={loading}
              className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:col-span-1"
            >
              <RefreshCw
                size={16}
                className={loading ? 'animate-spin' : ''}
              />
              {t('Refresh')}
            </button>

          </div>
        </div>

        {/* Table */}
        {loading && !result ? (
          <div className="py-16 text-center text-sm text-slate-400">
            {t('Loading products...')}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600">
              {error}
            </p>

            <button
              onClick={loadProducts}
              className="mt-3 text-sm font-semibold text-blue-600"
            >
              {t('Try again')}
            </button>
          </div>
        ) : (
          <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
            <ProductTable
              products={products}
              categoryNames={categoryNames}
              onEdit={handleEdit}
            />
            {result && result.total > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={result.total}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setPage(1)
                }}
              />
            )}
          </div>
        )}

      </div>

      {/* Product Modal */}
      {modalOpen && (
        <ProductModal
          product={selectedProduct}
          categories={categories}
          units={units}
          onSubmit={handleSubmit}
          onClose={handleClose}
        />
      )}

    </div>
  )
}
