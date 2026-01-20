import { prisma } from '../../utils/prisma'
import { createQStashService } from '../../utils/qstash'
import { createCronJobOrgService } from '../../utils/cronjob-org'

interface UnifiedSchedule {
  id: string
  service: 'qstash' | 'cronjob'
  name: string
  cron: string
  url: string
  enabled: boolean
  lastRun?: Date | null
  lastStatus?: string | null
  runCount: number
  failCount: number
  fromCache?: boolean
}

export default defineEventHandler(async () => {
  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) {
    return { schedules: [], service: null }
  }

  const schedules: UnifiedSchedule[] = []

  // Fetch execution stats for all schedules
  const executions = await prisma.cronExecution.findMany()
  const executionMap = new Map(executions.map(e => [e.externalId, e]))

  // Only fetch from the active cron service to avoid unnecessary API calls and rate limits
  const activeService = settings.cronService

  // Fetch from QStash only if it's the active service and configured
  if (activeService === 'qstash' && settings.qstashToken) {
    try {
      const qstash = createQStashService(settings.qstashToken)
      const qstashSchedules = await qstash.listSchedules()

      for (const s of qstashSchedules) {
        // Try to find execution by scheduleId first, then by tierId from URL
        let exec = executionMap.get(s.scheduleId)
        if (!exec) {
          const tierId = extractTierIdFromUrl(s.destination)
          if (tierId) {
            exec = executionMap.get(tierId)
          }
        }
        schedules.push({
          id: s.scheduleId,
          service: 'qstash',
          name: extractNameFromUrl(s.destination) || s.scheduleId,
          cron: s.cron,
          url: s.destination,
          enabled: !s.paused,
          lastRun: exec?.lastRunAt,
          lastStatus: exec?.lastStatus,
          runCount: exec?.runCount || 0,
          failCount: exec?.failCount || 0
        })
      }
    } catch (error) {
      console.error('Failed to fetch QStash schedules:', error)
    }
  }

  // Fetch from cron-job.org only if it's the active service and configured
  // Note: cron-job.org has strict rate limits (100 requests/day free, 5000/day paid)
  // We cache jobs locally to avoid hitting rate limits
  if (activeService === 'cronjob' && settings.cronJobOrgApiKey) {
    console.log('[schedules.get] cron-job.org is active service, fetching jobs...')
    let usedCache = false

    try {
      const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
      const jobs = await cronjob.listJobs()
      console.log(`[schedules.get] Found ${jobs.length} cron-job.org jobs`)

      if (jobs.length > 0) {
        // Batch update cache using transaction
        const jobIds = jobs.map(j => String(j.jobId))

        await prisma.$transaction([
          // Delete jobs that no longer exist
          prisma.cronJobCache.deleteMany({
            where: {
              service: 'cronjob',
              id: { notIn: jobIds }
            }
          }),
          // Delete existing jobs that will be re-inserted (for upsert behavior)
          prisma.cronJobCache.deleteMany({
            where: {
              service: 'cronjob',
              id: { in: jobIds }
            }
          }),
          // Insert all jobs at once
          prisma.cronJobCache.createMany({
            data: jobs.map(job => ({
              id: String(job.jobId),
              service: 'cronjob',
              name: job.title,
              cron: '(see cron-job.org)',
              url: job.url,
              enabled: job.enabled,
              lastExecution: job.lastExecution ? new Date(job.lastExecution) : null,
              lastStatus: job.lastStatus
            }))
          })
        ])

        // Build schedules array
        for (const job of jobs) {
          const exec = executionMap.get(String(job.jobId))
          schedules.push({
            id: String(job.jobId),
            service: 'cronjob',
            name: job.title,
            cron: '(see cron-job.org)',
            url: job.url,
            enabled: job.enabled,
            lastRun: exec?.lastRunAt || (job.lastExecution ? new Date(job.lastExecution) : null),
            lastStatus: exec?.lastStatus || (job.lastStatus === 0 ? 'success' : job.lastStatus ? 'failed' : null),
            runCount: exec?.runCount || 0,
            failCount: exec?.failCount || 0
          })
        }
      }
    } catch (error: any) {
      console.error('[schedules.get] Failed to fetch cron-job.org jobs:', error)

      // Fall back to cached data on rate limit or other errors
      if (error.message?.includes('429') || error.message?.includes('rate')) {
        console.log('[schedules.get] Using cached cron-job.org data due to rate limit')
        usedCache = true
      } else {
        console.log('[schedules.get] Using cached cron-job.org data due to error')
        usedCache = true
      }

      if (usedCache) {
        const cachedJobs = await prisma.cronJobCache.findMany({
          where: { service: 'cronjob' }
        })
        console.log(`[schedules.get] Loaded ${cachedJobs.length} jobs from cache`)

        for (const job of cachedJobs) {
          const exec = executionMap.get(job.id)
          schedules.push({
            id: job.id,
            service: 'cronjob',
            name: job.name,
            cron: job.cron,
            url: job.url,
            enabled: job.enabled,
            lastRun: exec?.lastRunAt || job.lastExecution,
            lastStatus: exec?.lastStatus || (job.lastStatus === 0 ? 'success' : job.lastStatus ? 'failed' : null),
            runCount: exec?.runCount || 0,
            failCount: exec?.failCount || 0,
            fromCache: true
          })
        }
      }
    }
  }

  return {
    schedules,
    activeService,
    services: {
      qstash: !!settings.qstashToken,
      cronjob: !!settings.cronJobOrgApiKey
    }
  }
})

function extractNameFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const pathname = parsed.pathname
    // Extract meaningful name from path like /api/cron/execute?scheduleName=tier1-day
    const params = parsed.searchParams
    if (params.has('scheduleName')) {
      return params.get('scheduleName')
    }
    if (params.has('tier')) {
      return `tier-${params.get('tier')}`
    }
    // Use last path segment
    const segments = pathname.split('/').filter(Boolean)
    return segments[segments.length - 1] || null
  } catch {
    return null
  }
}

function extractTierIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const params = parsed.searchParams
    return params.get('tierId')
  } catch {
    return null
  }
}
