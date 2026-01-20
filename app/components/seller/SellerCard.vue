<script setup lang="ts">
import type { Seller } from '~/composables/useSellers'

const props = defineProps<{
  seller: Seller
}>()

const emit = defineEmits<{
  edit: [seller: Seller]
  delete: [seller: Seller]
  scrape: [seller: Seller]
}>()

const { t } = useI18n()

// Format last scraped time
const lastScrapedText = computed(() => {
  if (!props.seller.lastScrapedAt) {
    return t('seller.neverScraped')
  }
  const date = new Date(props.seller.lastScrapedAt)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return t('time.justNow')
  if (diffMins < 60) return t('time.minutesAgo', { n: diffMins }, diffMins)
  if (diffHours < 24) return t('time.hoursAgo', { n: diffHours }, diffHours)
  return t('time.daysAgo', { n: diffDays }, diffDays)
})

// Price filter display
const priceFilterText = computed(() => {
  const { minPrice, maxPrice } = props.seller
  if (minPrice === null && maxPrice === null) return null
  if (minPrice !== null && maxPrice !== null) return `¥${minPrice.toLocaleString()} - ¥${maxPrice.toLocaleString()}`
  if (minPrice !== null) return `≥ ¥${minPrice.toLocaleString()}`
  if (maxPrice !== null) return `≤ ¥${maxPrice.toLocaleString()}`
  return null
})

const dropdownItems = computed(() => [
  [{
    label: t('common.edit'),
    icon: 'i-lucide-pencil',
    onSelect: () => emit('edit', props.seller)
  }, {
    label: t('seller.scrapeNow'),
    icon: 'i-lucide-refresh-cw',
    onSelect: () => emit('scrape', props.seller)
  }],
  [{
    label: t('common.delete'),
    icon: 'i-lucide-trash-2',
    color: 'error' as const,
    onSelect: () => emit('delete', props.seller)
  }]
])
</script>

<template>
  <UCard class="relative">
    <template #header>
      <div class="flex items-start justify-between">
        <div class="flex items-center gap-3">
          <div
            class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center"
          >
            <UIcon name="i-lucide-store" class="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ seller.storeName || seller.username }}
            </h3>
            <p class="text-sm text-gray-500 dark:text-gray-400">
              @{{ seller.username }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UBadge
            :color="seller.isActive ? 'success' : 'neutral'"
            variant="subtle"
            size="sm"
          >
            {{ seller.isActive ? t('common.active') : t('common.inactive') }}
          </UBadge>
          <UDropdownMenu :items="dropdownItems">
            <UButton
              icon="i-lucide-more-vertical"
              color="neutral"
              variant="ghost"
              size="sm"
            />
          </UDropdownMenu>
        </div>
      </div>
    </template>

    <div class="space-y-3">
      <!-- Stats -->
      <div class="grid grid-cols-2 gap-4">
        <div class="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <p class="text-2xl font-bold text-primary">
            {{ seller.itemCount }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('seller.itemCount') }}
          </p>
        </div>
        <div class="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <p class="text-2xl font-bold text-green-600">
            {{ seller.soldCount }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('seller.soldCount') }}
          </p>
        </div>
      </div>

      <!-- Price Filter -->
      <div v-if="priceFilterText" class="flex items-center gap-2 text-sm">
        <UIcon name="i-lucide-filter" class="w-4 h-4 text-gray-400" />
        <span class="text-gray-600 dark:text-gray-300">{{ priceFilterText }}</span>
      </div>

      <!-- Last Scraped -->
      <div class="flex items-center gap-2 text-sm">
        <UIcon name="i-lucide-clock" class="w-4 h-4 text-gray-400" />
        <span class="text-gray-600 dark:text-gray-300">
          {{ t('seller.lastScraped') }}: {{ lastScrapedText }}
        </span>
      </div>
    </div>
  </UCard>
</template>
