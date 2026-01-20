<script setup lang="ts">
import type { Tier, Seller, CreateSellerData, UpdateSellerData } from '~/composables/useSellers'

const props = defineProps<{
  tier?: Tier
  tierConfigId?: string
  tierName: string
  tierDescription?: string
  tierIcon: string
  tierColor?: string
}>()

const { t } = useI18n()
const toast = useToast()

// Use sellers composable filtered by tier or tierConfigId
const sellersOptions = props.tierConfigId ? { tierConfigId: props.tierConfigId } : props.tier
const { sellers, loading, error, fetchSellers, createSeller, updateSeller, deleteSeller } = useSellers(sellersOptions)

// View mode - 'row' (horizontal scroll) or 'column' (grid)
const viewMode = ref<'row' | 'column'>('row')

// Modal state
const showModal = ref(false)
const editingSeller = ref<Seller | null>(null)
const saving = ref(false)

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingSellerItem = ref<Seller | null>(null)
const deleting = ref(false)

// Fetch sellers on mount
onMounted(() => {
  fetchSellers()
})

// Open modal for new seller
function openAddModal() {
  editingSeller.value = null
  showModal.value = true
}

// Open modal for editing
function openEditModal(seller: Seller) {
  editingSeller.value = seller
  showModal.value = true
}

// Handle save from modal
async function handleSave(data: CreateSellerData | UpdateSellerData) {
  saving.value = true

  let result: Seller | null
  if (editingSeller.value) {
    result = await updateSeller(editingSeller.value.id, data as UpdateSellerData)
  } else {
    // Cast to CreateSellerData since we know username is provided from modal
    const baseData = data as CreateSellerData
    // Use tierConfigId if available, otherwise fall back to legacy tier
    const createData: CreateSellerData = {
      username: baseData.username,
      storeName: baseData.storeName,
      minPrice: baseData.minPrice,
      maxPrice: baseData.maxPrice,
      isActive: baseData.isActive,
      ...(props.tierConfigId ? { tierConfigId: props.tierConfigId } : { tier: props.tier })
    }
    result = await createSeller(createData)
  }

  saving.value = false

  if (result) {
    showModal.value = false
    toast.add({
      title: t('settings.saved'),
      color: 'success'
    })
  } else {
    // Translate error if it's an i18n key
    const errorMsg = error.value?.startsWith('errors.') ? t(error.value) : (error.value || t('errors.generic'))
    toast.add({
      title: t('errors.generic'),
      description: errorMsg,
      color: 'error'
    })
  }
}

// Open delete confirmation
function openDeleteConfirm(seller: Seller) {
  deletingSellerItem.value = seller
  showDeleteConfirm.value = true
}

// Handle delete
async function handleDelete() {
  if (!deletingSellerItem.value) return

  deleting.value = true
  const success = await deleteSeller(deletingSellerItem.value.id)
  deleting.value = false

  if (success) {
    showDeleteConfirm.value = false
    deletingSellerItem.value = null
    toast.add({
      title: t('common.success'),
      color: 'success'
    })
  } else {
    // Translate error if it's an i18n key
    const errorMsg = error.value?.startsWith('errors.') ? t(error.value) : (error.value || t('errors.generic'))
    toast.add({
      title: t('errors.generic'),
      description: errorMsg,
      color: 'error'
    })
  }
}

// Handle scrape trigger
async function handleScrape(seller: Seller) {
  toast.add({
    title: t('scrape.running'),
    description: seller.storeName || seller.username,
    color: 'info'
  })
  // TODO: Implement scrape trigger API
}

// Toggle seller active status
async function handleToggleActive(seller: Seller, active: boolean) {
  const result = await updateSeller(seller.id, { isActive: active })
  if (result) {
    toast.add({
      title: active ? t('seller.enabled') : t('seller.disabled'),
      color: 'success'
    })
  }
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="text-2xl font-bold flex items-center gap-2">
          <UIcon :name="tierIcon" class="w-6 h-6" />
          {{ tierName }}
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          {{ tierDescription }}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <!-- View mode toggle -->
        <div class="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
          <button
            class="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors"
            :class="viewMode === 'row'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'"
            @click="viewMode = 'row'"
          >
            <UIcon name="i-lucide-rows-3" class="w-3.5 h-3.5" />
            {{ t('seller.rowView') }}
          </button>
          <button
            class="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors"
            :class="viewMode === 'column'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'"
            @click="viewMode = 'column'"
          >
            <UIcon name="i-lucide-columns-3" class="w-3.5 h-3.5" />
            {{ t('seller.columnView') }}
          </button>
        </div>
        <UButton icon="i-lucide-plus" @click="openAddModal">
          {{ t('seller.add') }}
        </UButton>
      </div>
    </div>

    <!-- Loading state -->
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <!-- Error state -->
    <UCard v-else-if="error" class="bg-red-50 dark:bg-red-900/20">
      <div class="text-center py-8">
        <UIcon name="i-lucide-alert-circle" class="w-12 h-12 text-red-500 mx-auto mb-4" />
        <p class="text-red-600 dark:text-red-400">{{ error }}</p>
        <UButton class="mt-4" variant="outline" @click="fetchSellers">
          {{ t('common.reset') }}
        </UButton>
      </div>
    </UCard>

    <!-- Empty state -->
    <UCard v-else-if="sellers.length === 0">
      <div class="text-center py-12">
        <UIcon :name="tierIcon" class="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p class="text-gray-500 dark:text-gray-400">
          {{ t('seller.noSellers') }}
        </p>
        <p class="text-sm text-gray-400 dark:text-gray-500 mt-1">
          {{ t('seller.addFirst') }}
        </p>
        <UButton class="mt-4" icon="i-lucide-plus" @click="openAddModal">
          {{ t('seller.add') }}
        </UButton>
      </div>
    </UCard>

    <!-- Sellers sections - Row view (horizontal scroll) -->
    <div v-else-if="viewMode === 'row'" class="space-y-6">
      <SellerSection
        v-for="seller in sellers"
        :key="seller.id"
        :seller="seller"
        @edit="openEditModal"
        @delete="openDeleteConfirm"
        @toggle-active="handleToggleActive"
      />
    </div>

    <!-- Sellers sections - Column view (grid layout with horizontal scroll) -->
    <div v-else class="overflow-x-auto pb-4">
      <div class="flex gap-4" :style="{ minWidth: `${sellers.length * 400}px` }">
        <div
          v-for="seller in sellers"
          :key="seller.id"
          class="flex-shrink-0 w-[400px]"
        >
          <SellerSection
            :seller="seller"
            compact
            @edit="openEditModal"
            @delete="openDeleteConfirm"
            @toggle-active="handleToggleActive"
          />
        </div>
      </div>
    </div>

    <!-- Add/Edit Modal -->
    <SellerModal
      v-if="showModal"
      :seller="editingSeller"
      :tier="tier"
      :tier-config-id="tierConfigId"
      @close="showModal = false"
      @save="handleSave"
    />

    <!-- Delete Confirmation -->
    <UModal
      v-model:open="showDeleteConfirm"
      :title="t('seller.delete')"
      :description="t('seller.deleteModalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">
              {{ t('seller.delete') }}
            </h3>
          </template>

          <p>{{ t('seller.deleteConfirm') }}</p>
          <p class="font-medium mt-2">
            {{ deletingSellerItem?.storeName || deletingSellerItem?.username }}
          </p>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton
                color="neutral"
                variant="outline"
                @click="showDeleteConfirm = false"
              >
                {{ t('common.cancel') }}
              </UButton>
              <UButton
                color="error"
                :loading="deleting"
                @click="handleDelete"
              >
                {{ t('common.delete') }}
              </UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>
  </div>
</template>
