import { scrapeTier } from '../../utils/scraper'
import { isNightMode } from '../../utils/rate-limiter'

export default defineEventHandler(async (event) => {
  // Verify cron secret
  const authHeader = getHeader(event, 'authorization')
  const cronSecret = process.env.CRON_SECRET

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    throw createError({
      statusCode: 401,
      message: 'Unauthorized'
    })
  }

  // Skip if it's night mode (use night endpoint instead)
  if (await isNightMode()) {
    return {
      success: true,
      message: 'Skipped - night mode active',
      tier: 'TIER_2'
    }
  }

  try {
    const result = await scrapeTier('TIER_2')
    return {
      success: true,
      mode: 'day',
      ...result
    }
  } catch (error: any) {
    console.error('Tier 2 day cron error:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Scraping failed'
    })
  }
})
