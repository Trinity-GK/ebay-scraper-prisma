import { scrapeSeller, scrapeTier } from '../../utils/scraper'
import type { Tier } from '../../../generated/prisma/client'

interface TriggerScrapeBody {
  sellerId?: string
  tier?: Tier
}

export default defineEventHandler(async (event) => {
  const body = await readBody<TriggerScrapeBody>(event)

  // Must provide either sellerId or tier
  if (!body.sellerId && !body.tier) {
    throw createError({
      statusCode: 400,
      message: 'Must provide either sellerId or tier'
    })
  }

  // Scrape single seller
  if (body.sellerId) {
    const result = await scrapeSeller(body.sellerId)

    if (result.error) {
      throw createError({
        statusCode: 400,
        message: result.error
      })
    }

    return {
      success: true,
      result
    }
  }

  // Scrape entire tier
  if (body.tier) {
    const validTiers: Tier[] = ['TIER_1', 'TIER_2', 'TIER_3']
    if (!validTiers.includes(body.tier)) {
      throw createError({
        statusCode: 400,
        message: 'Invalid tier. Must be TIER_1, TIER_2, or TIER_3'
      })
    }

    const result = await scrapeTier(body.tier)

    return {
      success: true,
      result
    }
  }
})
