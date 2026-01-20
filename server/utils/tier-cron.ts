import { prisma } from './prisma'
import { createQStashService } from './qstash'
import { createCronJobOrgService, cronExpressionToSchedule } from './cronjob-org'

interface TierConfig {
  id: string
  name: string
  displayName: string
  cronInterval: number
  isActive: boolean
  externalCronJobId?: string | null
  cronJobService?: string | null
}

/**
 * Sync a tier's cron job with the external cron service.
 * Creates, updates, or deletes the cron job based on tier state.
 */
export async function syncTierCronJob(tier: TierConfig): Promise<{ success: boolean; error?: string; jobId?: string }> {
  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) {
    return { success: false, error: 'Settings not configured' }
  }

  // Determine which cron service to use
  const service = settings.cronService as 'qstash' | 'cronjob' | null
  if (!service) {
    // No cron service configured - remove any existing job reference
    if (tier.externalCronJobId) {
      await prisma.tierConfig.update({
        where: { id: tier.id },
        data: { externalCronJobId: null, cronJobService: null }
      })
    }
    return { success: true }
  }

  // Check if service credentials are configured
  const hasQStash = !!settings.qstashToken
  const hasCronJob = !!settings.cronJobOrgApiKey

  if (service === 'qstash' && !hasQStash) {
    return { success: false, error: 'QStash token not configured' }
  }
  if (service === 'cronjob' && !hasCronJob) {
    return { success: false, error: 'cron-job.org API key not configured' }
  }

  // Build callback URL
  const baseUrl = settings.cronCallbackUrl || ''
  if (!baseUrl) {
    return { success: false, error: 'Callback URL not configured' }
  }

  const callbackUrl = new URL('/api/cron/execute', baseUrl)
  callbackUrl.searchParams.set('jobType', 'scrape-tier')
  callbackUrl.searchParams.set('tierId', tier.id)

  // Build cron expression from interval (e.g., 10 -> "*/10 * * * *")
  const cronExpression = `*/${tier.cronInterval} * * * *`
  // Use ASCII-safe name (tier.name is always ASCII like "tier1")
  const jobName = `${tier.name}-scrape`

  try {
    if (service === 'qstash') {
      return await syncQStashJob(tier, settings.qstashToken!, callbackUrl.toString(), cronExpression, jobName)
    } else {
      return await syncCronJobOrgJob(tier, settings.cronJobOrgApiKey!, callbackUrl.toString(), cronExpression, jobName)
    }
  } catch (error: any) {
    console.error(`Failed to sync cron job for tier ${tier.id}:`, error)
    return { success: false, error: error.message || 'Unknown error' }
  }
}

async function syncQStashJob(
  tier: TierConfig,
  token: string,
  callbackUrl: string,
  cronExpression: string,
  jobName: string
): Promise<{ success: boolean; error?: string; jobId?: string }> {
  const qstash = createQStashService(token)

  // If tier is inactive, delete existing job
  if (!tier.isActive) {
    if (tier.externalCronJobId && tier.cronJobService === 'qstash') {
      try {
        await qstash.deleteSchedule(tier.externalCronJobId)
      } catch {
        // Job might already be deleted
      }
      await prisma.tierConfig.update({
        where: { id: tier.id },
        data: { externalCronJobId: null, cronJobService: null }
      })
    }
    return { success: true }
  }

  // Delete existing job if switching services
  if (tier.externalCronJobId && tier.cronJobService && tier.cronJobService !== 'qstash') {
    await deletePreviousServiceJob(tier)
  }

  // Check if job exists and needs update
  if (tier.externalCronJobId && tier.cronJobService === 'qstash') {
    const existing = await qstash.getSchedule(tier.externalCronJobId)
    if (existing) {
      // QStash doesn't have an update API - need to delete and recreate
      if (existing.cron !== cronExpression || existing.destination !== callbackUrl) {
        await qstash.deleteSchedule(tier.externalCronJobId)
      } else {
        // No changes needed
        return { success: true, jobId: tier.externalCronJobId }
      }
    }
  }

  // Create new schedule - use tierId as externalId for tracking (stable across recreations)
  const schedule = await qstash.createSchedule({
    destination: callbackUrl,
    cron: cronExpression,
    body: JSON.stringify({ jobType: 'scrape-tier', tierId: tier.id, scheduleName: jobName, externalId: tier.id, service: 'qstash' })
  })

  // Update tier with job ID
  await prisma.tierConfig.update({
    where: { id: tier.id },
    data: {
      externalCronJobId: schedule.scheduleId,
      cronJobService: 'qstash'
    }
  })

  return { success: true, jobId: schedule.scheduleId }
}

async function syncCronJobOrgJob(
  tier: TierConfig,
  apiKey: string,
  callbackUrl: string,
  cronExpression: string,
  jobName: string
): Promise<{ success: boolean; error?: string; jobId?: string }> {
  const cronjob = createCronJobOrgService(apiKey)
  const schedule = cronExpressionToSchedule(cronExpression)

  // If tier is inactive, delete or disable existing job
  if (!tier.isActive) {
    if (tier.externalCronJobId && tier.cronJobService === 'cronjob') {
      try {
        await cronjob.disableJob(parseInt(tier.externalCronJobId, 10))
      } catch {
        // Job might already be deleted
      }
    }
    return { success: true }
  }

  // Delete existing job if switching services
  if (tier.externalCronJobId && tier.cronJobService && tier.cronJobService !== 'cronjob') {
    await deletePreviousServiceJob(tier)
  }

  // Check if job exists
  if (tier.externalCronJobId && tier.cronJobService === 'cronjob') {
    const jobId = parseInt(tier.externalCronJobId, 10)
    const existing = await cronjob.getJob(jobId)

    if (existing) {
      // Update existing job
      await cronjob.updateJob(jobId, {
        title: jobName,
        url: callbackUrl,
        enabled: true,
        schedule: {
          timezone: 'Asia/Tokyo',
          ...schedule
        },
        body: JSON.stringify({ jobType: 'scrape-tier', tierId: tier.id, scheduleName: jobName, externalId: tier.externalCronJobId, service: 'cronjob' })
      })
      return { success: true, jobId: tier.externalCronJobId }
    }
  }

  // Create new job (we'll update the body with externalId after we get the jobId)
  const job = await cronjob.createJob({
    title: jobName,
    url: callbackUrl,
    enabled: true,
    schedule: {
      timezone: 'Asia/Tokyo',
      ...schedule
    },
    requestMethod: 'POST',
    body: JSON.stringify({ jobType: 'scrape-tier', tierId: tier.id, scheduleName: jobName, externalId: 'pending', service: 'cronjob' })
  })

  // Update the job body with the actual job ID as externalId
  await cronjob.updateJob(job.jobId, {
    body: JSON.stringify({ jobType: 'scrape-tier', tierId: tier.id, scheduleName: jobName, externalId: String(job.jobId), service: 'cronjob' })
  })

  // Update tier with job ID
  await prisma.tierConfig.update({
    where: { id: tier.id },
    data: {
      externalCronJobId: String(job.jobId),
      cronJobService: 'cronjob'
    }
  })

  // Cache the job for when API rate limits are hit
  await prisma.cronJobCache.upsert({
    where: { id: String(job.jobId) },
    create: {
      id: String(job.jobId),
      service: 'cronjob',
      name: jobName,
      cron: cronExpression,
      url: callbackUrl,
      enabled: true
    },
    update: {
      name: jobName,
      cron: cronExpression,
      url: callbackUrl,
      enabled: true,
      updatedAt: new Date()
    }
  })

  return { success: true, jobId: String(job.jobId) }
}

async function deletePreviousServiceJob(tier: TierConfig): Promise<void> {
  if (!tier.externalCronJobId || !tier.cronJobService) return

  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) return

  try {
    if (tier.cronJobService === 'qstash' && settings.qstashToken) {
      const qstash = createQStashService(settings.qstashToken)
      await qstash.deleteSchedule(tier.externalCronJobId)
    } else if (tier.cronJobService === 'cronjob' && settings.cronJobOrgApiKey) {
      const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
      await cronjob.deleteJob(parseInt(tier.externalCronJobId, 10))
    }
  } catch {
    // Ignore errors - job might already be deleted
  }
}

/**
 * Delete a tier's cron job from the external service.
 */
export async function deleteTierCronJob(tier: TierConfig): Promise<{ success: boolean; error?: string }> {
  if (!tier.externalCronJobId || !tier.cronJobService) {
    return { success: true }
  }

  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) {
    return { success: true }
  }

  try {
    if (tier.cronJobService === 'qstash' && settings.qstashToken) {
      const qstash = createQStashService(settings.qstashToken)
      await qstash.deleteSchedule(tier.externalCronJobId)
    } else if (tier.cronJobService === 'cronjob' && settings.cronJobOrgApiKey) {
      const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
      await cronjob.deleteJob(parseInt(tier.externalCronJobId, 10))
    }

    // Also delete from cache
    await prisma.cronJobCache.delete({
      where: { id: tier.externalCronJobId }
    }).catch(() => {
      // Ignore if not in cache
    })

    return { success: true }
  } catch (error: any) {
    console.error(`Failed to delete cron job for tier ${tier.id}:`, error)
    return { success: false, error: error.message || 'Unknown error' }
  }
}

/**
 * Sync all tiers' cron jobs with the external service.
 * Useful when cron service settings change.
 */
export async function syncAllTierCronJobs(): Promise<{ success: boolean; results: Array<{ tierId: string; success: boolean; error?: string }> }> {
  const tiers = await prisma.tierConfig.findMany()

  const results = await Promise.all(
    tiers.map(async (tier) => {
      const result = await syncTierCronJob(tier)
      return { tierId: tier.id, ...result }
    })
  )

  return {
    success: results.every(r => r.success),
    results
  }
}
