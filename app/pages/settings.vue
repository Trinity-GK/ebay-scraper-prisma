<script setup lang="ts">
const { t } = useI18n()
const toast = useToast()
const { settings, loading, error, saving, fetchSettings, updateSettings, testNotification } = useSettings()

// Device data
interface Device {
  id: string
  name: string
  deviceId: string
  clientId: string
  fourPP: string
  guid: string
  hmacAlgorithm: string
  hmacKeyExpiresInDays: number
  registrationDate: string
  isActive: boolean
  lastUsedAt: string | null
  lastError: string | null
  lastErrorAt: string | null
  requestCount: number
  errorCount: number
  priority: number
}

// Tier config data
interface TierConfig {
  id: string
  name: string
  displayName: string
  description: string | null
  color: string
  icon: string
  priority: number
  dayInterval: number
  nightInterval: number
  isActive: boolean
  sellerCount: number
}

// External cron schedule data
interface CronSchedule {
  id: string
  service: 'qstash' | 'cronjob'
  name: string
  cron: string
  url: string
  enabled: boolean
  lastRun: string | null
  lastStatus: string | null
  runCount: number
  failCount: number
}

const devices = ref<Device[]>([])
const devicesLoading = ref(false)

const tiers = ref<TierConfig[]>([])
const tiersLoading = ref(false)
const tiersInitializing = ref(false)

const cronSchedules = ref<CronSchedule[]>([])
const cronLoading = ref(false)
const cronServices = ref({ qstash: false, cronjob: false })

// Form states
const notificationForm = reactive({
  lineUserId: '',
  lineToken: '',
  slackWebhookUrl: ''
})

// Cron service form
const cronServiceForm = reactive({
  cronService: '' as '' | 'qstash' | 'cronjob',
  qstashToken: '',
  qstashSigningKey: '',
  cronJobOrgApiKey: '',
  cronCallbackUrl: ''
})

// Device form for add/edit modal
const deviceForm = reactive({
  id: '',
  name: '',
  deviceId: '',
  clientId: 'eBayInc52-907e-4b8a-ba0c-707469bb4d5',
  hmacKey: '',
  fourPP: '',
  guid: '',
  priority: 0
})

// Tier form for add/edit modal
const tierForm = reactive({
  id: '',
  name: '',
  displayName: '',
  description: '',
  color: '#6366f1',
  icon: 'i-lucide-star',
  priority: 0,
  dayInterval: 10,
  nightInterval: 60,
  isActive: true
})

// Cron schedule form for add modal
const scheduleForm = reactive({
  service: 'qstash' as 'qstash' | 'cronjob',
  name: '',
  jobType: 'scrape-tier',
  tierId: '',
  cron: '',
  enabled: true
})

const showDeviceModal = ref(false)
const editingDevice = ref(false)
const deviceSaving = ref(false)

const showTierModal = ref(false)
const editingTier = ref(false)
const tierSaving = ref(false)

const showScheduleModal = ref(false)
const scheduleSaving = ref(false)

const importing = ref(false)
const cronServiceSaving = ref(false)
const switchingCronService = ref<'qstash' | 'cronjob' | null>(null)
const testingSlack = ref(false)
const testingLine = ref(false)

// Test notification functions
async function handleTestSlack() {
  testingSlack.value = true
  const result = await testNotification('slack')
  testingSlack.value = false
  if (result.success) {
    toast.add({ title: t('settings.notifications.testSuccess'), color: 'success' })
  } else {
    toast.add({ title: t('settings.notifications.testFailed'), description: result.error, color: 'error' })
  }
}

async function handleTestLine() {
  testingLine.value = true
  const result = await testNotification('line')
  testingLine.value = false
  if (result.success) {
    toast.add({ title: t('settings.notifications.testSuccess'), color: 'success' })
  } else {
    toast.add({ title: t('settings.notifications.testFailed'), description: result.error, color: 'error' })
  }
}

// Fetch devices
async function fetchDevices() {
  devicesLoading.value = true
  try {
    const response = await $fetch<{ devices: Device[] }>('/api/devices')
    devices.value = response.devices
  } catch (err) {
    console.error('Failed to fetch devices:', err)
  } finally {
    devicesLoading.value = false
  }
}

// Fetch tiers
async function fetchTiers() {
  tiersLoading.value = true
  try {
    const response = await $fetch<TierConfig[]>('/api/tiers')
    tiers.value = response
  } catch (err) {
    console.error('Failed to fetch tiers:', err)
  } finally {
    tiersLoading.value = false
  }
}

// Fetch cron schedules from external services
async function fetchCronSchedules() {
  cronLoading.value = true
  try {
    const response = await $fetch<{ schedules: CronSchedule[], services: { qstash: boolean, cronjob: boolean } }>('/api/cron-services/schedules')
    cronSchedules.value = response.schedules
    cronServices.value = response.services
  } catch (err) {
    console.error('Failed to fetch cron schedules:', err)
  } finally {
    cronLoading.value = false
  }
}

// Load settings, devices, tiers, and cron schedules on mount
onMounted(async () => {
  await Promise.all([fetchSettings(), fetchDevices(), fetchTiers(), fetchCronSchedules()])
  if (settings.value) {
    notificationForm.slackWebhookUrl = settings.value.notifications.slack.webhookUrl
    // Populate cron service form with actual values
    cronServiceForm.cronCallbackUrl = settings.value.cronCallbackUrl || ''
    cronServiceForm.qstashToken = settings.value.qstashToken || ''
    cronServiceForm.qstashSigningKey = settings.value.qstashSigningKey || ''
    cronServiceForm.cronJobOrgApiKey = settings.value.cronJobOrgApiKey || ''
    const cronService = settings.value.cronService
    cronServiceForm.cronService = (cronService === 'qstash' || cronService === 'cronjob') ? cronService : ''
  }
})

// Format relative time
function formatRelativeTime(date: string | null | undefined): string {
  if (!date) return t('time.never')
  const d = new Date(date)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return t('time.justNow')
  if (diffMins < 60) return t('time.minutesAgo', { n: diffMins })
  if (diffHours < 24) return t('time.hoursAgo', { n: diffHours })
  return t('time.daysAgo', { n: diffDays })
}

// Save notification settings
async function saveNotificationSettings() {
  const data: Record<string, any> = {
    slackWebhookUrl: notificationForm.slackWebhookUrl,
    slackEnabled: !!notificationForm.slackWebhookUrl
  }

  if (notificationForm.lineToken) {
    data.lineNotifyToken = notificationForm.lineToken
    data.lineEnabled = true
  }

  const success = await updateSettings(data)
  if (success) {
    toast.add({ title: t('settings.saved'), color: 'success' })
    notificationForm.lineToken = ''
  } else {
    toast.add({ title: t('settings.saveError'), description: error.value || '', color: 'error' })
  }
}

// Save cron service settings
async function saveCronServiceSettings() {
  cronServiceSaving.value = true
  try {
    const data: Record<string, any> = {
      cronService: cronServiceForm.cronService || null,
      cronCallbackUrl: cronServiceForm.cronCallbackUrl || null
    }

    if (cronServiceForm.qstashToken) {
      data.qstashToken = cronServiceForm.qstashToken
    }
    if (cronServiceForm.qstashSigningKey) {
      data.qstashSigningKey = cronServiceForm.qstashSigningKey
    }
    if (cronServiceForm.cronJobOrgApiKey) {
      data.cronJobOrgApiKey = cronServiceForm.cronJobOrgApiKey
    }

    const success = await updateSettings(data)
    if (success) {
      toast.add({ title: t('settings.saved'), color: 'success' })
      // Refresh settings to get updated values
      await fetchSettings()
      if (settings.value) {
        cronServiceForm.qstashToken = settings.value.qstashToken || ''
        cronServiceForm.qstashSigningKey = settings.value.qstashSigningKey || ''
        cronServiceForm.cronJobOrgApiKey = settings.value.cronJobOrgApiKey || ''
      }
      // Refresh schedules
      await fetchCronSchedules()
    } else {
      toast.add({ title: t('settings.saveError'), description: error.value || '', color: 'error' })
    }
  } finally {
    cronServiceSaving.value = false
  }
}

// Device functions
function openAddDeviceModal() {
  editingDevice.value = false
  deviceForm.id = ''
  deviceForm.name = ''
  deviceForm.deviceId = ''
  deviceForm.clientId = 'eBayInc52-907e-4b8a-ba0c-707469bb4d5'
  deviceForm.hmacKey = ''
  deviceForm.fourPP = ''
  deviceForm.guid = ''
  deviceForm.priority = 0
  showDeviceModal.value = true
}

function openEditDeviceModal(device: Device) {
  editingDevice.value = true
  deviceForm.id = device.id
  deviceForm.name = device.name
  deviceForm.deviceId = device.deviceId
  deviceForm.clientId = device.clientId
  deviceForm.hmacKey = ''
  deviceForm.fourPP = device.fourPP
  deviceForm.guid = device.guid
  deviceForm.priority = device.priority
  showDeviceModal.value = true
}

async function saveDevice() {
  if (!deviceForm.name || !deviceForm.deviceId || (!editingDevice.value && !deviceForm.hmacKey) || !deviceForm.fourPP || !deviceForm.guid) {
    toast.add({ title: t('settings.devices.saveError'), description: t('common.requiredFields'), color: 'error' })
    return
  }

  deviceSaving.value = true
  try {
    if (editingDevice.value) {
      const updateData: Record<string, any> = {
        name: deviceForm.name,
        clientId: deviceForm.clientId,
        fourPP: deviceForm.fourPP,
        guid: deviceForm.guid,
        priority: deviceForm.priority
      }
      if (deviceForm.hmacKey) {
        updateData.hmacKey = deviceForm.hmacKey
      }
      await $fetch(`/api/devices/${deviceForm.id}`, { method: 'PUT', body: updateData })
    } else {
      await $fetch('/api/devices', {
        method: 'POST',
        body: {
          name: deviceForm.name,
          deviceId: deviceForm.deviceId,
          clientId: deviceForm.clientId,
          hmacKey: deviceForm.hmacKey,
          fourPP: deviceForm.fourPP,
          guid: deviceForm.guid,
          priority: deviceForm.priority
        }
      })
    }

    toast.add({ title: t('settings.devices.saveSuccess'), color: 'success' })
    showDeviceModal.value = false
    await fetchDevices()
  } catch (err: any) {
    toast.add({ title: t('settings.devices.saveError'), description: err.data?.message || String(err), color: 'error' })
  } finally {
    deviceSaving.value = false
  }
}

async function deleteDevice(device: Device) {
  if (!confirm(t('settings.devices.deleteConfirm'))) return
  try {
    await $fetch(`/api/devices/${device.id}`, { method: 'DELETE' })
    toast.add({ title: t('settings.devices.deleteSuccess'), color: 'success' })
    await fetchDevices()
  } catch (err: any) {
    toast.add({ title: t('settings.devices.deleteError'), description: err.data?.message || String(err), color: 'error' })
  }
}

async function toggleDeviceActive(device: Device) {
  try {
    await $fetch(`/api/devices/${device.id}`, { method: 'PUT', body: { isActive: !device.isActive } })
    await fetchDevices()
  } catch (err: any) {
    toast.add({ title: t('common.updateFailed'), description: err.data?.message || String(err), color: 'error' })
  }
}

async function importFromFile() {
  importing.value = true
  try {
    const result = await $fetch('/api/settings/import-credentials', { method: 'POST' })
    if (result.success) {
      toast.add({ title: t('settings.devices.importSuccess'), color: 'success' })
      await fetchDevices()
    }
  } catch (err: any) {
    toast.add({ title: t('settings.devices.importError'), description: err.data?.message || String(err), color: 'error' })
  } finally {
    importing.value = false
  }
}

// Tier functions
async function initDefaultTiers() {
  tiersInitializing.value = true
  try {
    const result = await $fetch<{ success: boolean; created: string[]; skipped: string[] }>('/api/tiers/init', { method: 'POST' })
    if (result.success) {
      toast.add({ title: t('settings.tiers.initSuccess'), description: `${t('common.created')}: ${result.created.length}, ${t('common.skipped')}: ${result.skipped.length}`, color: 'success' })
      // Reload both tiers and cron schedules (init creates cron jobs)
      await Promise.all([fetchTiers(), fetchCronSchedules()])
    }
  } catch (err: any) {
    toast.add({ title: t('settings.tiers.initError'), description: err.data?.message || String(err), color: 'error' })
  } finally {
    tiersInitializing.value = false
  }
}

function openAddTierModal() {
  editingTier.value = false
  tierForm.id = ''
  tierForm.name = ''
  tierForm.displayName = ''
  tierForm.description = ''
  tierForm.color = '#6366f1'
  tierForm.icon = 'i-lucide-star'
  tierForm.priority = 0
  tierForm.dayInterval = 10
  tierForm.nightInterval = 60
  tierForm.isActive = true
  showTierModal.value = true
}

function openEditTierModal(tier: TierConfig) {
  editingTier.value = true
  tierForm.id = tier.id
  tierForm.name = tier.name
  tierForm.displayName = tier.displayName
  tierForm.description = tier.description || ''
  tierForm.color = tier.color
  tierForm.icon = tier.icon
  tierForm.priority = tier.priority
  tierForm.dayInterval = tier.dayInterval
  tierForm.nightInterval = tier.nightInterval
  tierForm.isActive = tier.isActive
  showTierModal.value = true
}

async function saveTier() {
  if (!tierForm.name || !tierForm.displayName) {
    toast.add({ title: t('settings.tiers.saveError'), description: t('settings.tiers.nameRequired'), color: 'error' })
    return
  }

  tierSaving.value = true
  try {
    if (editingTier.value) {
      await $fetch(`/api/tiers/${tierForm.id}`, {
        method: 'PUT',
        body: {
          name: tierForm.name,
          displayName: tierForm.displayName,
          description: tierForm.description || null,
          color: tierForm.color,
          icon: tierForm.icon,
          priority: tierForm.priority,
          dayInterval: tierForm.dayInterval,
          nightInterval: tierForm.nightInterval,
          isActive: tierForm.isActive
        }
      })
    } else {
      await $fetch('/api/tiers', {
        method: 'POST',
        body: {
          name: tierForm.name,
          displayName: tierForm.displayName,
          description: tierForm.description || null,
          color: tierForm.color,
          icon: tierForm.icon,
          priority: tierForm.priority,
          dayInterval: tierForm.dayInterval,
          nightInterval: tierForm.nightInterval,
          isActive: tierForm.isActive
        }
      })
    }

    toast.add({ title: t('settings.tiers.saveSuccess'), color: 'success' })
    showTierModal.value = false
    // Reload both tiers and cron schedules (tier save syncs cron jobs)
    await Promise.all([fetchTiers(), fetchCronSchedules()])
  } catch (err: any) {
    toast.add({ title: t('settings.tiers.saveError'), description: err.data?.message || String(err), color: 'error' })
  } finally {
    tierSaving.value = false
  }
}

async function deleteTier(tier: TierConfig) {
  if (!confirm(t('settings.tiers.deleteConfirm'))) return
  try {
    await $fetch(`/api/tiers/${tier.id}`, { method: 'DELETE' })
    toast.add({ title: t('settings.tiers.deleteSuccess'), color: 'success' })
    // Reload both tiers and cron schedules (tier delete removes cron job)
    await Promise.all([fetchTiers(), fetchCronSchedules()])
  } catch (err: any) {
    toast.add({ title: t('settings.tiers.cannotDelete'), description: err.data?.message || String(err), color: 'error' })
  }
}

// Schedule functions
function openAddScheduleModal() {
  scheduleForm.service = cronServices.value.qstash ? 'qstash' : 'cronjob'
  scheduleForm.name = ''
  scheduleForm.jobType = 'scrape-tier'
  scheduleForm.tierId = tiers.value[0]?.id || ''
  scheduleForm.cron = ''
  scheduleForm.enabled = true
  showScheduleModal.value = true
}

async function saveSchedule() {
  if (!scheduleForm.name || !scheduleForm.cron) {
    toast.add({ title: t('settings.cron.saveError'), description: t('settings.cron.nameAndCronRequired'), color: 'error' })
    return
  }
  if (!scheduleForm.tierId) {
    toast.add({ title: t('settings.cron.saveError'), description: t('settings.cron.tierRequired'), color: 'error' })
    return
  }

  scheduleSaving.value = true
  try {
    await $fetch('/api/cron-services/schedules', {
      method: 'POST',
      body: {
        service: scheduleForm.service,
        name: scheduleForm.name,
        cron: scheduleForm.cron,
        jobType: 'scrape-tier',
        tierId: scheduleForm.tierId,
        enabled: scheduleForm.enabled
      }
    })

    toast.add({ title: t('settings.cron.saveSuccess'), color: 'success' })
    showScheduleModal.value = false
    await fetchCronSchedules()
  } catch (err: any) {
    toast.add({ title: t('settings.cron.saveError'), description: err.data?.message || String(err), color: 'error' })
  } finally {
    scheduleSaving.value = false
  }
}

async function deleteSchedule(schedule: CronSchedule) {
  if (!confirm(t('settings.cron.deleteConfirm'))) return
  try {
    await $fetch(`/api/cron-services/${schedule.id}?service=${schedule.service}`, { method: 'DELETE' })
    toast.add({ title: t('settings.cron.deleteSuccess'), color: 'success' })
    await fetchCronSchedules()
  } catch (err: any) {
    toast.add({ title: t('settings.cron.deleteError'), description: err.data?.message || String(err), color: 'error' })
  }
}

async function toggleScheduleEnabled(schedule: CronSchedule) {
  try {
    await $fetch(`/api/cron-services/${schedule.id}`, {
      method: 'PATCH',
      body: { service: schedule.service, enabled: !schedule.enabled }
    })
    await fetchCronSchedules()
  } catch (err: any) {
    toast.add({ title: t('settings.cron.updateError'), description: err.data?.message || String(err), color: 'error' })
  }
}

function getJobTypeLabel(jobType: string): string {
  return t(`settings.cron.jobTypes.${jobType}`) || jobType
}

// Rate limit modal state
const showRateLimitModal = ref(false)
const rateLimitService = ref<'qstash' | 'cronjob' | null>(null)
const rateLimitPreviousService = ref<string | null>(null)

// Helper to translate error objects from API
function translateError(error: { key: string; params?: Record<string, string> } | string): string {
  if (typeof error === 'string') return error
  return t(error.key, error.params || {})
}

// Switch cron service - deletes jobs from old service, creates on new
async function switchCronService(service: 'qstash' | 'cronjob', skipDelete = false) {
  // Only show initial confirmation if not skipping delete
  if (!skipDelete) {
    const confirmMsg = t('settings.cron.switchConfirm', { service: service === 'qstash' ? 'QStash' : 'cron-job.org' })
    if (!confirm(confirmMsg)) return
  }

  switchingCronService.value = service
  try {
    const result = await $fetch<{
      success: boolean
      rateLimited?: boolean
      previousService: string | null
      newService: string
      deletedFromPrevious?: number
      createdOnNew?: number
      skippedDelete?: boolean
      errors?: Array<{ key: string; params?: Record<string, string> }>
      messageKey?: string
    }>('/api/cron-services/switch', {
      method: 'POST',
      body: { service, skipDelete }
    })

    // Handle rate limit response
    if (result.rateLimited) {
      rateLimitService.value = service
      rateLimitPreviousService.value = result.previousService
      showRateLimitModal.value = true
      return
    }

    if (result.success) {
      toast.add({
        title: t('settings.cron.switchSuccess'),
        description: t('settings.cron.switchDetails', {
          deleted: result.deletedFromPrevious || 0,
          created: result.createdOnNew || 0
        }),
        color: 'success'
      })
    } else {
      // Translate error messages
      const translatedErrors = result.errors?.map(translateError) || []
      toast.add({
        title: t('settings.cron.switchPartial'),
        description: translatedErrors.join(', '),
        color: 'warning'
      })
    }

    // Refresh settings and schedules
    await Promise.all([fetchSettings(), fetchCronSchedules()])
    if (settings.value) {
      cronServiceForm.cronService = settings.value.cronService as '' | 'qstash' | 'cronjob' || ''
    }
  } catch (err: any) {
    // Handle statusMessage as i18n key
    const errorKey = err.data?.statusMessage || err.statusMessage
    const errorMsg = errorKey && errorKey.startsWith('errors.') ? t(errorKey) : (err.data?.message || String(err))
    toast.add({
      title: t('settings.cron.switchError'),
      description: errorMsg,
      color: 'error'
    })
  } finally {
    switchingCronService.value = null
  }
}

// Continue switch after rate limit (skip delete)
async function continueAfterRateLimit() {
  showRateLimitModal.value = false
  if (rateLimitService.value) {
    await switchCronService(rateLimitService.value, true)
  }
  rateLimitService.value = null
  rateLimitPreviousService.value = null
}

// Cancel rate limit modal
function cancelRateLimitModal() {
  showRateLimitModal.value = false
  rateLimitService.value = null
  rateLimitPreviousService.value = null
}

const hasAnyCronService = computed(() => cronServices.value.qstash || cronServices.value.cronjob)
const activeCronService = computed(() => settings.value?.cronService || null)
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-8">
      <h1 class="text-2xl font-bold">
        {{ t('settings.title') }}
      </h1>
    </div>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
    </div>

    <div v-else class="space-y-8">
      <!-- eBay Devices Section -->
      <UCard>
        <template #header>
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-lg font-semibold">{{ t('settings.devices.title') }}</h2>
              <p class="text-sm text-gray-500 mt-1">{{ t('settings.devices.description') }}</p>
            </div>
            <div class="flex items-center gap-2">
              <UButton variant="outline" size="sm" :loading="importing" @click="importFromFile">
                <UIcon name="i-lucide-download" class="w-4 h-4 mr-1" />
                {{ t('settings.devices.importFromFile') }}
              </UButton>
              <UButton size="sm" @click="openAddDeviceModal">
                <UIcon name="i-lucide-plus" class="w-4 h-4 mr-1" />
                {{ t('settings.devices.addDevice') }}
              </UButton>
            </div>
          </div>
        </template>

        <div v-if="devicesLoading" class="flex justify-center py-8">
          <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin" />
        </div>

        <div v-else-if="devices.length === 0" class="text-center py-8">
          <UIcon name="i-lucide-smartphone" class="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p class="text-gray-500">{{ t('settings.devices.noDevices') }}</p>
          <p class="text-sm text-gray-400 mt-1">{{ t('settings.devices.noDevicesHint') }}</p>
        </div>

        <div v-else class="divide-y">
          <div v-for="device in devices" :key="device.id" class="py-4 first:pt-0 last:pb-0">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ device.name }}</span>
                  <UBadge :color="device.isActive ? 'success' : 'neutral'" variant="soft" size="xs">
                    {{ device.isActive ? t('common.active') : t('common.inactive') }}
                  </UBadge>
                  <UBadge v-if="device.errorCount > 0" color="error" variant="soft" size="xs">
                    {{ device.errorCount }} {{ t('settings.devices.errorCount') }}
                  </UBadge>
                </div>
                <p class="text-sm text-gray-500 font-mono mt-1">{{ device.deviceId }}</p>
                <div class="flex items-center gap-4 mt-2 text-xs text-gray-400">
                  <span>{{ t('settings.devices.lastUsed') }}: {{ formatRelativeTime(device.lastUsedAt) }}</span>
                  <span>{{ t('settings.devices.requestCount') }}: {{ device.requestCount }}</span>
                  <span>{{ t('settings.devices.priority') }}: {{ device.priority }}</span>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <UButton variant="ghost" size="xs" :color="device.isActive ? 'neutral' : 'success'" @click="toggleDeviceActive(device)">
                  {{ device.isActive ? t('common.disabled') : t('common.enabled') }}
                </UButton>
                <UButton variant="ghost" size="xs" @click="openEditDeviceModal(device)">
                  <UIcon name="i-lucide-edit" class="w-4 h-4" />
                </UButton>
                <UButton variant="ghost" size="xs" color="error" @click="deleteDevice(device)">
                  <UIcon name="i-lucide-trash-2" class="w-4 h-4" />
                </UButton>
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Tier Configuration Section -->
      <UCard>
        <template #header>
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-lg font-semibold">{{ t('settings.tiers.title') }}</h2>
              <p class="text-sm text-gray-500 mt-1">{{ t('settings.tiers.description') }}</p>
            </div>
            <div class="flex items-center gap-2">
              <UButton v-if="tiers.length === 0" variant="outline" size="sm" :loading="tiersInitializing" @click="initDefaultTiers">
                <UIcon name="i-lucide-wand-2" class="w-4 h-4 mr-1" />
                {{ t('settings.tiers.initDefaults') }}
              </UButton>
              <UButton size="sm" @click="openAddTierModal">
                <UIcon name="i-lucide-plus" class="w-4 h-4 mr-1" />
                {{ t('settings.tiers.addTier') }}
              </UButton>
            </div>
          </div>
        </template>

        <div v-if="tiersLoading" class="flex justify-center py-8">
          <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin" />
        </div>

        <div v-else-if="tiers.length === 0" class="text-center py-8">
          <UIcon name="i-lucide-layers" class="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p class="text-gray-500">{{ t('settings.tiers.noTiers') }}</p>
          <p class="text-sm text-gray-400 mt-1">{{ t('settings.tiers.noTiersHint') }}</p>
        </div>

        <div v-else class="divide-y">
          <div v-for="tier in tiers" :key="tier.id" class="py-4 first:pt-0 last:pb-0">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <div class="w-4 h-4 rounded" :style="{ backgroundColor: tier.color }" />
                  <UIcon :name="tier.icon" class="w-4 h-4" />
                  <span class="font-medium">{{ tier.displayName }}</span>
                  <UBadge :color="tier.isActive ? 'success' : 'neutral'" variant="soft" size="xs">
                    {{ tier.isActive ? t('common.active') : t('common.inactive') }}
                  </UBadge>
                </div>
                <p v-if="tier.description" class="text-sm text-gray-500 mt-1">{{ tier.description }}</p>
                <div class="flex items-center gap-4 mt-2 text-xs text-gray-400">
                  <span>{{ t('settings.tiers.priority') }}: {{ tier.priority }}</span>
                  <span>{{ t('settings.tiers.dayInterval') }}: {{ tier.dayInterval }}min</span>
                  <span>{{ t('settings.tiers.nightInterval') }}: {{ tier.nightInterval }}min</span>
                  <span>{{ t('settings.tiers.sellerCount') }}: {{ tier.sellerCount }}</span>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <UButton variant="ghost" size="xs" @click="openEditTierModal(tier)">
                  <UIcon name="i-lucide-edit" class="w-4 h-4" />
                </UButton>
                <UButton variant="ghost" size="xs" color="error" @click="deleteTier(tier)">
                  <UIcon name="i-lucide-trash-2" class="w-4 h-4" />
                </UButton>
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Cron Services Section -->
      <UCard>
        <template #header>
          <div>
            <h2 class="text-lg font-semibold">{{ t('settings.cron.title') }}</h2>
            <p class="text-sm text-gray-500 mt-1">{{ t('settings.cron.description') }}</p>
          </div>
        </template>

        <!-- Service Configuration -->
        <div class="space-y-4 mb-6">
          <h3 class="font-medium">{{ t('settings.cron.serviceConfig') }}</h3>

          <div class="space-y-1.5">
            <label class="block text-sm font-medium">{{ t('settings.cron.callbackUrl') }}</label>
            <UInput v-model="cronServiceForm.cronCallbackUrl" :placeholder="t('settings.cron.callbackUrlPlaceholder')" class="w-full" />
            <p class="text-xs text-gray-400">{{ t('settings.cron.callbackUrlHint') }}</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- QStash -->
            <div class="space-y-3 p-4 border rounded-lg" :class="{ 'border-primary-500 bg-primary-50 dark:bg-primary-900/20': activeCronService === 'qstash' }">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ t('settings.cron.qstash') }}</span>
                  <UBadge v-if="cronServices.qstash" color="success" variant="soft" size="xs">{{ t('common.configured') }}</UBadge>
                  <UBadge v-if="activeCronService === 'qstash'" color="primary" variant="soft" size="xs">{{ t('settings.cron.activeManager') }}</UBadge>
                </div>
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm">{{ t('settings.cron.qstashToken') }}</label>
                <UInput v-model="cronServiceForm.qstashToken" :placeholder="t('settings.cron.qstashTokenPlaceholder')" class="w-full font-mono text-sm" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm">{{ t('settings.cron.qstashSigningKey') }}</label>
                <UInput v-model="cronServiceForm.qstashSigningKey" :placeholder="t('settings.cron.qstashSigningKeyPlaceholder')" class="w-full font-mono text-sm" />
              </div>
              <UButton
                v-if="cronServices.qstash && activeCronService !== 'qstash'"
                variant="outline"
                size="sm"
                class="w-full"
                :loading="switchingCronService === 'qstash'"
                :disabled="switchingCronService !== null"
                @click="switchCronService('qstash')"
              >
                <UIcon name="i-lucide-check-circle" class="w-4 h-4 mr-1" />
                {{ t('settings.cron.setAsManager') }}
              </UButton>
            </div>

            <!-- cron-job.org -->
            <div class="space-y-3 p-4 border rounded-lg" :class="{ 'border-primary-500 bg-primary-50 dark:bg-primary-900/20': activeCronService === 'cronjob' }">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ t('settings.cron.cronjob') }}</span>
                  <UBadge v-if="cronServices.cronjob" color="success" variant="soft" size="xs">{{ t('common.configured') }}</UBadge>
                  <UBadge v-if="activeCronService === 'cronjob'" color="primary" variant="soft" size="xs">{{ t('settings.cron.activeManager') }}</UBadge>
                </div>
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm">{{ t('settings.cron.cronJobApiKey') }}</label>
                <UInput v-model="cronServiceForm.cronJobOrgApiKey" :placeholder="t('settings.cron.cronJobApiKeyPlaceholder')" class="w-full font-mono text-sm" />
              </div>
              <p class="text-xs text-amber-600 dark:text-amber-400">
                <UIcon name="i-lucide-alert-triangle" class="w-3 h-3 inline" />
                {{ t('settings.cron.cronJobRateLimit') }}
              </p>
              <UButton
                v-if="cronServices.cronjob && activeCronService !== 'cronjob'"
                variant="outline"
                size="sm"
                class="w-full"
                :loading="switchingCronService === 'cronjob'"
                :disabled="switchingCronService !== null"
                @click="switchCronService('cronjob')"
              >
                <UIcon name="i-lucide-check-circle" class="w-4 h-4 mr-1" />
                {{ t('settings.cron.setAsManager') }}
              </UButton>
            </div>
          </div>

          <div class="flex justify-end">
            <UButton :loading="cronServiceSaving" @click="saveCronServiceSettings">
              {{ t('common.save') }}
            </UButton>
          </div>
        </div>

        <hr class="my-6 border-gray-200 dark:border-gray-700" />

        <!-- Schedules from External Services -->
        <div>
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-medium">{{ t('settings.cron.schedules') }}</h3>
            <UButton v-if="hasAnyCronService" size="sm" @click="openAddScheduleModal">
              <UIcon name="i-lucide-plus" class="w-4 h-4 mr-1" />
              {{ t('settings.cron.addSchedule') }}
            </UButton>
          </div>

          <div v-if="cronLoading" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin" />
          </div>

          <div v-else-if="!hasAnyCronService" class="text-center py-8">
            <UIcon name="i-lucide-clock" class="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p class="text-gray-500">{{ t('settings.cron.noServiceConfigured') }}</p>
            <p class="text-sm text-gray-400 mt-1">{{ t('settings.cron.noSchedulesHint') }}</p>
          </div>

          <div v-else-if="cronSchedules.length === 0" class="text-center py-8">
            <UIcon name="i-lucide-clock" class="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p class="text-gray-500">{{ t('settings.cron.noSchedules') }}</p>
          </div>

          <div v-else class="divide-y">
            <div v-for="schedule in cronSchedules" :key="schedule.id" class="py-4 first:pt-0 last:pb-0">
              <div class="flex items-start justify-between">
                <div class="flex-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-medium">{{ schedule.name }}</span>
                    <UBadge :color="schedule.enabled ? 'success' : 'neutral'" variant="soft" size="xs">
                      {{ schedule.enabled ? t('common.enabled') : t('common.disabled') }}
                    </UBadge>
                    <UBadge variant="outline" size="xs">{{ schedule.service }}</UBadge>
                  </div>
                  <p class="text-sm text-gray-500 font-mono mt-1">{{ schedule.cron }}</p>
                  <div class="flex items-center gap-4 mt-2 text-xs text-gray-400 flex-wrap">
                    <span>{{ t('settings.cron.lastRun') }}: {{ formatRelativeTime(schedule.lastRun) }}</span>
                    <span v-if="schedule.lastStatus" :class="schedule.lastStatus === 'success' ? 'text-green-500' : 'text-red-500'">
                      {{ schedule.lastStatus }}
                    </span>
                    <span>{{ t('settings.cron.runCount') }}: {{ schedule.runCount }}</span>
                    <span v-if="schedule.failCount > 0" class="text-red-500">
                      {{ t('settings.cron.failCount') }}: {{ schedule.failCount }}
                    </span>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <UButton variant="ghost" size="xs" :color="schedule.enabled ? 'neutral' : 'success'" @click="toggleScheduleEnabled(schedule)">
                    {{ schedule.enabled ? t('common.disabled') : t('common.enabled') }}
                  </UButton>
                  <UButton variant="ghost" size="xs" color="error" @click="deleteSchedule(schedule)">
                    <UIcon name="i-lucide-trash-2" class="w-4 h-4" />
                  </UButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Notification Settings -->
      <UCard>
        <template #header>
          <h2 class="text-lg font-semibold">{{ t('settings.notifications.title') }}</h2>
        </template>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- LINE Settings -->
          <div class="space-y-4 p-4 border rounded-lg">
            <div class="flex items-center justify-between">
              <h3 class="font-medium">{{ t('settings.notifications.line') }}</h3>
              <UBadge v-if="settings?.notifications.line.hasToken" color="success" variant="soft" size="xs">
                {{ t('common.configured') }}
              </UBadge>
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.notifications.lineUserId') }}</label>
              <UInput v-model="notificationForm.lineUserId" :placeholder="t('settings.notifications.lineUserIdPlaceholder')" class="w-full" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.notifications.lineToken') }}</label>
              <UInput v-model="notificationForm.lineToken" type="password" :placeholder="settings?.notifications.line.hasToken ? '••••••••' : t('settings.notifications.lineTokenPlaceholder')" class="w-full" />
            </div>
            <UButton
              variant="outline"
              size="sm"
              :loading="testingLine"
              :disabled="!settings?.notifications.line.hasToken"
              @click="handleTestLine"
            >
              <UIcon name="i-lucide-send" class="w-4 h-4 mr-1" />
              {{ t('settings.notifications.testButton') }}
            </UButton>
          </div>

          <!-- Slack Settings -->
          <div class="space-y-4 p-4 border rounded-lg">
            <div class="flex items-center justify-between">
              <h3 class="font-medium">{{ t('settings.notifications.slack') }}</h3>
              <UBadge v-if="settings?.notifications.slack.webhookUrl" color="success" variant="soft" size="xs">
                {{ t('common.configured') }}
              </UBadge>
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.notifications.slackWebhook') }}</label>
              <UInput v-model="notificationForm.slackWebhookUrl" :placeholder="t('settings.notifications.slackWebhookPlaceholder')" class="w-full" />
            </div>
            <UButton
              variant="outline"
              size="sm"
              :loading="testingSlack"
              :disabled="!settings?.notifications.slack.webhookUrl && !notificationForm.slackWebhookUrl"
              @click="handleTestSlack"
            >
              <UIcon name="i-lucide-send" class="w-4 h-4 mr-1" />
              {{ t('settings.notifications.testButton') }}
            </UButton>
          </div>
        </div>

        <template #footer>
          <div class="flex justify-end">
            <UButton :loading="saving" @click="saveNotificationSettings">
              {{ t('common.save') }}
            </UButton>
          </div>
        </template>
      </UCard>
    </div>

    <!-- Device Modal -->
    <UModal
      v-model:open="showDeviceModal"
      :title="editingDevice ? t('settings.devices.editDevice') : t('settings.devices.addDevice')"
      :description="t('settings.devices.modalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">
              {{ editingDevice ? t('settings.devices.editDevice') : t('settings.devices.addDevice') }}
            </h3>
          </template>

          <div class="space-y-4">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.devices.name') }} *</label>
              <UInput v-model="deviceForm.name" :placeholder="t('settings.devices.namePlaceholder')" class="w-full" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.devices.deviceId') }} *</label>
              <UInput v-model="deviceForm.deviceId" :placeholder="t('settings.devices.deviceIdPlaceholder')" :disabled="editingDevice" class="w-full font-mono" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.devices.clientId') }}</label>
              <UInput v-model="deviceForm.clientId" :placeholder="t('settings.devices.clientIdPlaceholder')" class="w-full font-mono" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.devices.hmacKey') }} {{ editingDevice ? '' : '*' }}</label>
              <UInput v-model="deviceForm.hmacKey" :placeholder="editingDevice ? t('common.leaveBlankToKeep') : t('settings.devices.hmacKeyPlaceholder')" class="w-full font-mono" />
              <p class="text-xs text-gray-400">{{ t('settings.devices.hmacKeyHint') }}</p>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.devices.fourPP') }} *</label>
                <UInput v-model="deviceForm.fourPP" :placeholder="t('settings.devices.fourPPPlaceholder')" class="w-full font-mono" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.devices.guid') }} *</label>
                <UInput v-model="deviceForm.guid" :placeholder="t('settings.devices.guidPlaceholder')" class="w-full font-mono" />
              </div>
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.devices.priority') }}</label>
              <UInput v-model.number="deviceForm.priority" type="number" class="w-full" />
              <p class="text-xs text-gray-400">{{ t('settings.devices.priorityHint') }}</p>
            </div>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton variant="outline" @click="showDeviceModal = false">{{ t('common.cancel') }}</UButton>
              <UButton :loading="deviceSaving" @click="saveDevice">{{ t('common.save') }}</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- Tier Modal -->
    <UModal
      v-model:open="showTierModal"
      :title="editingTier ? t('settings.tiers.editTier') : t('settings.tiers.addTier')"
      :description="t('settings.tiers.modalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">
              {{ editingTier ? t('settings.tiers.editTier') : t('settings.tiers.addTier') }}
            </h3>
          </template>

          <div class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.name') }} *</label>
                <UInput v-model="tierForm.name" :placeholder="t('settings.tiers.namePlaceholder')" :disabled="editingTier" class="w-full font-mono" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.displayName') }} *</label>
                <UInput v-model="tierForm.displayName" :placeholder="t('settings.tiers.displayNamePlaceholder')" class="w-full" />
              </div>
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.tiers.descriptionField') }}</label>
              <UInput v-model="tierForm.description" :placeholder="t('settings.tiers.descriptionPlaceholder')" class="w-full" />
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.color') }}</label>
                <div class="flex items-center gap-2">
                  <input type="color" v-model="tierForm.color" class="w-10 h-10 rounded border cursor-pointer" />
                  <UInput v-model="tierForm.color" class="flex-1 font-mono" />
                </div>
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.icon') }}</label>
                <UInput v-model="tierForm.icon" placeholder="i-lucide-star" class="w-full font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.priority') }}</label>
                <UInput v-model.number="tierForm.priority" type="number" class="w-full" />
                <p class="text-xs text-gray-400">{{ t('settings.tiers.priorityHint') }}</p>
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.dayInterval') }}</label>
                <UInput v-model.number="tierForm.dayInterval" type="number" class="w-full" />
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium">{{ t('settings.tiers.nightInterval') }}</label>
                <UInput v-model.number="tierForm.nightInterval" type="number" class="w-full" />
              </div>
            </div>
            <label class="flex items-center gap-2">
              <UCheckbox v-model="tierForm.isActive" />
              <span class="text-sm">{{ t('settings.tiers.isActive') }}</span>
            </label>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton variant="outline" @click="showTierModal = false">{{ t('common.cancel') }}</UButton>
              <UButton :loading="tierSaving" @click="saveTier">{{ t('common.save') }}</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- Schedule Modal -->
    <UModal
      v-model:open="showScheduleModal"
      :title="t('settings.cron.addSchedule')"
      :description="t('settings.cron.scheduleModalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">{{ t('settings.cron.addSchedule') }}</h3>
          </template>

          <div class="space-y-4">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.cron.selectService') }} *</label>
              <USelect v-model="scheduleForm.service" :items="[
                { label: t('settings.cron.qstash'), value: 'qstash', disabled: !cronServices.qstash },
                { label: t('settings.cron.cronjob'), value: 'cronjob', disabled: !cronServices.cronjob }
              ]" class="w-full" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.cron.name') }} *</label>
              <UInput v-model="scheduleForm.name" :placeholder="t('settings.cron.namePlaceholder')" class="w-full font-mono" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.cron.selectTier') }} *</label>
              <USelect v-model="scheduleForm.tierId" :items="tiers.map(t => ({ label: t.displayName, value: t.id }))" class="w-full" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium">{{ t('settings.cron.cronExpression') }} *</label>
              <UInput v-model="scheduleForm.cron" :placeholder="t('settings.cron.cronExpressionPlaceholder')" class="w-full font-mono" />
              <p class="text-xs text-gray-400">{{ t('settings.cron.cronExpressionHint') }}</p>
            </div>
            <label class="flex items-center gap-2">
              <UCheckbox v-model="scheduleForm.enabled" />
              <span class="text-sm">{{ t('settings.cron.enabled') }}</span>
            </label>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton variant="outline" @click="showScheduleModal = false">{{ t('common.cancel') }}</UButton>
              <UButton :loading="scheduleSaving" @click="saveSchedule">{{ t('common.save') }}</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- Rate Limit Modal -->
    <UModal
      v-model:open="showRateLimitModal"
      :title="t('settings.cron.rateLimitTitle')"
      :description="t('settings.cron.rateLimitModalDescription')"
    >
      <template #content>
        <UCard>
          <template #header>
            <div class="flex items-center gap-2">
              <UIcon name="i-lucide-alert-triangle" class="w-5 h-5 text-amber-500" />
              <h3 class="text-lg font-semibold">{{ t('settings.cron.rateLimitTitle') }}</h3>
            </div>
          </template>

          <div class="space-y-4">
            <p class="text-gray-600 dark:text-gray-300">
              {{ t('settings.cron.rateLimitMessage', { service: rateLimitPreviousService === 'cronjob' ? 'cron-job.org' : 'QStash' }) }}
            </p>
            <p class="text-sm text-gray-500">
              {{ t('settings.cron.rateLimitHint') }}
            </p>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton variant="outline" @click="cancelRateLimitModal">{{ t('common.cancel') }}</UButton>
              <UButton color="primary" @click="continueAfterRateLimit">{{ t('settings.cron.continueAnyway') }}</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>
  </UContainer>
</template>
