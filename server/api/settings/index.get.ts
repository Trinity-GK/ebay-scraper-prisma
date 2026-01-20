import { getSettings, prisma } from '../../utils/prisma'
import { getApiUsageStats } from '../../utils/rate-limiter'

export default defineEventHandler(async () => {
  const settings = await getSettings()
  const apiUsage = await getApiUsageStats()

  // Get device count for summary
  const deviceCount = await prisma.device.count()
  const activeDeviceCount = await prisma.device.count({ where: { isActive: true } })

  // Return settings
  return {
    // eBay Devices summary (detailed device management via /api/devices)
    ebay: {
      deviceCount,
      activeDeviceCount,
      hasActiveDevices: activeDeviceCount > 0
    },

    // Notifications
    notifications: {
      slack: {
        webhookUrl: settings.slackWebhookUrl || '',
        enabled: settings.slackEnabled
      },
      line: {
        hasToken: !!settings.lineNotifyToken,
        enabled: settings.lineEnabled
      }
    },

    // Proxy
    proxy: {
      url: settings.proxyUrl || '',
      username: settings.proxyUsername || '',
      hasPassword: !!settings.proxyPassword,
      enabled: settings.proxyEnabled
    },

    // Monitoring
    monitoring: {
      nightModeStart: settings.nightModeStart,
      nightModeEnd: settings.nightModeEnd,
      maxDailyApiCalls: settings.maxDailyApiCalls,
      apiUsage
    },

    // Cron services
    cronService: settings.cronService || null,
    qstashToken: settings.qstashToken || '',
    qstashSigningKey: settings.qstashSigningKey || '',
    cronJobOrgApiKey: settings.cronJobOrgApiKey || '',
    cronCallbackUrl: settings.cronCallbackUrl || '',

    updatedAt: settings.updatedAt
  }
})
