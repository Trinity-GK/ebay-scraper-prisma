<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()

// Fetch dynamic tiers
const { data: tiers } = await useFetch('/api/tiers', {
  default: () => []
})

// Navigation items - dynamically built from tiers
const navItems = computed(() => {
  const tierItems = (tiers.value || [])
    .filter((tier: any) => tier.isActive)
    .sort((a: any, b: any) => a.priority - b.priority)
    .map((tier: any) => ({
      label: tier.displayName,
      to: `/tiers/${tier.name}`,
      icon: tier.icon || 'i-lucide-star',
      color: tier.color
    }))

  return [
    ...tierItems,
    { label: t('nav.summary'), to: '/summary', icon: 'i-lucide-list' },
    { label: t('nav.stock'), to: '/stock', icon: 'i-lucide-bookmark' },
    { label: t('nav.settings'), to: '/settings', icon: 'i-lucide-settings' }
  ]
})

// Check if current route matches
function isActive(to: string) {
  return route.path === to
}
</script>

<template>
  <UApp>
    <UHeader>
      <template #left>
        <NuxtLink to="/" class="flex items-center gap-2">
          <UIcon name="i-lucide-shopping-bag" class="w-6 h-6 text-primary" />
          <span class="font-bold text-lg hidden sm:inline">eBay Monitor</span>
        </NuxtLink>

        <!-- Navigation tabs -->
        <nav class="hidden lg:flex items-center gap-0.5 ml-4">
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap"
            :class="isActive(item.to)
              ? 'bg-primary/10 text-primary'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800'"
          >
            <UIcon :name="item.icon" class="w-3.5 h-3.5" />
            {{ item.label }}
          </NuxtLink>
        </nav>
      </template>

      <template #right>
        <CommonLanguageSwitcher />
        <UColorModeButton />
      </template>
    </UHeader>

    <!-- Mobile navigation -->
    <div class="lg:hidden border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 sticky top-0 z-40">
      <nav class="flex overflow-x-auto px-2 py-1.5 gap-0.5">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors"
          :class="isActive(item.to)
            ? 'bg-primary/10 text-primary'
            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800'"
        >
          <UIcon :name="item.icon" class="w-3.5 h-3.5" />
          {{ item.label }}
        </NuxtLink>
      </nav>
    </div>

    <UMain>
      <slot />
    </UMain>
  </UApp>
</template>
