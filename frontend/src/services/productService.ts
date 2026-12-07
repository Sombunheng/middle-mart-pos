
import api from './api'

import type {
  Product,
  ProductCreate,
  ProductDetail,
  ProductPage,
  ProductSearchParams,
  ProductUpdate,
  SellingSetup,
} from '../types/product'

const PRODUCT_URL = '/products/'

export const productService = {

  // Get all products
  getAll: async (): Promise<Product[]> => {
    const response = await api.get<Product[]>(PRODUCT_URL)
    return response.data
  },

  // One page of products, filtered on the server
  search: async (params: ProductSearchParams): Promise<ProductPage> => {
    const response = await api.get<ProductPage>(`${PRODUCT_URL}search`, {
      params: {
        ...params,
        q: params.q || undefined,
      },
    })
    return response.data
  },

  // Get one product
  getById: async (id: number): Promise<Product> => {
    const response = await api.get<Product>(`${PRODUCT_URL}${id}`)
    return response.data
  },

  // Create product
  create: async (data: ProductCreate): Promise<Product> => {
    const response = await api.post<Product>(PRODUCT_URL, data)
    return response.data
  },

  // Update product
  update: async (
    id: number,
    data: ProductUpdate
  ): Promise<Product> => {
    const response = await api.put<Product>(
      `${PRODUCT_URL}${id}`,
      data
    )
    return response.data
  },

  // Activate / deactivate product
  toggleActive: async (
    id: number,
    is_active: boolean
  ): Promise<Product> => {
    const response = await api.patch<Product>(
      `${PRODUCT_URL}${id}`,
      { is_active }
    )
    return response.data
  },

  // Everything for the product detail page
  getDetail: async (id: number, historyLimit = 20): Promise<ProductDetail> => {
    const response = await api.get<ProductDetail>(`${PRODUCT_URL}${id}/detail`, {
      params: { history_limit: historyLimit },
    })
    return response.data
  },

  // Units, prices and flavors
  getSelling: async (id: number): Promise<SellingSetup> => {
    const response = await api.get<SellingSetup>(`${PRODUCT_URL}${id}/selling`)
    return response.data
  },

  saveSelling: async (id: number, data: SellingSetup): Promise<SellingSetup> => {
    const response = await api.put<SellingSetup>(`${PRODUCT_URL}${id}/selling`, data)
    return response.data
  },

  // Upload or replace the product photo
  uploadImage: async (id: number, file: File): Promise<Product> => {
    const form = new FormData()
    form.append('file', file)
    const response = await api.post<Product>(
      `${PRODUCT_URL}${id}/image`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    )
    return response.data
  },

  // Remove the product photo
  removeImage: async (id: number): Promise<Product> => {
    const response = await api.delete<Product>(`${PRODUCT_URL}${id}/image`)
    return response.data
  },
}

// Save everything from the product form: details, then units/prices/flavors,
// then the photo. Returns the saved product.
export async function saveProductForm(
  existingId: number | null,
  data: ProductCreate,
  image: { file: File | null; remove: boolean },
  selling: SellingSetup,
  onCreated?: (product: Product) => void
): Promise<Product> {
  const saved = existingId
    ? await productService.update(existingId, data)
    : await productService.create(data)
  onCreated?.(saved)

  await productService.saveSelling(saved.id, selling)

  if (image.file) return productService.uploadImage(saved.id, image.file)
  if (image.remove) return productService.removeImage(saved.id)
  return saved
}

