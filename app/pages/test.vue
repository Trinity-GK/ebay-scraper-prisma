<script setup lang="ts">
const { t } = useI18n()
const toast = useToast()

// Search state
const username = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

// Results state - matches SearchItem from ebay/types.ts
interface SearchItemResult {
  listingId: string
  title: string
  price: string
  priceValue: number
  currency: string
  imageUrl: string
  itemUrl: string
}

const items = ref<SearchItemResult[]>([])
const pagination = ref({
  page: 1,
  totalResults: 0
})

// Search for seller
async function searchSeller(page = 1) {
  if (!username.value.trim()) {
    toast.add({
      title: 'Please enter a username',
      color: 'warning'
    })
    return
  }

  loading.value = true
  error.value = null

  try {
    const response = await $fetch('/api/test/search-seller', {
      method: 'POST',
      body: {
        username: username.value.trim(),
        page
      }
    })

    items.value = response.items as SearchItemResult[]
    pagination.value = {
      page: response.pagination.page,
      totalResults: response.pagination.totalResults
    }

    if (items.value.length === 0) {
      toast.add({
        title: 'No items found',
        description: `No listings found for seller: ${username.value}`,
        color: 'info'
      })
    }
  } catch (e: any) {
    error.value = e.data?.message || e.message || 'Failed to search seller'
    toast.add({
      title: 'Search failed',
      description: error.value || undefined,
      color: 'error'
    })
  } finally {
    loading.value = false
  }
}

// Handle pagination
function changePage(newPage: number) {
  searchSeller(newPage)
}

// Format price - use the formatted price string or format the value
function formatPrice(item: SearchItemResult) {
  if (item.price) return item.price
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: item.currency || 'USD'
  }).format(item.priceValue)
}
</script>

<template>
  <UContainer class="py-8">
    <!-- Header -->
    <div class="mb-6">
      <h1 class="text-2xl font-bold">Seller Search Test</h1>
      <p class="text-gray-500 dark:text-gray-400 mt-1">
        Search for a seller by username to view their listings
      </p>
    </div>

    <!-- Search Form -->
    <UCard class="mb-6">
      <form class="flex gap-4" @submit.prevent="searchSeller(1)">
        <UInput
          v-model="username"
          placeholder="Enter eBay seller username"
          class="flex-1"
          size="lg"
          :disabled="loading"
        />
        <UButton
          type="submit"
          size="lg"
          :loading="loading"
          icon="i-lucide-search"
        >
          Search
        </UButton>
      </form>
    </UCard>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <!-- Error -->
    <UCard v-else-if="error" class="bg-red-50 dark:bg-red-900/20 mb-6">
      <div class="text-center py-4">
        <UIcon name="i-lucide-alert-circle" class="w-8 h-8 text-red-500 mx-auto mb-2" />
        <p class="text-red-600 dark:text-red-400">{{ error }}</p>
      </div>
    </UCard>

    <!-- Results -->
    <div v-else-if="items.length > 0">
      <!-- Results header -->
      <div class="flex items-center justify-between mb-4">
        <p class="text-gray-500">
          Found {{ pagination.totalResults }} items
        </p>
      </div>

      <!-- Items grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        <UCard
          v-for="item in items"
          :key="item.listingId"
          class="overflow-hidden"
        >
          <!-- Image -->
          <div class="aspect-square bg-gray-100 dark:bg-gray-800 relative">
            <img
              v-if="item.imageUrl"
              :src="item.imageUrl"
              :alt="item.title"
              class="w-full h-full object-cover"
            >
            <div v-else class="w-full h-full flex items-center justify-center">
              <UIcon name="i-lucide-image" class="w-12 h-12 text-gray-400" />
            </div>

            <!-- Active badge (search results are always active listings) -->
            <UBadge
              color="success"
              class="absolute top-2 right-2"
            >
              Active
            </UBadge>
          </div>

          <!-- Content -->
          <div class="p-4">
            <a
              :href="item.itemUrl"
              target="_blank"
              class="font-medium hover:text-primary line-clamp-2 mb-2"
              :title="item.title"
            >
              {{ item.title }}
            </a>

            <div class="flex items-center justify-between">
              <span class="text-lg font-bold text-primary">
                {{ formatPrice(item) }}
              </span>
            </div>

            <p class="text-xs text-gray-400 mt-2">
              ID: {{ item.listingId }}
            </p>
          </div>
        </UCard>
      </div>

      <!-- Pagination -->
      <div v-if="pagination.totalResults > 50" class="flex justify-center mt-6">
        <UPagination
          :model-value="pagination.page"
          :total="pagination.totalResults"
          :page-count="50"
          @update:model-value="changePage"
        />
      </div>
    </div>

    <!-- Empty state -->
    <UCard v-else-if="!loading && username">
      <div class="text-center py-12">
        <UIcon name="i-lucide-search-x" class="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p class="text-gray-500">
          No items found for this seller
        </p>
      </div>
    </UCard>

    <!-- Initial state -->
    <UCard v-else>
      <div class="text-center py-12">
        <UIcon name="i-lucide-user-search" class="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p class="text-gray-500">
          Enter a seller username above to search for their listings
        </p>
      </div>
    </UCard>
  </UContainer>
</template>
