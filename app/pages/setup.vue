<script setup lang="ts">
definePageMeta({
  layout: false
})

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const runtimeConfig = useRuntimeConfig()

// Fetch setup status
const { data: setupStatus, refresh: refreshStatus } = await useFetch('/api/setup/status')

// Current expanded step
const expandedStep = ref<string | null>(null)

// Loading states
const loading = reactive({
  initTiers: false,
  complete: false
})

// Default tier configurations (matching server/api/tiers/init.post.ts)
function gcdCalc(a: number, b: number): number {
  while (b !== 0) {
    const temp = b
    b = a % b
    a = temp
  }
  return a
}

const defaultTierConfigs = [
  {
    name: 'tier1',
    displayName: 'Tier 1',
    description: '高優先度 - 2分毎（日中）/ 60分毎（夜間）',
    color: '#ef4444',
    icon: 'i-lucide-flame',
    priority: 1,
    nightModeStart: '00:30',
    nightModeEnd: '05:30',
    dayInterval: 2,
    nightInterval: 60
  },
  {
    name: 'tier2',
    displayName: 'Tier 2',
    description: '中優先度 - 10分毎（日中）/ 60分毎（夜間）',
    color: '#f59e0b',
    icon: 'i-lucide-star',
    priority: 2,
    nightModeStart: '00:30',
    nightModeEnd: '05:30',
    dayInterval: 10,
    nightInterval: 60
  },
  {
    name: 'tier3',
    displayName: 'Tier 3',
    description: '低優先度 - 2時間毎（常時）',
    color: '#6366f1',
    icon: 'i-lucide-clock',
    priority: 3,
    nightModeStart: '00:30',
    nightModeEnd: '05:30',
    dayInterval: 120,
    nightInterval: 120
  }
]

// Track which default tier to load next (null = none loaded yet)
const currentDefaultTierIndex = ref<number | null>(null)

// Device form
const deviceForm = reactive({
  name: '',
  deviceId: '',
  clientId: 'eBayInc52-907e-4b8a-ba0c-707469bb4d5',
  hmacKey: '',
  fourPP: '',
  guid: '',
  priority: 0
})

// Tier form
const tierForm = reactive({
  name: '',
  displayName: '',
  description: '',
  color: '#6366f1',
  icon: 'i-lucide-star',
  priority: 0,
  dayInterval: 10,
  nightInterval: 60,
  nightModeStart: '00:30', // Night mode starts (JST)
  nightModeEnd: '05:30', // Night mode ends (JST)
  isActive: true
})

// Calculate GCD (Greatest Common Divisor) for optimal cron interval
function gcd(a: number, b: number): number {
  while (b !== 0) {
    const temp = b
    b = a % b
    a = temp
  }
  return a
}

// Computed optimal cron interval based on day and night intervals
const optimalCronInterval = computed(() => {
  return gcd(tierForm.dayInterval, tierForm.nightInterval)
})

// Calculate night mode bar percentages for visual display
const nightModeBarStyle = computed(() => {
  const parseTime = (time: string) => {
    const parts = time.split(':').map(Number)
    const h = parts[0] ?? 0
    const m = parts[1] ?? 0
    return h * 60 + m
  }

  const startMinutes = parseTime(tierForm.nightModeStart)
  const endMinutes = parseTime(tierForm.nightModeEnd)
  const totalMinutes = 24 * 60

  // Calculate percentages
  const startPercent = (startMinutes / totalMinutes) * 100
  const endPercent = (endMinutes / totalMinutes) * 100

  // Handle overnight case (start > end, e.g., 23:00 to 05:00)
  if (startMinutes > endMinutes) {
    // Night spans midnight: from start to 24:00, and from 00:00 to end
    return {
      isOvernight: true as const,
      nightStart1: startPercent,
      nightEnd1: 100,
      nightStart2: 0,
      nightEnd2: endPercent
    }
  }

  return {
    isOvernight: false as const,
    nightStart: startPercent,
    nightEnd: endPercent
  }
})

// Cron service form (simplified - just credentials)
const cronForm = reactive({
  cronService: '' as '' | 'qstash' | 'cronjob',
  callbackUrl: '',
  qstashToken: '',
  qstashSigningKey: '',
  cronJobOrgApiKey: ''
})

// Notification form
const notificationForm = reactive({
  slackWebhookUrl: '',
  slackEnabled: false,
  lineNotifyToken: '',
  lineEnabled: false
})

// Seller form
const sellerForm = reactive({
  username: '',
  storeName: '',
  tierConfigId: ''
})

// Fetch tiers for seller dropdown
const { data: tiers, refresh: refreshTiers } = await useFetch<any[]>('/api/tiers', {
  default: () => []
})

// Fetch devices
const { data: devicesData, refresh: refreshDevices } = await useFetch<{ devices: any[], count: number }>('/api/devices', {
  default: () => ({ devices: [], count: 0 })
})
const devices = computed(() => devicesData.value?.devices || [])

// Fetch settings
const { data: settings, refresh: refreshSettings } = await useFetch<any>('/api/settings', {
  default: () => ({})
})

// Fetch sellers
const { data: sellers, refresh: refreshSellers } = await useFetch<any[]>('/api/sellers', {
  default: () => []
})

// Get default callback URL based on current origin
function getDefaultCallbackUrl() {
  if (import.meta.client) {
    return `${window.location.origin}/api/cron/callback`
  }
  return '/api/cron/callback'
}

// Pre-populate forms from fetched data on page load
function initializeFormsFromData() {
  // Populate cron form from settings
  if (settings.value) {
    cronForm.cronService = settings.value.cronService || ''
    cronForm.callbackUrl = settings.value.cronCallbackUrl || getDefaultCallbackUrl()
    // Don't pre-populate masked API keys - leave empty for user to re-enter if needed
    // The masked value '••••••••' should not be loaded into the form
    cronForm.qstashToken = ''
    cronForm.qstashSigningKey = ''
    cronForm.cronJobOrgApiKey = ''

    // Populate notification form from settings
    notificationForm.slackWebhookUrl = settings.value.slackWebhookUrl || ''
    notificationForm.slackEnabled = settings.value.slackEnabled || false
    // Don't pre-populate masked LINE token
    notificationForm.lineNotifyToken = ''
    notificationForm.lineEnabled = settings.value.lineEnabled || false
  } else {
    // Initialize with default callback URL even if no settings exist
    cronForm.callbackUrl = getDefaultCallbackUrl()
  }
}

// Initialize forms on page load (client-side only)
onMounted(() => {
  initializeFormsFromData()
})

// Example callback URL with tier parameter
const cronCallbackExample = computed(() => {
  if (import.meta.client) {
    return `${window.location.origin}/api/cron/callback?tier=<tier_id>&type=scrape-tier`
  }
  return '/api/cron/callback?tier=<tier_id>&type=scrape-tier'
})

// Check if cron credentials are filled
const hasCronCredentials = computed(() => {
  if (cronForm.cronService === 'qstash') {
    return !!cronForm.qstashToken
  }
  if (cronForm.cronService === 'cronjob') {
    return !!cronForm.cronJobOrgApiKey
  }
  return true
})

// Copy callback URL to clipboard
async function copyCallbackUrl() {
  if (import.meta.client) {
    await navigator.clipboard.writeText(cronForm.callbackUrl)
    toast.add({ title: t('common.copied'), color: 'success' })
  }
}

// Toggle step expansion (data is preloaded on page load)
function toggleStep(step: string) {
  if (expandedStep.value === step) {
    expandedStep.value = null
    return
  }

  expandedStep.value = step

  // Reset tier form state when opening tiers section
  if (step === 'tiers') {
    currentDefaultTierIndex.value = null
    resetTierForm()
  }

  // Refresh tiers when opening seller section to get latest tier list
  if (step === 'seller') {
    refreshTiers()
  }
}

// Reset tier form to defaults
function resetTierForm() {
  tierForm.name = ''
  tierForm.displayName = ''
  tierForm.description = ''
  tierForm.color = '#6366f1'
  tierForm.icon = 'i-lucide-star'
  tierForm.priority = 0
  tierForm.dayInterval = 10
  tierForm.nightInterval = 60
  tierForm.nightModeStart = '00:30'
  tierForm.nightModeEnd = '05:30'
  tierForm.isActive = true
}

// Clear/reset tier defaults mode
function clearTierDefaults() {
  currentDefaultTierIndex.value = null
  resetTierForm()
}

// Skip current step
function skipStep() {
  expandedStep.value = null
}

// Save device
async function saveDevice() {
  try {
    await $fetch('/api/devices', {
      method: 'POST',
      body: deviceForm
    })
    toast.add({ title: t('settings.devices.saveSuccess'), color: 'success' })
    await refreshStatus()
    await refreshDevices()
    deviceForm.name = ''
    deviceForm.deviceId = ''
    deviceForm.hmacKey = ''
    deviceForm.fourPP = ''
    deviceForm.guid = ''
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.devices.saveError'), color: 'error' })
  }
}

// Delete device
async function deleteDevice(id: string) {
  try {
    await $fetch(`/api/devices/${id}`, { method: 'DELETE' })
    toast.add({ title: t('settings.devices.deleteSuccess'), color: 'success' })
    await refreshStatus()
    await refreshDevices()
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.devices.deleteError'), color: 'error' })
  }
}

// Delete tier
async function deleteTier(id: string) {
  try {
    await $fetch(`/api/tiers/${id}`, { method: 'DELETE' })
    toast.add({ title: t('settings.tiers.deleteSuccess'), color: 'success' })
    await refreshStatus()
    await refreshTiers()
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.tiers.deleteError'), color: 'error' })
  }
}

// File input ref
const fileInputRef = ref<HTMLInputElement | null>(null)

function triggerFileUpload() {
  fileInputRef.value?.click()
}

async function handleFileUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  try {
    const text = await file.text()
    const data = JSON.parse(text)

    if (!data.deviceId || !data.hmacKey) {
      toast.add({
        title: t('settings.devices.importError'),
        description: 'Missing required fields: deviceId, hmacKey',
        color: 'error'
      })
      return
    }

    await $fetch('/api/devices', {
      method: 'POST',
      body: {
        name: data.name || file.name.replace('.json', ''),
        deviceId: data.deviceId,
        clientId: data.clientId || 'eBayInc52-907e-4b8a-ba0c-707469bb4d5',
        hmacKey: data.hmacKey,
        fourPP: data.fourPP || data['4pp'] || '',
        guid: data.guid || '',
        priority: data.priority || 0
      }
    })

    toast.add({ title: t('settings.devices.importSuccess'), color: 'success' })
    await refreshStatus()
    expandedStep.value = null
  } catch (e: any) {
    if (e instanceof SyntaxError) {
      toast.add({
        title: t('settings.devices.importError'),
        description: 'Invalid JSON file',
        color: 'error'
      })
    } else {
      toast.add({ title: e.data?.message || t('settings.devices.importError'), color: 'error' })
    }
  } finally {
    input.value = ''
  }
}

// Load default tier into form (instead of saving immediately)
function loadDefaultTier(index: number) {
  if (index < 0 || index >= defaultTierConfigs.length) return

  const config = defaultTierConfigs[index]
  tierForm.name = config.name
  tierForm.displayName = config.displayName
  tierForm.description = config.description
  tierForm.color = config.color
  tierForm.icon = config.icon
  tierForm.priority = config.priority
  tierForm.dayInterval = config.dayInterval
  tierForm.nightInterval = config.nightInterval
  tierForm.nightModeStart = config.nightModeStart
  tierForm.nightModeEnd = config.nightModeEnd
  tierForm.isActive = true

  currentDefaultTierIndex.value = index
}

// Initialize default tiers - now loads first tier into form for review
function initDefaultTiers() {
  loadDefaultTier(0)
  toast.add({
    title: t('setup.steps.tiers.defaultsLoaded'),
    description: t('setup.steps.tiers.reviewAndSave'),
    color: 'info'
  })
}

// Check if there are more default tiers to load
const hasMoreDefaultTiers = computed(() => {
  if (currentDefaultTierIndex.value === null) return false
  return currentDefaultTierIndex.value < defaultTierConfigs.length - 1
})

// Get next default tier name for display
const nextDefaultTierName = computed(() => {
  if (currentDefaultTierIndex.value === null) return null
  const nextIndex = currentDefaultTierIndex.value + 1
  if (nextIndex >= defaultTierConfigs.length) return null
  return defaultTierConfigs[nextIndex].displayName
})

// Save tier
async function saveTier() {
  try {
    await $fetch('/api/tiers', {
      method: 'POST',
      body: {
        name: tierForm.name,
        displayName: tierForm.displayName,
        description: tierForm.description,
        color: tierForm.color,
        icon: tierForm.icon,
        priority: tierForm.priority,
        dayInterval: tierForm.dayInterval,
        nightInterval: tierForm.nightInterval,
        nightModeStart: tierForm.nightModeStart,
        nightModeEnd: tierForm.nightModeEnd,
        cronInterval: optimalCronInterval.value,
        isActive: tierForm.isActive
      }
    })

    toast.add({ title: t('settings.tiers.saveSuccess'), color: 'success' })
    await refreshStatus()
    await refreshTiers()

    // Check if we should load next default tier
    if (hasMoreDefaultTiers.value && currentDefaultTierIndex.value !== null) {
      loadDefaultTier(currentDefaultTierIndex.value + 1)
      toast.add({
        title: t('setup.steps.tiers.nextTierLoaded', { name: tierForm.displayName }),
        color: 'info'
      })
    } else {
      // Reset form and close
      resetTierForm()
      currentDefaultTierIndex.value = null
      expandedStep.value = null
    }
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.tiers.saveError'), color: 'error' })
  }
}

// Save cron service settings
async function saveCronService() {
  try {
    await $fetch('/api/settings', {
      method: 'PUT',
      body: {
        cronService: cronForm.cronService || null,
        cronCallbackUrl: cronForm.callbackUrl || null,
        qstashToken: cronForm.qstashToken || null,
        qstashSigningKey: cronForm.qstashSigningKey || null,
        cronJobOrgApiKey: cronForm.cronJobOrgApiKey || null
      }
    })
    toast.add({ title: t('settings.saved'), color: 'success' })
    await refreshStatus()
    expandedStep.value = null
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.saveError'), color: 'error' })
  }
}

// Save notification settings
async function saveNotifications() {
  try {
    await $fetch('/api/settings/notifications', {
      method: 'PUT',
      body: notificationForm
    })
    toast.add({ title: t('settings.saved'), color: 'success' })
    await refreshStatus()
    expandedStep.value = null
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.saveError'), color: 'error' })
  }
}

// Save seller
async function saveSeller() {
  try {
    await $fetch('/api/sellers', {
      method: 'POST',
      body: {
        username: sellerForm.username,
        storeName: sellerForm.storeName || undefined,
        tierConfigId: sellerForm.tierConfigId || undefined
      }
    })
    toast.add({ title: t('settings.saved'), color: 'success' })
    await refreshStatus()
    sellerForm.username = ''
    sellerForm.storeName = ''
    sellerForm.tierConfigId = ''
    expandedStep.value = null
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('settings.saveError'), color: 'error' })
  }
}

// Complete setup
async function completeSetup() {
  loading.complete = true
  try {
    await $fetch('/api/setup/complete', { method: 'POST' })
    toast.add({ title: t('setup.complete'), color: 'success' })
    await navigateTo('/', { replace: true })
  } catch (e: any) {
    toast.add({ title: e.data?.message || t('errors.generic'), color: 'error' })
  } finally {
    loading.complete = false
  }
}

// Icon options
const iconOptions = [
  { value: 'i-lucide-flame', label: 'Flame' },
  { value: 'i-lucide-star', label: 'Star' },
  { value: 'i-lucide-zap', label: 'Zap' },
  { value: 'i-lucide-trending-up', label: 'Trending' },
  { value: 'i-lucide-crown', label: 'Crown' },
  { value: 'i-lucide-target', label: 'Target' },
  { value: 'i-lucide-eye', label: 'Eye' },
  { value: 'i-lucide-clock', label: 'Clock' },
  { value: 'i-lucide-calendar', label: 'Calendar' },
  { value: 'i-lucide-timer', label: 'Timer' }
]
</script>

<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-950">
    <div class="max-w-2xl mx-auto px-4 py-12">
      <!-- Header -->
      <div class="text-center mb-10">
        <div class="flex justify-center mb-4">
          <div class="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center">
            <UIcon name="i-lucide-shopping-bag" class="w-8 h-8 text-primary" />
          </div>
        </div>
        <h1 class="text-3xl font-bold mb-2">{{ t('setup.title') }}</h1>
        <p class="text-gray-500 dark:text-gray-400">{{ t('setup.subtitle') }}</p>

        <div class="flex justify-center mt-4">
          <CommonLanguageSwitcher />
        </div>
      </div>

      <!-- Required Steps -->
      <div class="mb-8">
        <h2 class="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-4">
          {{ t('setup.requiredSteps') }}
        </h2>

        <!-- Step 1: Device -->
        <UCard class="mb-4" :class="{ 'ring-2 ring-primary': expandedStep === 'device' }">
          <div
            class="flex items-center justify-between cursor-pointer"
            @click="toggleStep('device')"
          >
            <div class="flex items-center gap-4">
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                :class="setupStatus?.steps.device.completed
                  ? 'bg-green-100 dark:bg-green-900/30'
                  : 'bg-gray-100 dark:bg-gray-800'"
              >
                <UIcon
                  :name="setupStatus?.steps.device.completed ? 'i-lucide-check' : 'i-lucide-smartphone'"
                  :class="setupStatus?.steps.device.completed ? 'text-green-600' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div>
                <h3 class="font-semibold">{{ t('setup.steps.device.title') }}</h3>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  {{ setupStatus?.steps.device.completed
                    ? t('setup.steps.device.completed')
                    : t('setup.steps.device.description')
                  }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge color="error" variant="subtle" size="xs">{{ t('setup.steps.device.required') }}</UBadge>
              <UIcon
                :name="expandedStep === 'device' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="w-5 h-5 text-gray-400"
              />
            </div>
          </div>

          <!-- Expanded Device Form -->
          <div v-if="expandedStep === 'device'" class="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div class="space-y-5">
              <!-- Existing devices -->
              <div v-if="devices && devices.length > 0" class="space-y-2">
                <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('setup.steps.device.existingDevices') }}</p>
                <div class="space-y-2">
                  <div
                    v-for="device in devices"
                    :key="device.id"
                    class="flex items-center justify-between p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800"
                  >
                    <div class="flex items-center gap-3">
                      <UIcon name="i-lucide-smartphone" class="w-5 h-5 text-green-600" />
                      <div>
                        <p class="font-medium text-green-900 dark:text-green-100">{{ device.name }}</p>
                        <p class="text-xs text-green-600 dark:text-green-400">{{ device.deviceId.substring(0, 20) }}...</p>
                      </div>
                    </div>
                    <UButton
                      variant="ghost"
                      color="error"
                      size="xs"
                      icon="i-lucide-trash-2"
                      @click="deleteDevice(device.id)"
                    />
                  </div>
                </div>
              </div>

              <input
                ref="fileInputRef"
                type="file"
                accept=".json,application/json"
                class="hidden"
                @change="handleFileUpload"
              />

              <!-- File upload -->
              <div
                class="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center hover:border-primary hover:bg-primary/5 transition-all cursor-pointer"
                @click="triggerFileUpload"
              >
                <UIcon name="i-lucide-upload" class="w-12 h-12 text-gray-400 mx-auto mb-3" />
                <p class="font-medium text-lg">{{ t('setup.steps.device.uploadFile') }}</p>
                <p class="text-sm text-gray-500 mt-1">{{ t('setup.steps.device.uploadHint') }}</p>
              </div>

              <!-- Divider -->
              <div class="relative">
                <div class="absolute inset-0 flex items-center">
                  <div class="w-full border-t border-gray-200 dark:border-gray-700" />
                </div>
                <div class="relative flex justify-center">
                  <span class="bg-white dark:bg-gray-900 px-4 text-sm text-gray-500 font-medium">{{ t('common.or') }}</span>
                </div>
              </div>

              <!-- Manual form -->
              <div class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <UFormField :label="t('settings.devices.name')" class="w-full">
                    <UInput v-model="deviceForm.name" :placeholder="t('settings.devices.namePlaceholder')" class="w-full" />
                  </UFormField>
                  <UFormField :label="t('settings.devices.deviceId')" class="w-full">
                    <UInput v-model="deviceForm.deviceId" :placeholder="t('settings.devices.deviceIdPlaceholder')" class="w-full" />
                  </UFormField>
                </div>

                <UFormField :label="t('settings.devices.hmacKey')" class="w-full">
                  <UInput v-model="deviceForm.hmacKey" type="password" :placeholder="t('settings.devices.hmacKeyPlaceholder')" class="w-full" />
                  <template #hint>
                    <span class="text-xs text-gray-500">{{ t('settings.devices.hmacKeyHint') }}</span>
                  </template>
                </UFormField>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <UFormField :label="t('settings.devices.fourPP')" class="w-full">
                    <UInput v-model="deviceForm.fourPP" :placeholder="t('settings.devices.fourPPPlaceholder')" class="w-full" />
                  </UFormField>
                  <UFormField :label="t('settings.devices.guid')" class="w-full">
                    <UInput v-model="deviceForm.guid" :placeholder="t('settings.devices.guidPlaceholder')" class="w-full" />
                  </UFormField>
                </div>
              </div>

              <div class="flex justify-end pt-2">
                <UButton size="lg" @click="saveDevice">{{ t('common.save') }}</UButton>
              </div>
            </div>
          </div>
        </UCard>

        <!-- Step 2: Cron Service (Required for automated scraping) -->
        <UCard class="mb-4" :class="{ 'ring-2 ring-primary': expandedStep === 'cron' }">
          <div
            class="flex items-center justify-between cursor-pointer"
            @click="toggleStep('cron')"
          >
            <div class="flex items-center gap-4">
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                :class="setupStatus?.steps.cron?.completed
                  ? 'bg-green-100 dark:bg-green-900/30'
                  : 'bg-gray-100 dark:bg-gray-800'"
              >
                <UIcon
                  :name="setupStatus?.steps.cron?.completed ? 'i-lucide-check' : 'i-lucide-clock'"
                  :class="setupStatus?.steps.cron?.completed ? 'text-green-600' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div>
                <h3 class="font-semibold">{{ t('setup.steps.cron.title') }}</h3>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  {{ setupStatus?.steps.cron?.completed
                    ? t('setup.steps.cron.completed', { service: setupStatus?.steps.cron?.service })
                    : t('setup.steps.cron.description')
                  }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge color="error" variant="subtle" size="xs">{{ t('setup.steps.cron.required') }}</UBadge>
              <UIcon
                :name="expandedStep === 'cron' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="w-5 h-5 text-gray-400"
              />
            </div>
          </div>

          <!-- Expanded Cron Form -->
          <div v-if="expandedStep === 'cron'" class="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div class="space-y-5">
              <!-- Service selection with provider cards -->
              <div class="space-y-3">
                <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('setup.steps.cron.selectProvider') }}</p>

                <!-- Provider cards -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <!-- QStash -->
                  <div
                    class="p-4 rounded-lg border-2 cursor-pointer transition-all"
                    :class="cronForm.cronService === 'qstash'
                      ? 'border-primary bg-primary/5'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'"
                    @click="cronForm.cronService = 'qstash'"
                  >
                    <div class="flex items-start justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center justify-center">
                          <UIcon name="i-lucide-zap" class="w-5 h-5 text-red-600 dark:text-red-400" />
                        </div>
                        <div>
                          <p class="font-medium">Upstash QStash</p>
                          <p class="text-xs text-gray-500">{{ t('setup.steps.cron.qstashDesc') }}</p>
                        </div>
                      </div>
                      <div v-if="cronForm.cronService === 'qstash'" class="text-primary">
                        <UIcon name="i-lucide-check-circle" class="w-5 h-5" />
                      </div>
                    </div>
                    <a
                      href="https://console.upstash.com/qstash"
                      target="_blank"
                      class="inline-flex items-center gap-1 mt-3 text-xs text-primary hover:underline"
                      @click.stop
                    >
                      {{ t('setup.steps.cron.getApiKey') }}
                      <UIcon name="i-lucide-external-link" class="w-3 h-3" />
                    </a>
                  </div>

                  <!-- cron-job.org -->
                  <div
                    class="p-4 rounded-lg border-2 cursor-pointer transition-all"
                    :class="cronForm.cronService === 'cronjob'
                      ? 'border-primary bg-primary/5'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'"
                    @click="cronForm.cronService = 'cronjob'"
                  >
                    <div class="flex items-start justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                          <UIcon name="i-lucide-timer" class="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <p class="font-medium">cron-job.org</p>
                          <p class="text-xs text-gray-500">{{ t('setup.steps.cron.cronjobDesc') }}</p>
                        </div>
                      </div>
                      <div v-if="cronForm.cronService === 'cronjob'" class="text-primary">
                        <UIcon name="i-lucide-check-circle" class="w-5 h-5" />
                      </div>
                    </div>
                    <a
                      href="https://console.cron-job.org/settings"
                      target="_blank"
                      class="inline-flex items-center gap-1 mt-3 text-xs text-primary hover:underline"
                      @click.stop
                    >
                      {{ t('setup.steps.cron.getApiKey') }}
                      <UIcon name="i-lucide-external-link" class="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              <!-- Callback URL (editable) -->
              <div v-if="cronForm.cronService" class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg space-y-4">
                <UFormField :label="t('setup.steps.cron.callbackEndpoint')">
                  <div class="flex gap-2">
                    <UInput v-model="cronForm.callbackUrl" class="flex-1 font-mono text-xs" />
                    <UButton variant="ghost" icon="i-lucide-copy" @click="copyCallbackUrl" />
                    <UButton variant="ghost" icon="i-lucide-rotate-ccw" @click="cronForm.callbackUrl = getDefaultCallbackUrl()" />
                  </div>
                  <template #hint>
                    <span class="text-xs text-gray-500">{{ t('setup.steps.cron.callbackEndpointHint') }}</span>
                  </template>
                </UFormField>

                <!-- Example URL -->
                <div class="text-xs text-gray-500 font-mono bg-gray-100 dark:bg-gray-800 p-2 rounded overflow-x-auto">
                  {{ cronCallbackExample }}
                </div>
              </div>

              <!-- QStash fields -->
              <template v-if="cronForm.cronService === 'qstash'">
                <UFormField :label="t('settings.cron.qstashToken')">
                  <UInput v-model="cronForm.qstashToken" type="password" :placeholder="t('settings.cron.qstashTokenPlaceholder')" class="w-full" />
                </UFormField>
                <UFormField :label="t('settings.cron.qstashSigningKey')">
                  <UInput v-model="cronForm.qstashSigningKey" type="password" :placeholder="t('settings.cron.qstashSigningKeyPlaceholder')" class="w-full" />
                  <template #hint>
                    <span class="text-xs text-gray-500">{{ t('setup.steps.cron.signingKeyHint') }}</span>
                  </template>
                </UFormField>
              </template>

              <!-- cron-job.org fields -->
              <template v-if="cronForm.cronService === 'cronjob'">
                <UFormField :label="t('settings.cron.cronJobApiKey')">
                  <UInput v-model="cronForm.cronJobOrgApiKey" type="password" :placeholder="t('settings.cron.cronJobApiKeyPlaceholder')" class="w-full" />
                </UFormField>
              </template>

              <div class="flex justify-end pt-2">
                <UButton size="lg" :disabled="!cronForm.cronService || !hasCronCredentials" @click="saveCronService">{{ t('common.save') }}</UButton>
              </div>
            </div>
          </div>
        </UCard>

        <!-- Step 3: Tiers & Schedules -->
        <UCard class="mb-4" :class="{ 'ring-2 ring-primary': expandedStep === 'tiers' }">
          <div
            class="flex items-center justify-between cursor-pointer"
            @click="toggleStep('tiers')"
          >
            <div class="flex items-center gap-4">
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                :class="setupStatus?.steps.tiers.completed
                  ? 'bg-green-100 dark:bg-green-900/30'
                  : 'bg-gray-100 dark:bg-gray-800'"
              >
                <UIcon
                  :name="setupStatus?.steps.tiers.completed ? 'i-lucide-check' : 'i-lucide-layers'"
                  :class="setupStatus?.steps.tiers.completed ? 'text-green-600' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div>
                <h3 class="font-semibold">{{ t('setup.steps.tiers.title') }}</h3>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  {{ setupStatus?.steps.tiers.completed
                    ? t('setup.steps.tiers.completed', { count: setupStatus?.steps.tiers.count })
                    : t('setup.steps.tiers.description')
                  }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge color="error" variant="subtle" size="xs">{{ t('setup.steps.tiers.required') }}</UBadge>
              <UIcon
                :name="expandedStep === 'tiers' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="w-5 h-5 text-gray-400"
              />
            </div>
          </div>

          <!-- Expanded Tiers Form -->
          <div v-if="expandedStep === 'tiers'" class="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div class="space-y-5">
              <!-- Existing tiers -->
              <div v-if="tiers && tiers.length > 0" class="space-y-2">
                <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('setup.steps.tiers.existingTiers') }}</p>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div
                    v-for="tier in tiers"
                    :key="tier.id"
                    class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700"
                  >
                    <div class="flex items-center gap-3">
                      <div class="w-8 h-8 rounded-full flex items-center justify-center" :style="{ backgroundColor: tier.color + '20' }">
                        <UIcon :name="tier.icon" class="w-4 h-4" :style="{ color: tier.color }" />
                      </div>
                      <div>
                        <p class="font-medium text-sm">{{ tier.displayName }}</p>
                        <p class="text-xs text-gray-500">{{ tier.dayInterval }}m / {{ tier.nightInterval }}m</p>
                      </div>
                    </div>
                    <UButton
                      variant="ghost"
                      color="error"
                      size="xs"
                      icon="i-lucide-trash-2"
                      @click="deleteTier(tier.id)"
                    />
                  </div>
                </div>
              </div>

              <!-- Quick setup -->
              <div class="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="font-medium text-blue-900 dark:text-blue-100">{{ t('setup.steps.tiers.quickSetup') }}</p>
                    <p class="text-sm text-blue-700 dark:text-blue-300 mt-1">{{ t('setup.steps.tiers.quickSetupDesc') }}</p>
                  </div>
                  <UButton
                    v-if="currentDefaultTierIndex === null"
                    variant="solid"
                    color="primary"
                    icon="i-lucide-wand-2"
                    @click="initDefaultTiers"
                  >
                    {{ t('setup.steps.tiers.initDefaults') }}
                  </UButton>
                  <UBadge v-else color="success" variant="subtle" size="lg">
                    <UIcon name="i-lucide-check" class="w-4 h-4 mr-1" />
                    {{ t('setup.steps.tiers.defaultsActive') }}
                  </UBadge>
                </div>
              </div>

              <!-- Current tier indicator when loading defaults -->
              <div v-if="currentDefaultTierIndex !== null" class="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full flex items-center justify-center" :style="{ backgroundColor: tierForm.color + '20' }">
                    <UIcon :name="tierForm.icon" class="w-5 h-5" :style="{ color: tierForm.color }" />
                  </div>
                  <div class="flex-1">
                    <p class="font-medium text-green-900 dark:text-green-100">
                      {{ t('setup.steps.tiers.editingTier', { name: tierForm.displayName }) }}
                    </p>
                    <p class="text-sm text-green-700 dark:text-green-300">
                      {{ t('setup.steps.tiers.tierProgress', { current: (currentDefaultTierIndex ?? 0) + 1, total: defaultTierConfigs.length }) }}
                    </p>
                  </div>
                  <UButton
                    v-if="hasMoreDefaultTiers"
                    variant="ghost"
                    size="sm"
                    icon="i-lucide-skip-forward"
                    @click="loadDefaultTier((currentDefaultTierIndex ?? 0) + 1)"
                  >
                    {{ t('setup.steps.tiers.skipToNext') }}
                  </UButton>
                </div>
              </div>

              <!-- Divider -->
              <div class="relative">
                <div class="absolute inset-0 flex items-center">
                  <div class="w-full border-t border-gray-200 dark:border-gray-700" />
                </div>
                <div class="relative flex justify-center">
                  <span class="bg-white dark:bg-gray-900 px-4 text-sm text-gray-500 font-medium">{{ t('common.or') }}</span>
                </div>
              </div>

              <!-- Manual tier creation -->
              <div class="space-y-4">
                <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('setup.steps.tiers.manualSetup') }}</p>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <UFormField :label="t('settings.tiers.name')" class="w-full">
                    <UInput v-model="tierForm.name" :placeholder="t('settings.tiers.namePlaceholder')" class="w-full" />
                  </UFormField>
                  <UFormField :label="t('settings.tiers.displayName')" class="w-full">
                    <UInput v-model="tierForm.displayName" :placeholder="t('settings.tiers.displayNamePlaceholder')" class="w-full" />
                  </UFormField>
                </div>

                <UFormField :label="t('settings.tiers.descriptionField')" class="w-full">
                  <UInput v-model="tierForm.description" :placeholder="t('settings.tiers.descriptionPlaceholder')" class="w-full" />
                </UFormField>

                <div class="grid grid-cols-3 gap-4">
                  <UFormField :label="t('settings.tiers.color')">
                    <div class="flex items-center gap-2">
                      <input
                        v-model="tierForm.color"
                        type="color"
                        class="w-10 h-10 rounded-lg cursor-pointer border border-gray-200 dark:border-gray-700"
                      />
                      <UInput v-model="tierForm.color" class="flex-1 font-mono text-sm" />
                    </div>
                  </UFormField>
                  <UFormField :label="t('settings.tiers.icon')">
                    <USelect v-model="tierForm.icon" :items="iconOptions" class="w-full" />
                  </UFormField>
                  <UFormField :label="t('settings.tiers.priority')">
                    <UInput v-model.number="tierForm.priority" type="number" min="0" class="w-full" />
                  </UFormField>
                </div>

                <!-- Night Mode Configuration -->
                <div class="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg space-y-4 border border-slate-200 dark:border-slate-700">
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                      <UIcon name="i-lucide-moon" class="w-5 h-5 text-slate-600 dark:text-slate-400" />
                      <p class="font-medium text-slate-900 dark:text-slate-100">{{ t('settings.tiers.nightModeConfig') }}</p>
                    </div>
                    <UBadge color="info" variant="subtle" size="xs">
                      <UIcon name="i-lucide-globe" class="w-3 h-3 mr-1" />
                      JST (UTC+9)
                    </UBadge>
                  </div>

                  <!-- Visual 24-hour bar -->
                  <div class="space-y-2">
                    <div class="flex justify-between text-xs text-gray-500">
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>24:00</span>
                    </div>
                    <div class="relative h-8 bg-amber-100 dark:bg-amber-900/30 rounded-lg overflow-hidden">
                      <!-- Day mode (amber/yellow) is the base -->
                      <!-- Night mode overlay (indigo/blue) -->
                      <template v-if="nightModeBarStyle.isOvernight">
                        <!-- Night spans midnight: two sections -->
                        <div
                          class="absolute top-0 bottom-0 bg-indigo-500/70 dark:bg-indigo-600/70"
                          :style="{ left: `${nightModeBarStyle.nightStart1}%`, right: `${100 - nightModeBarStyle.nightEnd1}%` }"
                        />
                        <div
                          class="absolute top-0 bottom-0 bg-indigo-500/70 dark:bg-indigo-600/70"
                          :style="{ left: `${nightModeBarStyle.nightStart2}%`, right: `${100 - nightModeBarStyle.nightEnd2}%` }"
                        />
                      </template>
                      <template v-else>
                        <!-- Night is a single section -->
                        <div
                          class="absolute top-0 bottom-0 bg-indigo-500/70 dark:bg-indigo-600/70"
                          :style="{ left: `${nightModeBarStyle.nightStart}%`, right: `${100 - nightModeBarStyle.nightEnd}%` }"
                        />
                      </template>
                      <!-- Labels on the bar -->
                      <div class="absolute inset-0 flex items-center justify-center gap-8 text-xs font-medium">
                        <span class="text-amber-800 dark:text-amber-200 flex items-center gap-1">
                          <UIcon name="i-lucide-sun" class="w-3 h-3" />
                          {{ t('settings.tiers.dayMode') }}
                        </span>
                        <span class="text-indigo-100 dark:text-indigo-200 flex items-center gap-1">
                          <UIcon name="i-lucide-moon" class="w-3 h-3" />
                          {{ t('settings.tiers.nightMode') }}
                        </span>
                      </div>
                    </div>
                  </div>

                  <!-- Time inputs -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <UFormField :label="t('settings.tiers.nightModeStart')">
                      <input
                        v-model="tierForm.nightModeStart"
                        type="time"
                        class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-primary focus:border-primary"
                      />
                    </UFormField>
                    <UFormField :label="t('settings.tiers.nightModeEnd')">
                      <input
                        v-model="tierForm.nightModeEnd"
                        type="time"
                        class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-primary focus:border-primary"
                      />
                    </UFormField>
                  </div>

                  <!-- Interval inputs -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <UFormField :label="t('settings.tiers.dayInterval')">
                      <UInput v-model.number="tierForm.dayInterval" type="number" min="1" class="w-full">
                        <template #trailing>
                          <span class="text-gray-500 text-sm">min</span>
                        </template>
                      </UInput>
                      <template #hint>
                        <span class="text-xs text-amber-600 dark:text-amber-400">
                          <UIcon name="i-lucide-sun" class="w-3 h-3 inline" />
                          {{ t('settings.tiers.dayIntervalHint') }}
                        </span>
                      </template>
                    </UFormField>
                    <UFormField :label="t('settings.tiers.nightInterval')">
                      <UInput v-model.number="tierForm.nightInterval" type="number" min="1" class="w-full">
                        <template #trailing>
                          <span class="text-gray-500 text-sm">min</span>
                        </template>
                      </UInput>
                      <template #hint>
                        <span class="text-xs text-indigo-600 dark:text-indigo-400">
                          <UIcon name="i-lucide-moon" class="w-3 h-3 inline" />
                          {{ t('settings.tiers.nightIntervalHint') }}
                        </span>
                      </template>
                    </UFormField>
                  </div>

                  <!-- Optimal cron interval display -->
                  <div class="flex items-center justify-between p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
                    <div class="flex items-center gap-2">
                      <UIcon name="i-lucide-timer" class="w-4 h-4 text-gray-500" />
                      <span class="text-sm text-gray-600 dark:text-gray-400">{{ t('settings.tiers.optimalCronInterval') }}</span>
                    </div>
                    <UBadge color="success" variant="subtle">
                      {{ t('settings.tiers.everyNMinutes', { n: optimalCronInterval }) }}
                    </UBadge>
                  </div>
                </div>
              </div>

              <div class="flex justify-end gap-3 pt-2">
                <UButton
                  v-if="currentDefaultTierIndex !== null"
                  variant="ghost"
                  icon="i-lucide-x"
                  @click="clearTierDefaults"
                >
                  {{ t('common.reset') }}
                </UButton>
                <UButton size="lg" @click="saveTier">
                  <template v-if="hasMoreDefaultTiers">
                    {{ t('setup.steps.tiers.saveAndNext') }}
                    <UIcon name="i-lucide-arrow-right" class="w-4 h-4 ml-1" />
                  </template>
                  <template v-else>
                    {{ t('common.save') }}
                  </template>
                </UButton>
              </div>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Optional Steps -->
      <div class="mb-8">
        <h2 class="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-4">
          {{ t('setup.optionalSteps') }}
        </h2>

        <!-- Step 4: Notifications -->
        <UCard class="mb-4" :class="{ 'ring-2 ring-primary': expandedStep === 'notifications' }">
          <div
            class="flex items-center justify-between cursor-pointer"
            @click="toggleStep('notifications')"
          >
            <div class="flex items-center gap-4">
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                :class="setupStatus?.steps.notifications.completed
                  ? 'bg-green-100 dark:bg-green-900/30'
                  : 'bg-gray-100 dark:bg-gray-800'"
              >
                <UIcon
                  :name="setupStatus?.steps.notifications.completed ? 'i-lucide-check' : 'i-lucide-bell'"
                  :class="setupStatus?.steps.notifications.completed ? 'text-green-600' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div>
                <h3 class="font-semibold">{{ t('setup.steps.notifications.title') }}</h3>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  {{ setupStatus?.steps.notifications.completed
                    ? t('setup.steps.notifications.completed')
                    : t('setup.steps.notifications.description')
                  }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge color="neutral" variant="subtle" size="xs">{{ t('setup.steps.notifications.optional') }}</UBadge>
              <UIcon
                :name="expandedStep === 'notifications' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="w-5 h-5 text-gray-400"
              />
            </div>
          </div>

          <!-- Expanded Notifications Form -->
          <div v-if="expandedStep === 'notifications'" class="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div class="space-y-5">
              <!-- Slack -->
              <div class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg space-y-4">
                <div class="flex items-center gap-2">
                  <UIcon name="i-simple-icons-slack" class="w-5 h-5" />
                  <span class="font-medium">{{ t('settings.notifications.slack') }}</span>
                </div>
                <UFormField :label="t('settings.notifications.slackWebhook')">
                  <UInput v-model="notificationForm.slackWebhookUrl" :placeholder="t('settings.notifications.slackWebhookPlaceholder')" class="w-full" />
                </UFormField>
                <UCheckbox v-model="notificationForm.slackEnabled" :label="t('settings.notifications.slackEnabled')" />
              </div>

              <!-- LINE -->
              <div class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg space-y-4">
                <div class="flex items-center gap-2">
                  <UIcon name="i-simple-icons-line" class="w-5 h-5 text-green-500" />
                  <span class="font-medium">{{ t('settings.notifications.line') }}</span>
                </div>
                <UFormField :label="t('settings.notifications.lineToken')">
                  <UInput v-model="notificationForm.lineNotifyToken" type="password" :placeholder="t('settings.notifications.lineTokenPlaceholder')" class="w-full" />
                </UFormField>
                <UCheckbox v-model="notificationForm.lineEnabled" :label="t('settings.notifications.lineEnabled')" />
              </div>

              <div class="flex justify-between pt-2">
                <UButton variant="ghost" @click="skipStep">{{ t('setup.steps.notifications.skip') }}</UButton>
                <UButton size="lg" @click="saveNotifications">{{ t('common.save') }}</UButton>
              </div>
            </div>
          </div>
        </UCard>

        <!-- Step 5: First Seller -->
        <UCard class="mb-4" :class="{ 'ring-2 ring-primary': expandedStep === 'seller' }">
          <div
            class="flex items-center justify-between cursor-pointer"
            @click="toggleStep('seller')"
          >
            <div class="flex items-center gap-4">
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                :class="setupStatus?.steps.seller.completed
                  ? 'bg-green-100 dark:bg-green-900/30'
                  : 'bg-gray-100 dark:bg-gray-800'"
              >
                <UIcon
                  :name="setupStatus?.steps.seller.completed ? 'i-lucide-check' : 'i-lucide-user'"
                  :class="setupStatus?.steps.seller.completed ? 'text-green-600' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div>
                <h3 class="font-semibold">{{ t('setup.steps.seller.title') }}</h3>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  {{ setupStatus?.steps.seller.completed
                    ? t('setup.steps.seller.completed', { count: setupStatus?.steps.seller.count })
                    : t('setup.steps.seller.description')
                  }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge color="neutral" variant="subtle" size="xs">{{ t('setup.steps.seller.optional') }}</UBadge>
              <UIcon
                :name="expandedStep === 'seller' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="w-5 h-5 text-gray-400"
              />
            </div>
          </div>

          <!-- Expanded Seller Form -->
          <div v-if="expandedStep === 'seller'" class="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div class="space-y-5">
              <UFormField :label="t('seller.username')">
                <UInput v-model="sellerForm.username" :placeholder="t('seller.usernamePlaceholder')" class="w-full" />
              </UFormField>

              <UFormField :label="t('seller.storeName')">
                <UInput v-model="sellerForm.storeName" :placeholder="t('seller.storeNamePlaceholder')" class="w-full" />
              </UFormField>

              <UFormField :label="t('seller.tier')">
                <USelect
                  v-model="sellerForm.tierConfigId"
                  :items="tiers?.map(t => ({ label: t.displayName, value: t.id })) || []"
                  :placeholder="t('settings.cron.selectTier')"
                  class="w-full"
                />
              </UFormField>

              <div class="flex justify-between pt-2">
                <UButton variant="ghost" @click="skipStep">{{ t('setup.steps.seller.skip') }}</UButton>
                <UButton size="lg" :disabled="!sellerForm.username" @click="saveSeller">{{ t('common.save') }}</UButton>
              </div>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Complete Setup -->
      <div class="text-center">
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
          {{ t('setup.completeDescription') }}
        </p>
        <UButton
          v-if="setupStatus?.canComplete"
          size="xl"
          :loading="loading.complete"
          @click="completeSetup"
        >
          {{ t('setup.complete') }}
        </UButton>
        <p v-else class="text-sm text-amber-600 dark:text-amber-400">
          {{ t('setup.requiredSteps') }}: {{ t('setup.steps.device.title') }}, {{ t('setup.steps.cron.title') }}, {{ t('setup.steps.tiers.title') }}
        </p>
      </div>
    </div>
  </div>
</template>
