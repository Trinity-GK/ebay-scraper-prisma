export interface StockItem {
  id: string
  ebayItemId: string
  sellerName: string
  title: string
  price: number
  currency: string
  images: string[]
  listingUrl: string
  notes: string | null
  addedAt: string
}

export interface StockResponse {
  stockItems: StockItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  maxItems: number
}

export interface AddStockData {
  ebayItemId: string
  sellerName: string
  title: string
  price: number
  currency?: string
  images?: string[]
  listingUrl: string
  notes?: string
}

export function useStock() {
  const stockItems = ref<StockItem[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const pagination = ref({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0
  })
  const maxItems = ref(300)

  async function fetchStock(params?: {
    page?: number
    limit?: number
    search?: string
  }) {
    loading.value = true
    error.value = null

    try {
      const searchParams = new URLSearchParams()
      if (params?.page) searchParams.append('page', params.page.toString())
      if (params?.limit) searchParams.append('limit', params.limit.toString())
      if (params?.search) searchParams.append('search', params.search)

      const url = `/api/stock${searchParams.toString() ? '?' + searchParams.toString() : ''}`
      const response = await $fetch<StockResponse>(url)

      stockItems.value = response.stockItems
      pagination.value = response.pagination
      maxItems.value = response.maxItems
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to fetch stock items'
    } finally {
      loading.value = false
    }
  }

  async function addToStock(data: AddStockData): Promise<StockItem | null> {
    error.value = null
    try {
      const item = await $fetch<StockItem>('/api/stock', {
        method: 'POST',
        body: data
      })
      await fetchStock()
      return item
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to add to stock'
      return null
    }
  }

  async function removeFromStock(id: string): Promise<boolean> {
    error.value = null
    try {
      await $fetch(`/api/stock/${id}`, {
        method: 'DELETE'
      })
      await fetchStock()
      return true
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to remove from stock'
      return false
    }
  }

  async function updateNotes(id: string, notes: string): Promise<boolean> {
    error.value = null
    try {
      await $fetch(`/api/stock/${id}`, {
        method: 'PUT',
        body: { notes }
      })
      await fetchStock()
      return true
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to update notes'
      return false
    }
  }

  return {
    stockItems,
    loading,
    error,
    pagination,
    maxItems,
    fetchStock,
    addToStock,
    removeFromStock,
    updateNotes
  }
}
