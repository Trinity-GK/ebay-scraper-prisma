import { scrapeTier } from '../../utils/scraper'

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

  try {
    const result = await scrapeTier('TIER_3')
    return {
      success: true,
      ...result
    }
  } catch (error: any) {
    console.error('Tier 3 cron error:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Scraping failed'
    })
  }
})
