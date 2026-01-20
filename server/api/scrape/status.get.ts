import { prisma } from '../../utils/prisma'
import { getApiUsageStats, isNightMode, getScrapeInterval } from '../../utils/rate-limiter'

export default defineEventHandler(async () => {
  // Get recent scrape jobs
  const recentJobs = await prisma.scrapeJob.findMany({
    orderBy: { startedAt: 'desc' },
    take: 10
  })

  // Get running jobs
  const runningJobs = await prisma.scrapeJob.findMany({
    where: { status: 'running' }
  })

  // Get API usage
  const apiUsage = await getApiUsageStats()

  // Check night mode
  const nightMode = await isNightMode()

  // Get current intervals
  const intervals = {
    tier1: await getScrapeInterval('TIER_1'),
    tier2: await getScrapeInterval('TIER_2'),
    tier3: await getScrapeInterval('TIER_3')
  }

  // Get last successful scrape for each tier
  const lastScrapeTier1 = await prisma.scrapeJob.findFirst({
    where: { tier: 'TIER_1', status: 'completed' },
    orderBy: { completedAt: 'desc' }
  })

  const lastScrapeTier2 = await prisma.scrapeJob.findFirst({
    where: { tier: 'TIER_2', status: 'completed' },
    orderBy: { completedAt: 'desc' }
  })

  const lastScrapeTier3 = await prisma.scrapeJob.findFirst({
    where: { tier: 'TIER_3', status: 'completed' },
    orderBy: { completedAt: 'desc' }
  })

  return {
    isRunning: runningJobs.length > 0,
    runningJobs: runningJobs.map(job => ({
      id: job.id,
      tier: job.tier,
      startedAt: job.startedAt
    })),
    nightMode,
    intervals,
    apiUsage,
    lastScrape: {
      tier1: lastScrapeTier1 ? {
        completedAt: lastScrapeTier1.completedAt,
        itemsScraped: lastScrapeTier1.itemsScraped,
        disappeared: lastScrapeTier1.disappeared
      } : null,
      tier2: lastScrapeTier2 ? {
        completedAt: lastScrapeTier2.completedAt,
        itemsScraped: lastScrapeTier2.itemsScraped,
        disappeared: lastScrapeTier2.disappeared
      } : null,
      tier3: lastScrapeTier3 ? {
        completedAt: lastScrapeTier3.completedAt,
        itemsScraped: lastScrapeTier3.itemsScraped,
        disappeared: lastScrapeTier3.disappeared
      } : null
    },
    recentJobs: recentJobs.map(job => ({
      id: job.id,
      tier: job.tier,
      status: job.status,
      itemsScraped: job.itemsScraped,
      newItems: job.newItems,
      disappeared: job.disappeared,
      errorMessage: job.errorMessage,
      startedAt: job.startedAt,
      completedAt: job.completedAt
    }))
  }
})
