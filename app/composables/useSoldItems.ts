export interface SoldItem {
  id: string
  itemId: string
  ebayItemId: string
  sellerId: string
  sellerName: string
  seller: {
    id: string
    username: string
    storeName: string | null
    tier: string
  }
  title: string
  soldPrice: number
  originalPrice: number | null
  currency: string
  images: string[]
  listingUrl: string
  soldAt: string
  detectedAt: string
  notifiedAt: string | null
  confirmationMethod: string | null
  soldCount: number | null
  quantityAvailable: number | null
}

export interface SoldItemsResponse {
  soldItems: SoldItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  summary: {
    totalSales: number
    totalValue: number
  }
}

export function useSoldItems() {
  const soldItems = ref<SoldItem[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const pagination = ref({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0
  })
  const summary = ref({
    totalSales: 0,
    totalValue: 0
  })

  async function fetchSoldItems(params?: {
    page?: number
    limit?: number
    sellerId?: string
    range?: 'today' | 'week' | 'month'
    from?: string
    to?: string
  }) {
    loading.value = true
    error.value = null

    try {
      const searchParams = new URLSearchParams()
      if (params?.page) searchParams.append('page', params.page.toString())
      if (params?.limit) searchParams.append('limit', params.limit.toString())
      if (params?.sellerId) searchParams.append('sellerId', params.sellerId)
      if (params?.range) searchParams.append('range', params.range)
      if (params?.from) searchParams.append('from', params.from)
      if (params?.to) searchParams.append('to', params.to)

      const url = `/api/sold${searchParams.toString() ? '?' + searchParams.toString() : ''}`
      const response = await $fetch<SoldItemsResponse>(url)

      soldItems.value = response.soldItems
      pagination.value = response.pagination
      summary.value = response.summary
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to fetch sold items'
    } finally {
      loading.value = false
    }
  }

  return {
    soldItems,
    loading,
    error,
    pagination,
    summary,
    fetchSoldItems
  }
}
