interface SettingsResponse {
  ebay: {
    deviceCount: number
    activeDeviceCount: number
    hasActiveDevices: boolean
  }
  notifications: {
    slack: {
      webhookUrl: string
      enabled: boolean
    }
    line: {
      hasToken: boolean
      enabled: boolean
    }
  }
  proxy: {
    url: string
    username: string
    hasPassword: boolean
    enabled: boolean
  }
  monitoring: {
    nightModeStart: string
    nightModeEnd: string
    maxDailyApiCalls: number
    apiUsage: {
      used: number
      limit: number
      remaining: number
      resetAt: string | null
      percentUsed: number
    }
  }
  // Cron service settings
  cronService: string | null
  qstashToken: string | null
  qstashSigningKey: string | null
  cronJobOrgApiKey: string | null
  cronCallbackUrl: string
  updatedAt: string
}

export function useSettings() {
  const settings = ref<SettingsResponse | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const saving = ref(false)

  async function fetchSettings() {
    loading.value = true
    error.value = null
    try {
      settings.value = await $fetch<SettingsResponse>('/api/settings')
    } catch (e: any) {
      error.value = e.message || 'Failed to fetch settings'
    } finally {
      loading.value = false
    }
  }

  async function updateSettings(data: Record<string, any>) {
    saving.value = true
    error.value = null
    try {
      await $fetch('/api/settings', {
        method: 'PUT',
        body: data
      })
      // Refresh settings after update
      await fetchSettings()
      return true
    } catch (e: any) {
      error.value = e.data?.message || e.message || 'Failed to save settings'
      return false
    } finally {
      saving.value = false
    }
  }

  async function testNotification(channel: 'slack' | 'line') {
    try {
      await $fetch('/api/settings/test-notification', {
        method: 'POST',
        body: { channel }
      })
      return { success: true }
    } catch (e: any) {
      return {
        success: false,
        error: e.data?.message || e.message || 'Test failed'
      }
    }
  }

  async function testProxy() {
    try {
      const result = await $fetch<{ success: boolean; message: string }>('/api/settings/test-proxy', {
        method: 'POST'
      })
      return { success: true, message: result.message }
    } catch (e: any) {
      return {
        success: false,
        error: e.data?.message || e.message || 'Proxy test failed'
      }
    }
  }

  return {
    settings,
    loading,
    error,
    saving,
    fetchSettings,
    updateSettings,
    testNotification,
    testProxy
  }
}
