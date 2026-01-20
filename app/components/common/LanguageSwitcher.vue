<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()

const availableLocales = computed(() => {
  return locales.value.filter(l => typeof l !== 'string')
})

const currentLocale = computed(() => {
  return availableLocales.value.find(l => l.code === locale.value)
})

const items = computed(() => {
  return availableLocales.value.map(l => ({
    label: l.name,
    icon: locale.value === l.code ? 'i-lucide-check' : undefined,
    onSelect: () => setLocale(l.code)
  }))
})
</script>

<template>
  <UDropdownMenu :items="items">
    <UButton
      color="neutral"
      variant="ghost"
      icon="i-lucide-languages"
      :label="currentLocale?.name"
      trailing-icon="i-lucide-chevron-down"
    />
  </UDropdownMenu>
</template>
