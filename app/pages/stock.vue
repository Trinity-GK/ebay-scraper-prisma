<script setup lang="ts">
import type { StockItem } from '~/composables/useStock'

const { t } = useI18n()
const toast = useToast()
const { stockItems, loading, error, pagination, maxItems, fetchStock, removeFromStock, updateNotes } = useStock()

// Search state
const searchQuery = ref('')
const debouncedSearch = ref('')

// Simple debounce for search
let debounceTimeout: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, (newVal) => {
  if (debounceTimeout) clearTimeout(debounceTimeout)
  debounceTimeout = setTimeout(() => {
    debouncedSearch.value = newVal
  }, 300)
})

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingItem = ref<StockItem | null>(null)
const deleting = ref(false)

// Notes editing
const editingNotesId = ref<string | null>(null)
const editingNotesText = ref('')

// Fetch stock on mount
onMounted(() => {
  loadStock()
})

// Watch search changes
watch(debouncedSearch, () => {
  loadStock()
})

async function loadStock(page = 1) {
  await fetchStock({
    page,
    search: debouncedSearch.value || undefined
  })
}

// Handle pagination
function changePage(newPage: number) {
  loadStock(newPage)
}

// Open delete confirmation
function openDeleteConfirm(item: StockItem) {
  deletingItem.value = item
  showDeleteConfirm.value = true
}

// Handle delete
async function handleDelete() {
  if (!deletingItem.value) return

  deleting.value = true
  const success = await removeFromStock(deletingItem.value.id)
  deleting.value = false

  if (success) {
    showDeleteConfirm.value = false
    deletingItem.value = null
    toast.add({
      title: t('common.success'),
      color: 'success'
    })
  } else {
    toast.add({
      title: t('errors.generic'),
      description: error.value || '',
      color: 'error'
    })
  }
}

// Start editing notes
function startEditNotes(item: StockItem) {
  editingNotesId.value = item.id
  editingNotesText.value = item.notes || ''
}

// Save notes
async function saveNotes() {
  if (!editingNotesId.value) return

  const success = await updateNotes(editingNotesId.value, editingNotesText.value)

  if (success) {
    editingNotesId.value = null
    editingNotesText.value = ''
    toast.add({
      title: t('settings.saved'),
      color: 'success'
    })
  } else {
    toast.add({
      title: t('errors.generic'),
      color: 'error'
    })
  }
}

// Cancel editing notes
function cancelEditNotes() {
  editingNotesId.value = null
  editingNotesText.value = ''
}

// Format date/time
function formatDateTime(dateString: string) {
  const date = new Date(dateString)
  return `${(date.getMonth() + 1)}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}
</script>

<template>
  <UContainer class="py-8">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold">{{ t('stock.title') }}</h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          {{ t('stock.description') }}
        </p>
      </div>
      <UBadge color="neutral" variant="subtle" size="lg">
        {{ t('stock.itemsCount', { count: pagination.total }) }}
      </UBadge>
    </div>

    <!-- Search -->
    <div class="mb-6">
      <UInput
        v-model="searchQuery"
        :placeholder="t('common.search')"
        icon="i-lucide-search"
        class="max-w-md"
      />
    </div>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <!-- Error -->
    <UCard v-else-if="error" class="bg-red-50 dark:bg-red-900/20">
      <div class="text-center py-8">
        <UIcon name="i-lucide-alert-circle" class="w-12 h-12 text-red-500 mx-auto mb-4" />
        <p class="text-red-600 dark:text-red-400">{{ error }}</p>
        <UButton class="mt-4" variant="outline" @click="loadStock()">
          {{ t('common.reset') }}
        </UButton>
      </div>
    </UCard>

    <!-- Empty state -->
    <UCard v-else-if="stockItems.length === 0">
      <div class="text-center py-12">
        <UIcon name="i-lucide-bookmark" class="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p class="text-gray-500 dark:text-gray-400">
          {{ t('stock.empty') }}
        </p>
        <p class="text-sm text-gray-400 dark:text-gray-500 mt-1">
          {{ t('stock.emptyDescription') }}
        </p>
      </div>
    </UCard>

    <!-- Stock items table -->
    <UCard v-else class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-gray-200 dark:border-gray-700">
              <th class="text-left py-3 px-4 font-medium text-gray-500">{{ t('seller.title') }}</th>
              <th class="text-left py-3 px-4 font-medium text-gray-500">{{ t('item.title') }}</th>
              <th class="text-right py-3 px-4 font-medium text-gray-500 w-28">{{ t('item.price') }}</th>
              <th class="text-right py-3 px-4 font-medium text-gray-500 w-28">{{ t('item.time') }}</th>
              <th class="text-center py-3 px-4 font-medium text-gray-500 w-20">{{ t('item.photo') }}</th>
              <th class="text-center py-3 px-4 font-medium text-gray-500 w-20">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in stockItems"
              :key="item.id"
              class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
            >
              <td class="py-3 px-4">
                <span class="text-primary">{{ item.sellerName }}</span>
              </td>
              <td class="py-3 px-4">
                <div>
                  <a
                    :href="item.listingUrl"
                    target="_blank"
                    class="hover:text-primary hover:underline line-clamp-2"
                    :title="item.title"
                  >
                    {{ item.title }}
                  </a>
                  <!-- Notes inline -->
                  <div v-if="editingNotesId === item.id" class="mt-2 space-y-2">
                    <UTextarea
                      v-model="editingNotesText"
                      :placeholder="t('stock.notesPlaceholder')"
                      :rows="2"
                      class="w-full text-xs"
                    />
                    <div class="flex justify-end gap-2">
                      <UButton size="xs" variant="ghost" @click="cancelEditNotes">
                        {{ t('common.cancel') }}
                      </UButton>
                      <UButton size="xs" @click="saveNotes">
                        {{ t('common.save') }}
                      </UButton>
                    </div>
                  </div>
                  <div v-else-if="item.notes" class="text-xs text-gray-500 mt-1 bg-gray-50 dark:bg-gray-800 p-1 rounded">
                    {{ item.notes }}
                  </div>
                </div>
              </td>
              <td class="py-3 px-4 text-right font-medium">
                ${{ item.price.toLocaleString() }}
              </td>
              <td class="py-3 px-4 text-right text-gray-500 whitespace-nowrap">
                {{ formatDateTime(item.addedAt) }}
              </td>
              <td class="py-3 px-4 text-center">
                <img
                  v-if="item.images[0]"
                  :src="item.images[0]"
                  :alt="item.title"
                  class="w-14 h-14 object-cover rounded mx-auto"
                >
                <div v-else class="w-14 h-14 bg-gray-100 dark:bg-gray-800 rounded mx-auto flex items-center justify-center">
                  <UIcon name="i-lucide-image" class="w-4 h-4 text-gray-400" />
                </div>
              </td>
              <td class="py-3 px-4 text-center">
                <div class="flex items-center justify-center gap-1">
                  <UButton
                    size="xs"
                    variant="ghost"
                    icon="i-lucide-pencil"
                    @click="startEditNotes(item)"
                  />
                  <UButton
                    size="xs"
                    variant="ghost"
                    color="error"
                    icon="i-lucide-trash-2"
                    @click="openDeleteConfirm(item)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div v-if="pagination.totalPages > 1" class="flex justify-center py-4 border-t border-gray-200 dark:border-gray-700">
        <UPagination
          :model-value="pagination.page"
          :total="pagination.total"
          :page-count="pagination.limit"
          @update:model-value="changePage"
        />
      </div>
    </UCard>

    <!-- Delete Confirmation Modal -->
    <UModal
      v-model:open="showDeleteConfirm"
      :title="t('stock.remove')"
      :description="t('stock.removeModalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">
              {{ t('stock.remove') }}
            </h3>
          </template>

          <p>{{ t('stock.removeConfirm') }}</p>
          <p class="font-medium mt-2 line-clamp-2">
            {{ deletingItem?.title }}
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
  </UContainer>
</template>
