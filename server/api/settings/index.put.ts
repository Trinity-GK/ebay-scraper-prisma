import { updateSettings } from '../../utils/prisma'
import { syncAllTierCronJobs } from '../../utils/tier-cron'

interface UpdateSettingsBody {
  // eBay Device Credentials
  ebayClientId?: string
  ebayDeviceId?: string
  ebayHmacKey?: string
  ebayHmacAlgorithm?: string
  ebayHmacKeyExpiresInDays?: number
  ebayRegistrationDate?: string
  ebayFourPP?: string
  ebayGuid?: string
  // eBay Access Token
  ebayAccessToken?: string
  ebayTokenExpiresAt?: string

  // Notifications - Slack
  slackWebhookUrl?: string
  slackEnabled?: boolean

  // Notifications - LINE
  lineNotifyToken?: string
  lineEnabled?: boolean

  // Proxy
  proxyUrl?: string
  proxyUsername?: string
  proxyPassword?: string
  proxyEnabled?: boolean

  // Monitoring
  nightModeStart?: string
  nightModeEnd?: string
  maxDailyApiCalls?: number

  // Cron service settings
  cronService?: string | null
  qstashToken?: string | null
  qstashSigningKey?: string | null
  cronJobOrgApiKey?: string | null
  cronCallbackUrl?: string | null
}

export default defineEventHandler(async (event) => {
  const body = await readBody<UpdateSettingsBody>(event)

  // Build update object with only provided fields
  const updateData: Record<string, any> = {}

  // eBay Device Credentials
  if (body.ebayClientId !== undefined) updateData.ebayClientId = body.ebayClientId || null
  if (body.ebayDeviceId !== undefined) updateData.ebayDeviceId = body.ebayDeviceId || null
  if (body.ebayHmacKey !== undefined) updateData.ebayHmacKey = body.ebayHmacKey || null
  if (body.ebayHmacAlgorithm !== undefined) updateData.ebayHmacAlgorithm = body.ebayHmacAlgorithm || 'HMACSHA512'
  if (body.ebayHmacKeyExpiresInDays !== undefined) updateData.ebayHmacKeyExpiresInDays = body.ebayHmacKeyExpiresInDays
  if (body.ebayRegistrationDate !== undefined) {
    updateData.ebayRegistrationDate = body.ebayRegistrationDate ? new Date(body.ebayRegistrationDate) : null
  }
  if (body.ebayFourPP !== undefined) updateData.ebayFourPP = body.ebayFourPP || null
  if (body.ebayGuid !== undefined) updateData.ebayGuid = body.ebayGuid || null
  // eBay Access Token
  if (body.ebayAccessToken !== undefined) updateData.ebayAccessToken = body.ebayAccessToken || null
  if (body.ebayTokenExpiresAt !== undefined) {
    updateData.ebayTokenExpiresAt = body.ebayTokenExpiresAt ? new Date(body.ebayTokenExpiresAt) : null
  }

  // Notification settings - Slack
  if (body.slackWebhookUrl !== undefined) updateData.slackWebhookUrl = body.slackWebhookUrl || null
  if (body.slackEnabled !== undefined) updateData.slackEnabled = body.slackEnabled

  // Notification settings - LINE
  if (body.lineNotifyToken !== undefined) updateData.lineNotifyToken = body.lineNotifyToken || null
  if (body.lineEnabled !== undefined) updateData.lineEnabled = body.lineEnabled

  // Proxy settings
  if (body.proxyUrl !== undefined) updateData.proxyUrl = body.proxyUrl || null
  if (body.proxyUsername !== undefined) updateData.proxyUsername = body.proxyUsername || null
  if (body.proxyPassword !== undefined) updateData.proxyPassword = body.proxyPassword || null
  if (body.proxyEnabled !== undefined) updateData.proxyEnabled = body.proxyEnabled

  // Monitoring settings
  if (body.nightModeStart !== undefined) {
    // Validate HH:mm format
    if (!/^\d{2}:\d{2}$/.test(body.nightModeStart)) {
      throw createError({
        statusCode: 400,
        message: 'Invalid nightModeStart format. Use HH:mm'
      })
    }
    updateData.nightModeStart = body.nightModeStart
  }
  if (body.nightModeEnd !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(body.nightModeEnd)) {
      throw createError({
        statusCode: 400,
        message: 'Invalid nightModeEnd format. Use HH:mm'
      })
    }
    updateData.nightModeEnd = body.nightModeEnd
  }
  if (body.maxDailyApiCalls !== undefined) {
    if (body.maxDailyApiCalls < 100 || body.maxDailyApiCalls > 50000) {
      throw createError({
        statusCode: 400,
        message: 'maxDailyApiCalls must be between 100 and 50000'
      })
    }
    updateData.maxDailyApiCalls = body.maxDailyApiCalls
  }

  // Cron service settings
  if (body.cronService !== undefined) {
    // Validate cronService value
    if (body.cronService !== null && !['qstash', 'cronjob'].includes(body.cronService)) {
      throw createError({
        statusCode: 400,
        message: 'Invalid cronService. Must be "qstash", "cronjob", or null'
      })
    }
    updateData.cronService = body.cronService
  }
  if (body.qstashToken !== undefined) updateData.qstashToken = body.qstashToken || null
  if (body.qstashSigningKey !== undefined) updateData.qstashSigningKey = body.qstashSigningKey || null
  if (body.cronJobOrgApiKey !== undefined) updateData.cronJobOrgApiKey = body.cronJobOrgApiKey || null
  if (body.cronCallbackUrl !== undefined) updateData.cronCallbackUrl = body.cronCallbackUrl || null

  // Only update if there are changes
  if (Object.keys(updateData).length === 0) {
    throw createError({
      statusCode: 400,
      message: 'No valid fields provided for update'
    })
  }

  const settings = await updateSettings(updateData)

  // If cron service settings changed, sync all tier cron jobs
  const cronSettingsChanged = body.cronService !== undefined ||
    body.qstashToken !== undefined ||
    body.cronJobOrgApiKey !== undefined ||
    body.cronCallbackUrl !== undefined

  if (cronSettingsChanged) {
    const syncResult = await syncAllTierCronJobs()
    if (!syncResult.success) {
      console.warn('Some tier cron jobs failed to sync:', syncResult.results.filter(r => !r.success))
    }
  }

  return {
    success: true,
    updatedAt: settings.updatedAt
  }
})
