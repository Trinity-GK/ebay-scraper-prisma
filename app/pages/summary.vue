<script setup lang="ts">
import type { SoldItem } from '~/composables/useSoldItems'

const { t } = useI18n()
const toast = useToast()
const { addToStock } = useStock()

// Fetch sold items per tier
const tier1Items = ref<SoldItem[]>([])
const tier2Items = ref<SoldItem[]>([])
const tier3Items = ref<SoldItem[]>([])
const loading = ref(true)

// Fetch sold items grouped by tier
async function fetchAllSoldItems() {
  loading.value = true
  try {
    const [tier1, tier2, tier3] = await Promise.all([
      $fetch<{ soldItems: SoldItem[] }>('/api/sold?tier=TIER_1&limit=20'),
      $fetch<{ soldItems: SoldItem[] }>('/api/sold?tier=TIER_2&limit=20'),
      $fetch<{ soldItems: SoldItem[] }>('/api/sold?tier=TIER_3&limit=20')
    ])
    tier1Items.value = tier1.soldItems
    tier2Items.value = tier2.soldItems
    tier3Items.value = tier3.soldItems
  } catch (e) {
    console.error('Failed to fetch sold items:', e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchAllSoldItems()
})

// Add item to stock
async function handleAddToStock(item: SoldItem) {
  const result = await addToStock({
    ebayItemId: item.ebayItemId,
    sellerName: item.sellerName,
    title: item.title,
    price: item.soldPrice,
    currency: item.currency,
    images: item.images,
    listingUrl: item.listingUrl
  })

  if (result) {
    toast.add({
      title: t('item.addedToStock'),
      color: 'success'
    })
  } else {
    toast.add({
      title: t('errors.generic'),
      color: 'error'
    })
  }
}

// Format date/time
function formatDateTime(dateString: string) {
  const date = new Date(dateString)
  return `${(date.getMonth() + 1)}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}
</script>

<template>
  <div class="py-8 px-4 xl:px-8">
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">{{ t('nav.summary') }}</h1>
      <p class="text-sm text-gray-500">{{ t('summary.description') }}</p>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <!-- Tier columns -->
    <div v-else class="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <!-- Tier 1 -->
      <div>
        <h2 class="text-lg font-semibold mb-4 flex items-center gap-2">
          <UIcon name="i-lucide-zap" class="w-5 h-5 text-primary" />
          {{ t('nav.tier1') }}
        </h2>
        <UCard class="overflow-hidden">
          <table class="w-full text-sm table-fixed">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="text-left py-2 px-2 font-medium text-gray-500 w-20">{{ t('seller.title') }}</th>
                <th class="text-left py-2 px-2 font-medium text-gray-500">{{ t('item.title') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-16">{{ t('item.price') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-10">{{ t('item.qty') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-20">{{ t('item.time') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-14">{{ t('item.photo') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="tier1Items.length === 0">
                <td colspan="6" class="py-8 text-center text-gray-400">
                  {{ t('summary.noSales') }}
                </td>
              </tr>
              <tr
                v-for="item in tier1Items"
                :key="item.id"
                class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
              >
                <td class="py-2 px-2">
                  <button
                    class="text-primary hover:underline text-xs truncate block w-full text-left"
                    :title="item.sellerName"
                    @click="handleAddToStock(item)"
                  >
                    {{ item.sellerName }}
                  </button>
                </td>
                <td class="py-2 px-2">
                  <a
                    :href="item.listingUrl"
                    target="_blank"
                    class="hover:text-primary hover:underline line-clamp-2 text-xs"
                    :title="item.title"
                  >
                    {{ item.title }}
                  </a>
                </td>
                <td class="py-2 px-2 text-right font-medium text-xs">
                  ${{ item.soldPrice.toLocaleString() }}
                </td>
                <td class="py-2 px-2 text-center text-xs text-gray-500">
                  <span v-if="item.soldCount" class="text-green-600 dark:text-green-400 font-medium">
                    {{ item.soldCount }}
                  </span>
                  <span v-else>-</span>
                </td>
                <td class="py-2 px-2 text-right text-gray-500 text-xs whitespace-nowrap">
                  {{ formatDateTime(item.soldAt) }}
                </td>
                <td class="py-2 px-2 text-center">
                  <img
                    v-if="item.images[0]"
                    :src="item.images[0]"
                    :alt="item.title"
                    class="w-10 h-10 object-cover rounded mx-auto"
                  >
                  <div v-else class="w-10 h-10 bg-gray-100 dark:bg-gray-800 rounded mx-auto" />
                </td>
              </tr>
            </tbody>
          </table>
        </UCard>
      </div>

      <!-- Tier 2 -->
      <div>
        <h2 class="text-lg font-semibold mb-4 flex items-center gap-2">
          <UIcon name="i-lucide-gauge" class="w-5 h-5 text-primary" />
          {{ t('nav.tier2') }}
        </h2>
        <UCard class="overflow-hidden">
          <table class="w-full text-sm table-fixed">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="text-left py-2 px-2 font-medium text-gray-500 w-20">{{ t('seller.title') }}</th>
                <th class="text-left py-2 px-2 font-medium text-gray-500">{{ t('item.title') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-16">{{ t('item.price') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-10">{{ t('item.qty') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-20">{{ t('item.time') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-14">{{ t('item.photo') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="tier2Items.length === 0">
                <td colspan="6" class="py-8 text-center text-gray-400">
                  {{ t('summary.noSales') }}
                </td>
              </tr>
              <tr
                v-for="item in tier2Items"
                :key="item.id"
                class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
              >
                <td class="py-2 px-2">
                  <button
                    class="text-primary hover:underline text-xs truncate block w-full text-left"
                    :title="item.sellerName"
                    @click="handleAddToStock(item)"
                  >
                    {{ item.sellerName }}
                  </button>
                </td>
                <td class="py-2 px-2">
                  <a
                    :href="item.listingUrl"
                    target="_blank"
                    class="hover:text-primary hover:underline line-clamp-2 text-xs"
                    :title="item.title"
                  >
                    {{ item.title }}
                  </a>
                </td>
                <td class="py-2 px-2 text-right font-medium text-xs">
                  ${{ item.soldPrice.toLocaleString() }}
                </td>
                <td class="py-2 px-2 text-center text-xs text-gray-500">
                  <span v-if="item.soldCount" class="text-green-600 dark:text-green-400 font-medium">
                    {{ item.soldCount }}
                  </span>
                  <span v-else>-</span>
                </td>
                <td class="py-2 px-2 text-right text-gray-500 text-xs whitespace-nowrap">
                  {{ formatDateTime(item.soldAt) }}
                </td>
                <td class="py-2 px-2 text-center">
                  <img
                    v-if="item.images[0]"
                    :src="item.images[0]"
                    :alt="item.title"
                    class="w-10 h-10 object-cover rounded mx-auto"
                  >
                  <div v-else class="w-10 h-10 bg-gray-100 dark:bg-gray-800 rounded mx-auto" />
                </td>
              </tr>
            </tbody>
          </table>
        </UCard>
      </div>

      <!-- Tier 3 -->
      <div>
        <h2 class="text-lg font-semibold mb-4 flex items-center gap-2">
          <UIcon name="i-lucide-clock" class="w-5 h-5 text-primary" />
          {{ t('nav.tier3') }}
        </h2>
        <UCard class="overflow-hidden">
          <table class="w-full text-sm table-fixed">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="text-left py-2 px-2 font-medium text-gray-500 w-20">{{ t('seller.title') }}</th>
                <th class="text-left py-2 px-2 font-medium text-gray-500">{{ t('item.title') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-16">{{ t('item.price') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-10">{{ t('item.qty') }}</th>
                <th class="text-right py-2 px-2 font-medium text-gray-500 w-20">{{ t('item.time') }}</th>
                <th class="text-center py-2 px-2 font-medium text-gray-500 w-14">{{ t('item.photo') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="tier3Items.length === 0">
                <td colspan="6" class="py-8 text-center text-gray-400">
                  {{ t('summary.noSales') }}
                </td>
              </tr>
              <tr
                v-for="item in tier3Items"
                :key="item.id"
                class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
              >
                <td class="py-2 px-2">
                  <button
                    class="text-primary hover:underline text-xs truncate block w-full text-left"
                    :title="item.sellerName"
                    @click="handleAddToStock(item)"
                  >
                    {{ item.sellerName }}
                  </button>
                </td>
                <td class="py-2 px-2">
                  <a
                    :href="item.listingUrl"
                    target="_blank"
                    class="hover:text-primary hover:underline line-clamp-2 text-xs"
                    :title="item.title"
                  >
                    {{ item.title }}
                  </a>
                </td>
                <td class="py-2 px-2 text-right font-medium text-xs">
                  ${{ item.soldPrice.toLocaleString() }}
                </td>
                <td class="py-2 px-2 text-center text-xs text-gray-500">
                  <span v-if="item.soldCount" class="text-green-600 dark:text-green-400 font-medium">
                    {{ item.soldCount }}
                  </span>
                  <span v-else>-</span>
                </td>
                <td class="py-2 px-2 text-right text-gray-500 text-xs whitespace-nowrap">
                  {{ formatDateTime(item.soldAt) }}
                </td>
                <td class="py-2 px-2 text-center">
                  <img
                    v-if="item.images[0]"
                    :src="item.images[0]"
                    :alt="item.title"
                    class="w-10 h-10 object-cover rounded mx-auto"
                  >
                  <div v-else class="w-10 h-10 bg-gray-100 dark:bg-gray-800 rounded mx-auto" />
                </td>
              </tr>
            </tbody>
          </table>
        </UCard>
      </div>
    </div>
  </div>
</template>
