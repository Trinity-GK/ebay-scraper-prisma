<script setup lang="ts">
// Fetch tiers to redirect to the first one
const { data: tiers } = await useFetch('/api/tiers', {
  default: () => []
})

// Redirect to first active tier, or settings if no tiers exist
const firstTier = computed(() => {
  const activeTiers = (tiers.value || [])
    .filter((tier: any) => tier.isActive)
    .sort((a: any, b: any) => a.priority - b.priority)
  return activeTiers[0]
})

if (firstTier.value) {
  await navigateTo(`/tiers/${firstTier.value.name}`, { replace: true })
} else {
  await navigateTo('/settings', { replace: true })
}
</script>

<template>
  <div />
</template>
