<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const tierName = computed(() => route.params.name as string)

// Fetch all tiers
const { data: tiers, pending, error } = await useFetch<any[]>('/api/tiers', {
  default: () => []
})

// Find the current tier reactively based on route param
const tier = computed(() => {
  if (!tiers.value) return null
  return tiers.value.find(t => t.name === tierName.value)
})
</script>

<template>
  <UContainer class="py-8">
    <div v-if="pending" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <div v-else-if="error || !tier" class="text-center py-12">
      <UIcon name="i-lucide-alert-circle" class="w-12 h-12 text-red-400 mx-auto mb-3" />
      <p class="text-gray-500">Tier not found</p>
      <NuxtLink to="/settings" class="text-primary-500 hover:underline mt-2 inline-block">
        {{ t('nav.settings') }}
      </NuxtLink>
    </div>

    <template v-else>
      <SellerList
        :tier-config-id="tier.id"
        :tier-name="tier.displayName"
        :tier-description="tier.description"
        :tier-icon="tier.icon"
        :tier-color="tier.color"
      />
    </template>
  </UContainer>
</template>
