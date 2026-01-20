<script setup lang="ts">
import type { Tier, Seller, CreateSellerData, UpdateSellerData } from '~/composables/useSellers'

interface TierConfig {
  id: string
  name: string
  displayName: string
  isActive: boolean
  priority: number
}

const props = defineProps<{
  seller?: Seller | null
  tier?: Tier
  tierConfigId?: string
}>()

const emit = defineEmits<{
  close: []
  save: [data: CreateSellerData | UpdateSellerData]
}>()

const { t } = useI18n()

const isEditing = computed(() => !!props.seller)

// Fetch dynamic tiers for dropdown
const { data: dynamicTiers } = await useFetch<TierConfig[]>('/api/tiers', {
  default: () => []
})

// Form state
const form = reactive({
  username: '',
  storeName: '',
  tier: 'TIER_2' as Tier,
  tierConfigId: null as string | null,
  minPrice: null as number | null,
  maxPrice: null as number | null,
  isActive: true
})

// Initialize form when seller changes
watch(() => props.seller, (seller) => {
  if (seller) {
    form.username = seller.username
    form.storeName = seller.storeName || ''
    form.tier = seller.tier
    form.tierConfigId = seller.tierConfigId || null
    form.minPrice = seller.minPrice
    form.maxPrice = seller.maxPrice
    form.isActive = seller.isActive
  } else {
    // Reset form for new seller
    form.username = ''
    form.storeName = ''
    form.tier = props.tier || 'TIER_2'
    form.tierConfigId = props.tierConfigId || null
    form.minPrice = null
    form.maxPrice = null
    form.isActive = true
  }
}, { immediate: true })

// Tier options - use dynamic tiers if available, fall back to legacy
const tierOptions = computed(() => {
  const activeTiers = (dynamicTiers.value || [])
    .filter(t => t.isActive)
    .sort((a, b) => a.priority - b.priority)

  if (activeTiers.length > 0) {
    return activeTiers.map(t => ({
      value: t.id,
      label: t.displayName
    }))
  }

  // Fallback to legacy tiers
  return [
    { value: 'TIER_1', label: 'Tier 1' },
    { value: 'TIER_2', label: 'Tier 2' },
    { value: 'TIER_3', label: 'Tier 3' }
  ]
})

// Check if using dynamic tiers
const useDynamicTiers = computed(() => {
  return (dynamicTiers.value || []).filter(t => t.isActive).length > 0
})

// Selected tier value (either tierConfigId or legacy tier)
const selectedTier = computed({
  get: () => form.tierConfigId || form.tier,
  set: (value: string) => {
    if (useDynamicTiers.value) {
      form.tierConfigId = value
      form.tier = 'TIER_2' // Keep a default for legacy field
    } else {
      form.tier = value as Tier
      form.tierConfigId = null
    }
  }
})

// Validation
const errors = reactive({
  username: '',
  minPrice: '',
  maxPrice: ''
})

function validate(): boolean {
  let valid = true
  errors.username = ''
  errors.minPrice = ''
  errors.maxPrice = ''

  if (!form.username.trim()) {
    errors.username = t('errors.validationError')
    valid = false
  }

  if (form.minPrice !== null && form.minPrice < 0) {
    errors.minPrice = t('errors.validationError')
    valid = false
  }

  if (form.maxPrice !== null && form.maxPrice < 0) {
    errors.maxPrice = t('errors.validationError')
    valid = false
  }

  if (form.minPrice !== null && form.maxPrice !== null && form.minPrice > form.maxPrice) {
    errors.maxPrice = t('errors.validationError')
    valid = false
  }

  return valid
}

function handleSubmit() {
  if (!validate()) return

  const data: CreateSellerData | UpdateSellerData = {
    username: form.username.trim(),
    storeName: form.storeName.trim() || undefined,
    tier: form.tier,
    tierConfigId: form.tierConfigId ?? undefined,
    minPrice: form.minPrice ?? undefined,
    maxPrice: form.maxPrice ?? undefined,
    isActive: form.isActive
  }

  emit('save', data)
}
</script>

<template>
  <UModal
    :open="true"
    :title="isEditing ? t('seller.edit') : t('seller.add')"
    :description="t('seller.modalDescription')"
    @update:open="(val) => !val && emit('close')"
  >
    <template #content>
      <UCard>
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="text-lg font-semibold">
              {{ isEditing ? t('seller.edit') : t('seller.add') }}
            </h3>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="emit('close')"
            />
          </div>
        </template>

        <form class="space-y-5" @submit.prevent="handleSubmit">
          <!-- Username -->
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">
              {{ t('seller.username') }} <span class="text-red-500">*</span>
            </label>
            <UInput
              v-model="form.username"
              :placeholder="t('seller.usernamePlaceholder')"
              :disabled="isEditing"
              class="w-full"
            />
            <p v-if="errors.username" class="text-sm text-red-500">{{ errors.username }}</p>
          </div>

          <!-- Store Name -->
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">{{ t('seller.storeName') }}</label>
            <UInput
              v-model="form.storeName"
              :placeholder="t('seller.storeNamePlaceholder')"
              class="w-full"
            />
          </div>

          <!-- Tier -->
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">{{ t('seller.tier') }}</label>
            <USelect
              v-model="selectedTier"
              :options="tierOptions"
              option-attribute="label"
              value-attribute="value"
              class="w-full"
            />
            <p class="text-xs text-gray-500">{{ t('seller.tierDescription') }}</p>
          </div>

          <!-- Price Filters -->
          <div class="grid grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('seller.minPrice') }}</label>
              <UInput
                v-model.number="form.minPrice"
                type="number"
                :placeholder="t('seller.minPricePlaceholder')"
                :min="0"
                class="w-full"
              />
              <p v-if="errors.minPrice" class="text-sm text-red-500">{{ errors.minPrice }}</p>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('seller.maxPrice') }}</label>
              <UInput
                v-model.number="form.maxPrice"
                type="number"
                :placeholder="t('seller.maxPricePlaceholder')"
                :min="0"
                class="w-full"
              />
              <p v-if="errors.maxPrice" class="text-sm text-red-500">{{ errors.maxPrice }}</p>
            </div>
          </div>

          <!-- Active -->
          <div class="flex items-center gap-2">
            <UCheckbox
              v-model="form.isActive"
              :label="t('seller.isActive')"
            />
          </div>
        </form>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="outline"
              @click="emit('close')"
            >
              {{ t('common.cancel') }}
            </UButton>
            <UButton @click="handleSubmit">
              {{ t('common.save') }}
            </UButton>
          </div>
        </template>
      </UCard>
    </template>
  </UModal>
</template>
