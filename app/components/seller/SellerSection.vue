<script setup lang="ts">
import type { Seller, SellerItem } from '~/composables/useSellers'

const props = defineProps<{
  seller: Seller
  compact?: boolean
}>()

const emit = defineEmits<{
  edit: [seller: Seller]
  delete: [seller: Seller]
  toggleActive: [seller: Seller, active: boolean]
}>()

const { t } = useI18n()
const { fetchSellerItems } = useSellers()

// Items data
const items = ref<SellerItem[]>([])
const loadingItems = ref(false)
const pagination = ref({ page: 1, limit: 50, total: 0, totalPages: 0 })

// Load items on mount
onMounted(() => {
  loadItems()
})

async function loadItems() {
  loadingItems.value = true
  // In compact mode, load fewer items
  const limit = props.compact ? 10 : 50
  const result = await fetchSellerItems(props.seller.id, { limit })
  if (result) {
    items.value = result.items
    pagination.value = result.pagination
  }
  loadingItems.value = false
}

// Format date/time
function formatDateTime(dateString: string) {
  const date = new Date(dateString)
  return `${(date.getMonth() + 1)}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

// Handle toggle active
function handleToggleActive(value: boolean) {
  emit('toggleActive', props.seller, value)
}
</script>

<template>
  <UCard class="overflow-hidden h-full flex flex-col">
    <!-- Seller Header -->
    <template #header>
      <div :class="compact ? 'space-y-2' : 'flex items-center justify-between'">
        <div class="flex items-center gap-3">
          <UIcon name="i-lucide-store" class="w-5 h-5 text-primary flex-shrink-0" />
          <div class="min-w-0">
            <h3 class="font-semibold truncate">{{ seller.storeName || seller.username }}</h3>
            <p class="text-xs text-gray-500 truncate">
              {{ t('seller.sellerId') }}: {{ seller.username }}
            </p>
          </div>
        </div>
        <div :class="compact ? 'flex items-center justify-between' : 'flex items-center gap-4'">
          <div class="text-right text-sm">
            <span class="text-gray-500">{{ t('seller.minPrice') }}:</span>
            <span class="font-medium ml-1">${{ seller.minPrice || 0 }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span v-if="!compact" class="text-sm text-gray-500">{{ t('seller.monitoring') }}</span>
            <USwitch
              :model-value="seller.isActive"
              @update:model-value="handleToggleActive"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- Items Table -->
    <div class="overflow-x-auto flex-1" :class="compact ? 'max-h-[300px] overflow-y-auto' : ''">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-white dark:bg-gray-900">
          <tr class="border-b border-gray-200 dark:border-gray-700">
            <th class="text-left py-2 px-3 font-medium text-gray-500">{{ t('item.title') }}</th>
            <th class="text-right py-2 px-3 font-medium text-gray-500 w-24">{{ t('item.price') }}</th>
            <th v-if="!compact" class="text-right py-2 px-3 font-medium text-gray-500 w-28">{{ t('item.time') }}</th>
            <th class="text-center py-2 px-3 font-medium text-gray-500 w-16">{{ t('item.photo') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loadingItems">
            <td :colspan="compact ? 3 : 4" class="py-8 text-center">
              <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin mx-auto" />
            </td>
          </tr>
          <tr v-else-if="items.length === 0">
            <td :colspan="compact ? 3 : 4" class="py-8 text-center text-gray-400">
              {{ t('item.noItems') }}
            </td>
          </tr>
          <tr
            v-for="item in items"
            :key="item.id"
            class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
          >
            <td class="py-2 px-3">
              <a
                :href="item.listingUrl"
                target="_blank"
                class="hover:text-primary hover:underline"
                :class="compact ? 'line-clamp-1' : 'line-clamp-2'"
                :title="item.title"
              >
                {{ item.title }}
              </a>
            </td>
            <td class="py-2 px-3 text-right font-medium whitespace-nowrap">
              ${{ item.price.toLocaleString() }}
            </td>
            <td v-if="!compact" class="py-2 px-3 text-right text-gray-500 whitespace-nowrap">
              {{ formatDateTime(item.lastSeenAt) }}
            </td>
            <td class="py-2 px-3 text-center">
              <img
                v-if="item.images[0]"
                :src="item.images[0]"
                :alt="item.title"
                :class="compact ? 'w-8 h-8' : 'w-12 h-12'"
                class="object-cover rounded mx-auto"
              >
              <div
                v-else
                :class="compact ? 'w-8 h-8' : 'w-12 h-12'"
                class="bg-gray-100 dark:bg-gray-800 rounded mx-auto flex items-center justify-center"
              >
                <UIcon name="i-lucide-image" :class="compact ? 'w-3 h-3' : 'w-4 h-4'" class="text-gray-400" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Footer with actions -->
    <template #footer>
      <div class="flex items-center justify-between text-sm">
        <span class="text-gray-500">
          {{ t('seller.itemCount') }}: {{ pagination.total }}
        </span>
        <div class="flex gap-2">
          <UButton size="xs" variant="ghost" icon="i-lucide-pencil" @click="emit('edit', seller)">
            <span v-if="!compact">{{ t('common.edit') }}</span>
          </UButton>
          <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="emit('delete', seller)">
            <span v-if="!compact">{{ t('common.delete') }}</span>
          </UButton>
        </div>
      </div>
    </template>
  </UCard>
</template>
