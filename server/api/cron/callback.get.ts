import { prisma, getSettings } from '../../utils/prisma'
import { scrapeTierConfig } from '../../utils/scraper'
import { createHmac } from 'crypto'

// Verify QStash signature
function verifyQStashSignature(signature: string, body: string, signingKey: string): boolean {
  const expectedSignature = createHmac('sha256', signingKey)
    .update(body)
    .digest('base64')
  return signature === expectedSignature
}

/**
 * Check if currently in night mode for a specific tier
 * Uses the tier's own nightModeStart and nightModeEnd settings
 */
function isTierInNightMode(nightModeStart: string, nightModeEnd: string): boolean {
  const now = new Date()

  // Parse night mode times (format: "HH:mm")
  const startParts = nightModeStart.split(':').map(Number)
  const endParts = nightModeEnd.split(':').map(Number)
  const startHour = startParts[0] ?? 0
  const startMin = startParts[1] ?? 30
  const endHour = endParts[0] ?? 5
  const endMin = endParts[1] ?? 30

  // Convert to JST (UTC+9) for comparison since that's the target timezone
  const jstHour = (now.getUTCHours() + 9) % 24
  const jstMin = now.getUTCMinutes()

  const currentMinutes = jstHour * 60 + jstMin
  const startMinutes = startHour * 60 + startMin
  const endMinutes = endHour * 60 + endMin

  // Handle overnight case (e.g., 23:00 to 05:00)
  if (startMinutes > endMinutes) {
    return currentMinutes >= startMinutes || currentMinutes < endMinutes
  }

  return currentMinutes >= startMinutes && currentMinutes < endMinutes
}

/**
 * Check if enough time has passed since the last scrape for this tier
 * Returns true if we should scrape, false if we should skip
 */
function shouldScrapeNow(
  lastScrapedAt: Date | null,
  dayInterval: number,
  nightInterval: number,
  nightModeActive: boolean
): { shouldScrape: boolean; reason: string; intervalMinutes: number } {
  const interval = nightModeActive ? nightInterval : dayInterval

  if (!lastScrapedAt) {
    return { shouldScrape: true, reason: 'First scrape', intervalMinutes: interval }
  }

  const now = new Date()
  const elapsed = (now.getTime() - lastScrapedAt.getTime()) / (1000 * 60) // minutes

  if (elapsed >= interval) {
    return { shouldScrape: true, reason: `${Math.round(elapsed)} min since last scrape (interval: ${interval} min)`, intervalMinutes: interval }
  }

  return {
    shouldScrape: false,
    reason: `Only ${Math.round(elapsed)} min elapsed (need ${interval} min)`,
    intervalMinutes: interval
  }
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const settings = await getSettings()

  // Get parameters from query string
  const tierId = query.tier as string | undefined
  const jobType = (query.type as string) || 'scrape-tier'
  const force = query.force === 'true' // Allow forcing execution regardless of interval

  // Verify authorization based on configured service
  if (settings.cronService === 'qstash' && settings.qstashSigningKey) {
    const signature = getHeader(event, 'upstash-signature')
    if (!signature) {
      throw createError({
        statusCode: 401,
        message: 'Missing QStash signature'
      })
    }
    // For GET requests, verify against the full URL
    const url = getRequestURL(event).toString()
    if (!verifyQStashSignature(signature, url, settings.qstashSigningKey)) {
      throw createError({
        statusCode: 401,
        message: 'Invalid QStash signature'
      })
    }
  } else if (settings.cronService === 'cronjob') {
    // cron-job.org uses bearer token or custom header
    const authHeader = getHeader(event, 'authorization')
    const cronSecret = process.env.CRON_SECRET
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      throw createError({
        statusCode: 401,
        message: 'Unauthorized'
      })
    }
  }

  // Execute based on job type
  try {
    let result: object

    switch (jobType) {
      case 'scrape-tier':
        if (!tierId) {
          throw createError({
            statusCode: 400,
            message: 'tier parameter is required for scrape-tier jobs'
          })
        }

        // Verify tier exists
        const tier = await prisma.tierConfig.findUnique({
          where: { id: tierId }
        })

        if (!tier) {
          throw createError({
            statusCode: 404,
            message: `Tier not found: ${tierId}`
          })
        }

        // Check if this tier is in night mode using its own settings
        const nightModeActive = isTierInNightMode(tier.nightModeStart, tier.nightModeEnd)

        // Check if we should scrape based on interval
        const scrapeCheck = shouldScrapeNow(
          tier.lastScrapedAt,
          tier.dayInterval,
          tier.nightInterval,
          nightModeActive
        )

        if (!scrapeCheck.shouldScrape && !force) {
          // Skip this execution - not enough time has passed
          console.log(`[Cron Callback] Skipping ${tier.name}: ${scrapeCheck.reason}`)
          return {
            success: true,
            skipped: true,
            jobType,
            tierId,
            tierName: tier.name,
            mode: nightModeActive ? 'night' : 'day',
            intervalMinutes: scrapeCheck.intervalMinutes,
            reason: scrapeCheck.reason,
            timestamp: new Date().toISOString()
          }
        }

        // Execute scrape
        result = await scrapeTierConfig(tierId)

        // Update lastScrapedAt on the tier
        await prisma.tierConfig.update({
          where: { id: tierId },
          data: { lastScrapedAt: new Date() }
        })

        // Add mode info to result
        result = {
          ...result,
          mode: nightModeActive ? 'night' : 'day',
          intervalMinutes: scrapeCheck.intervalMinutes,
          scrapeReason: scrapeCheck.reason
        }
        break

      default:
        throw createError({
          statusCode: 400,
          message: `Unknown job type: ${jobType}`
        })
    }

    // Log successful execution
    console.log(`[Cron Callback] ${jobType} executed successfully`, { tierId, result })

    return {
      success: true,
      jobType,
      tierId,
      timestamp: new Date().toISOString(),
      ...result
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error(`[Cron Callback] ${jobType} failed:`, error)

    throw createError({
      statusCode: 500,
      message: errorMessage
    })
  }
})
