import { prisma } from '../../utils/prisma'
import { createQStashService } from '../../utils/qstash'
import { createCronJobOrgService } from '../../utils/cronjob-org'
import { syncAllTierCronJobs } from '../../utils/tier-cron'

interface SwitchCronServiceBody {
  service: 'qstash' | 'cronjob'
  skipDelete?: boolean // Skip deleting from previous service (for rate limit scenarios)
}

export default defineEventHandler(async (event) => {
  const body = await readBody<SwitchCronServiceBody>(event)

  if (!body.service || !['qstash', 'cronjob'].includes(body.service)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.invalidService'
    })
  }

  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) {
    throw createError({
      statusCode: 404,
      statusMessage: 'errors.settingsNotFound'
    })
  }

  // Verify the target service is configured
  if (body.service === 'qstash' && !settings.qstashToken) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.qstashNotConfigured'
    })
  }

  if (body.service === 'cronjob' && !settings.cronJobOrgApiKey) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.cronjobNotConfigured'
    })
  }

  const previousService = settings.cronService
  const results = {
    previousService,
    newService: body.service,
    deletedFromPrevious: 0,
    createdOnNew: 0,
    skippedDelete: false,
    rateLimited: false,
    errors: [] as { key: string; params?: Record<string, string> }[]
  }

  // Step 1: Delete all jobs from the previous service (if different and configured)
  if (previousService && previousService !== body.service && !body.skipDelete) {
    console.log(`[switch-cron] Deleting jobs from previous service: ${previousService}`)

    try {
      if (previousService === 'qstash' && settings.qstashToken) {
        const qstash = createQStashService(settings.qstashToken)
        const schedules = await qstash.listSchedules()

        for (const schedule of schedules) {
          try {
            await qstash.deleteSchedule(schedule.scheduleId)
            results.deletedFromPrevious++
            console.log(`[switch-cron] Deleted QStash schedule: ${schedule.scheduleId}`)
          } catch (err: any) {
            results.errors.push({ key: 'errors.cronDeleteFailed', params: { id: schedule.scheduleId, error: err.message } })
          }
        }
      } else if (previousService === 'cronjob' && settings.cronJobOrgApiKey) {
        const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
        const jobs = await cronjob.listJobs()

        for (const job of jobs) {
          try {
            await cronjob.deleteJob(job.jobId)
            results.deletedFromPrevious++
            console.log(`[switch-cron] Deleted cron-job.org job: ${job.jobId}`)
          } catch (err: any) {
            results.errors.push({ key: 'errors.cronDeleteFailed', params: { id: String(job.jobId), error: err.message } })
          }
        }
      }
    } catch (err: any) {
      const errorMsg = err.message || String(err)
      // Check for rate limit error
      if (errorMsg.includes('429') || errorMsg.includes('rate') || errorMsg.includes('Too Many Requests')) {
        console.warn(`[switch-cron] Rate limited when trying to delete from ${previousService}`)
        results.rateLimited = true
        // Return early with rate limit status - let UI handle confirmation
        return {
          success: false,
          rateLimited: true,
          previousService,
          newService: body.service,
          messageKey: 'errors.cronServiceRateLimited'
        }
      }
      results.errors.push({ key: 'errors.cronFetchFailed', params: { error: errorMsg } })
    }
  } else if (body.skipDelete && previousService && previousService !== body.service) {
    results.skippedDelete = true
    console.log(`[switch-cron] Skipping delete from previous service (user confirmed)`)
  }

  // Step 2: Update settings to use the new service
  await prisma.settings.update({
    where: { id: 'singleton' },
    data: { cronService: body.service }
  })

  // Step 3: Clear tier cron job references (they'll be recreated)
  await prisma.tierConfig.updateMany({
    data: {
      externalCronJobId: null,
      cronJobService: null
    }
  })

  // Step 4: Create jobs on the new service for all active tiers
  console.log(`[switch-cron] Creating jobs on new service: ${body.service}`)
  const syncResult = await syncAllTierCronJobs()

  results.createdOnNew = syncResult.results.filter(r => r.success).length
  for (const r of syncResult.results) {
    if (!r.success && r.error) {
      // Check for authentication errors
      if (r.error.includes('invalid token') || r.error.includes('authenticate') || r.error.includes('unauthorized')) {
        results.errors.push({ key: 'errors.cronAuthFailed', params: { tierId: r.tierId } })
      } else {
        results.errors.push({ key: 'errors.cronCreateFailed', params: { tierId: r.tierId, error: r.error } })
      }
    }
  }

  // Step 5: Clear the cron job cache for both services
  await prisma.cronJobCache.deleteMany({})

  console.log(`[switch-cron] Switch complete. Deleted: ${results.deletedFromPrevious}, Created: ${results.createdOnNew}, Errors: ${results.errors.length}`)

  return {
    success: results.errors.length === 0,
    ...results
  }
})
