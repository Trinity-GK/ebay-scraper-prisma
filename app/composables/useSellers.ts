// Define Tier type locally to avoid importing from Prisma in frontend
export type Tier = 'TIER_1' | 'TIER_2' | 'TIER_3'

export interface Seller {
  id: string
  username: string
  storeName: string | null
  sellerId: string | null
  tier: Tier
  tierConfigId: string | null
  minPrice: number | null
  maxPrice: number | null
  isActive: boolean
  lastScrapedAt: string | null
  createdAt: string
  updatedAt: string
  itemCount: number
  soldCount: number
}

export interface CreateSellerData {
  username: string
  storeName?: string
  tier?: Tier
  tierConfigId?: string
  minPrice?: number
  maxPrice?: number
  isActive?: boolean
}

export interface UpdateSellerData {
  username?: string
  storeName?: string
  tier?: Tier
  tierConfigId?: string
  minPrice?: number | null
  maxPrice?: number | null
  isActive?: boolean
}

export interface UseSellersOptions {
  tier?: Tier
  tierConfigId?: string
}

export function useSellers(options?: Tier | UseSellersOptions) {
  // Handle both legacy (tier string) and new options object
  const tier = typeof options === 'string' ? options : options?.tier
  const tierConfigId = typeof options === 'object' ? options?.tierConfigId : undefined
  const sellers = ref<Seller[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchSellers() {
    loading.value = true
    error.value = null
    try {
      const params = new URLSearchParams()
      if (tier) params.append('tier', tier)
      if (tierConfigId) params.append('tierConfigId', tierConfigId)

      const url = `/api/sellers${params.toString() ? '?' + params.toString() : ''}`
      sellers.value = await $fetch<Seller[]>(url)
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to fetch sellers'
    } finally {
      loading.value = false
    }
  }

  async function createSeller(data: CreateSellerData): Promise<Seller | null> {
    error.value = null
    try {
      const seller = await $fetch<Seller>('/api/sellers', {
        method: 'POST',
        body: data
      })
      await fetchSellers()
      return seller
    } catch (e: any) {
      // Use statusMessage for i18n keys, fall back to message
      error.value = e.data?.statusMessage || e.statusMessage || e.data?.message || e.message || 'errors.generic'
      return null
    }
  }

  async function updateSeller(id: string, data: UpdateSellerData): Promise<Seller | null> {
    error.value = null
    try {
      const seller = await $fetch<Seller>(`/api/sellers/${id}`, {
        method: 'PUT',
        body: data
      })
      await fetchSellers()
      return seller
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to update seller'
      return null
    }
  }

  async function deleteSeller(id: string): Promise<boolean> {
    error.value = null
    try {
      await $fetch(`/api/sellers/${id}`, {
        method: 'DELETE'
      })
      await fetchSellers()
      return true
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to delete seller'
      return false
    }
  }

  async function getSeller(id: string): Promise<Seller | null> {
    try {
      return await $fetch<Seller>(`/api/sellers/${id}`)
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to get seller'
      return null
    }
  }

  async function fetchSellerItems(sellerId: string, params?: { status?: string; page?: number; limit?: number }) {
    try {
      const searchParams = new URLSearchParams()
      if (params?.status) searchParams.append('status', params.status)
      if (params?.page) searchParams.append('page', params.page.toString())
      if (params?.limit) searchParams.append('limit', params.limit.toString())

      const url = `/api/sellers/${sellerId}/items${searchParams.toString() ? '?' + searchParams.toString() : ''}`
      return await $fetch<{
        items: SellerItem[]
        pagination: { page: number; limit: number; total: number; totalPages: number }
      }>(url)
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to fetch items'
      return null
    }
  }

  return {
    sellers,
    loading,
    error,
    fetchSellers,
    createSeller,
    updateSeller,
    deleteSeller,
    getSeller,
    fetchSellerItems
  }
}

export interface SellerItem {
  id: string
  itemId: string
  title: string
  price: number
  currency: string
  images: string[]
  status: 'ACTIVE' | 'DISAPPEARED' | 'SOLD'
  listingUrl: string
  condition: string | null
  firstSeenAt: string
  lastSeenAt: string
  disappearedAt: string | null
}
