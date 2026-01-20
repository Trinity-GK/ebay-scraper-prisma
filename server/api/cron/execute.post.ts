import { prisma } from '../../utils/prisma'
import { scrapeTier, scrapeTierConfig } from '../../utils/scraper'
import { isNightMode } from '../../utils/rate-limiter'
import type { Tier } from '../../../generated/prisma/client'

export default defineEventHandler(async (event) => {
  // Get query and body params
  const query = getQuery(event)
  const body = await readBody(event).catch(() => ({}))

  // Support both body and query params for flexibility
  const jobType = (body?.jobType || query.jobType) as string | undefined
  const tierId = (body?.tierId || query.tierId) as string | undefined
  const tier = (body?.tier || query.tier) as Tier | undefined
  const scheduleName = (body?.scheduleName || query.scheduleName) as string | undefined
  const externalId = (body?.externalId || query.externalId) as string | undefined

  // Verify the request is authorized
  // Option 1: Check CRON_SECRET (for Vercel crons or manual testing)
  const authHeader = getHeader(event, 'authorization')
  const cronSecret = process.env.CRON_SECRET
  const hasValidSecret = cronSecret && authHeader === `Bearer ${cronSecret}`

  // Option 2: Verify this is a legitimate external cron job by checking
  // if the tierId has a registered external cron job (for cron-job.org, QStash)
  let hasValidExternalCron = false
  if (tierId) {
    const tierConfig = await prisma.tierConfig.findUnique({
      where: { id: tierId },
      select: { externalCronJobId: true, cronJobService: true }
    })
    hasValidExternalCron = !!(tierConfig?.externalCronJobId && tierConfig?.cronJobService)
  }

  if (!hasValidSecret && !hasValidExternalCron) {
    throw createError({
      statusCode: 403,
      message: 'Forbidden - Invalid or missing authentication'
    })
  }

  if (!jobType) {
    throw createError({
      statusCode: 400,
      message: 'jobType is required'
    })
  }

  // Check day/night mode
  const nightMode = await isNightMode()

  // Execute the job
  try {
    let result: object

    switch (jobType) {
      case 'scrape-tier':
        // Scraping now includes automatic sale detection for disappeared items
        if (tierId) {
          // New dynamic tier system
          result = await scrapeTierConfig(tierId)
        } else if (tier) {
          // Legacy tier system
          result = await scrapeTier(tier)
        } else {
          throw new Error('tierId or tier is required for scrape-tier jobs')
        }
        break

      default:
        throw new Error(`Unknown job type: ${jobType}`)
    }

    // Update execution tracking if externalId is provided
    if (externalId) {
      await prisma.cronExecution.upsert({
        where: { externalId },
        create: {
          externalId,
          service: body?.service || 'unknown',
          lastRunAt: new Date(),
          lastStatus: 'success',
          runCount: 1
        },
        update: {
          lastRunAt: new Date(),
          lastStatus: 'success',
          lastError: null,
          runCount: { increment: 1 }
        }
      })
    }

    return {
      success: true,
      scheduleName,
      jobType,
      tierId,
      tier,
      mode: nightMode ? 'night' : 'day',
      ...result
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'

    // Update execution tracking with error
    if (externalId) {
      await prisma.cronExecution.upsert({
        where: { externalId },
        create: {
          externalId,
          service: body?.service || 'unknown',
          lastRunAt: new Date(),
          lastStatus: 'failed',
          lastError: errorMessage,
          runCount: 1,
          failCount: 1
        },
        update: {
          lastRunAt: new Date(),
          lastStatus: 'failed',
          lastError: errorMessage,
          runCount: { increment: 1 },
          failCount: { increment: 1 }
        }
      })
    }

    console.error(`Cron execution failed for ${scheduleName || jobType}:`, error)

    throw createError({
      statusCode: 500,
      message: errorMessage
    })
  }
})
