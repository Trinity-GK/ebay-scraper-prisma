import { prisma } from '../../utils/prisma'
import { syncAllTierCronJobs } from '../../utils/tier-cron'

export default defineEventHandler(async () => {
  // First, check settings to help debug
  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  const debug = {
    cronService: settings?.cronService || null,
    hasCronJobOrgApiKey: !!settings?.cronJobOrgApiKey,
    hasQstashToken: !!settings?.qstashToken,
    cronCallbackUrl: settings?.cronCallbackUrl || null
  }

  if (!settings?.cronService) {
    return {
      success: false,
      error: 'No cron service configured. Set cronService to "cronjob" or "qstash" in settings.',
      debug
    }
  }

  if (settings.cronService === 'cronjob' && !settings.cronJobOrgApiKey) {
    return {
      success: false,
      error: 'cron-job.org selected but API key not configured',
      debug
    }
  }

  if (settings.cronService === 'qstash' && !settings.qstashToken) {
    return {
      success: false,
      error: 'QStash selected but token not configured',
      debug
    }
  }

  if (!settings.cronCallbackUrl) {
    return {
      success: false,
      error: 'Callback URL not configured',
      debug
    }
  }

  // All checks passed, sync all tiers
  const result = await syncAllTierCronJobs()

  return {
    ...result,
    debug
  }
})
