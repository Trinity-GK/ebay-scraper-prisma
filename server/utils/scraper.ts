import { prisma, withRetry } from './prisma'
import { createEbayClient } from './ebay'
import { canMakeApiCall, incrementApiCallCounter } from './rate-limiter'
import { sendSaleNotification } from './notifications'
import type { Tier, ItemStatus } from '../../generated/prisma/client'
import type { ItemDetails } from '../../ebay/types'

export interface ScrapeResult {
  sellerId: string
  sellerUsername: string
  itemsFound: number
  newItems: number
  updatedItems: number
  disappeared: number
  soldConfirmed: number
  error?: string
}

export interface TierScrapeResult {
  tier?: Tier
  tierConfigId?: string
  tierName?: string
  sellersScraped: number
  totalItems: number
  totalDisappeared: number
  totalSoldConfirmed: number
  errors: string[]
  results: ScrapeResult[]
}

import type { SearchItem, SearchResult } from '../../ebay/types'

/**
 * Check if a DISAPPEARED item was actually sold out (vs removed/cancelled/still active)
 *
 * IMPORTANT: This function is only called for items that have already
 * disappeared from the seller's active listings. We need to determine
 * if the item was sold OUT or just removed/cancelled/temporarily missing.
 *
 * An item is considered "sold out" if:
 * - quantity is 0 (completely sold out)
 * - OR the listing has ended (endDate is in the past) AND has sales
 *
 * Note: X_SOLD_SIGNAL just means "some units sold" - NOT that the listing is
 * sold out! A listing can have X_SOLD_SIGNAL with count=1 but still have
 * 10 more items available. We should NOT mark these as sold.
 */
function checkIfSold(details: ItemDetails | null): {
  isSold: boolean;
  soldPrice?: number;
  soldCount?: number;
  quantityAvailable?: number;
  soldAt?: Date
} {
  if (!details) {
    // Item not found in API - could be sold or removed, we can't confirm
    return { isSold: false }
  }

  try {
    // Parse endDate if available (this is when the listing ends/ended)
    let soldAt: Date | undefined
    let listingEnded = false
    if (details.endDate) {
      const parsedDate = new Date(details.endDate)
      if (!isNaN(parsedDate.getTime())) {
        soldAt = parsedDate
        // Check if the listing has actually ended
        listingEnded = parsedDate < new Date()
      }
    }

    // Track quantity available when we check
    const quantityAvailable = details.quantity

    // Check if out of stock or quantity is 0 (completely sold out)
    // This is the most reliable indicator that an item is truly sold out
    if (details.outOfStock || details.quantity === 0) {
      const soldCount = details.soldSignalCount || details.sold || 1
      return { isSold: true, soldPrice: details.priceValue, soldCount, quantityAvailable: 0, soldAt }
    }

    // If listing has ended AND has sales, consider it sold
    if (listingEnded) {
      if (details.hasSoldSignal && details.soldSignalCount > 0) {
        return { isSold: true, soldPrice: details.priceValue, soldCount: details.soldSignalCount, quantityAvailable, soldAt }
      }
      if (details.sold && details.sold > 0) {
        return { isSold: true, soldPrice: details.priceValue, soldCount: details.sold, quantityAvailable, soldAt }
      }
    }

    // Item still has quantity available and listing hasn't ended
    // This means the item was NOT sold out - it may have:
    // - Been temporarily missing from search results (API glitch)
    // - Been relisted
    // - Had price/title changes that affected search
    // Do NOT mark as sold
    return { isSold: false }
  } catch (error) {
    console.error('Error checking if sold:', error)
    return { isSold: false }
  }
}

/**
 * Convert SearchItem from new eBay client to internal format
 */
function convertSearchItems(items: SearchItem[]): Array<{
  itemId: string
  title: string
  price: number
  currency: string
  images: string[]
  listingUrl: string
  condition?: string
}> {
  return items.map(item => ({
    itemId: item.listingId,
    title: item.title,
    price: item.priceValue,
    currency: item.currency,
    images: item.imageUrl ? [item.imageUrl] : [],
    listingUrl: item.itemUrl,
    condition: undefined
  }))
}

/**
 * Scrape a single seller's listings
 */
export async function scrapeSeller(sellerId: string): Promise<ScrapeResult> {
  const seller = await withRetry(() => prisma.seller.findUnique({
    where: { id: sellerId }
  }))

  if (!seller) {
    return {
      sellerId,
      sellerUsername: 'unknown',
      itemsFound: 0,
      newItems: 0,
      updatedItems: 0,
      disappeared: 0,
      error: 'Seller not found'
    }
  }

  const result: ScrapeResult = {
    sellerId,
    sellerUsername: seller.username,
    itemsFound: 0,
    newItems: 0,
    updatedItems: 0,
    disappeared: 0,
    soldConfirmed: 0
  }

  try {
    // Check rate limit
    if (!await canMakeApiCall()) {
      result.error = 'Daily API call limit reached'
      return result
    }

    const client = await createEbayClient()

    // Paginate through all seller items
    const allItems: Array<{
      itemId: string
      title: string
      price: number
      currency: string
      images: string[]
      listingUrl: string
      condition?: string
    }> = []

    let page = 1
    let hasMore = true
    const maxPages = 50 // Safety limit
    const itemsPerPage = 50 // Items per page
    let totalPages: number | null = null
    let totalEntries: number | null = null

    while (hasMore && page <= maxPages) {
      // Check rate limit for each page
      if (!await canMakeApiCall()) {
        result.error = 'Daily API call limit reached during pagination'
        break
      }

      try {
        const searchResult: SearchResult = await client.searchBySeller(seller.username, {
          page,
          limit: itemsPerPage
        })

        await incrementApiCallCounter()

        const items = convertSearchItems(searchResult.items)

        // Extract pagination info from first page
        if (page === 1 && searchResult.pagination) {
          totalPages = searchResult.pagination.totalPages
          totalEntries = searchResult.pagination.totalEntries
          console.log(`[scraper] Seller ${seller.username}: ${totalEntries} total items across ${totalPages} pages`)
        }

        // Stop if no items returned
        if (items.length === 0) {
          hasMore = false
        } else {
          // Apply price filters (only if seller has filters set)
          const filteredItems = items.filter(item => {
            if (seller.minPrice !== null && item.price < seller.minPrice) return false
            if (seller.maxPrice !== null && item.price > seller.maxPrice) return false
            return true
          })

          allItems.push(...filteredItems)

          // Use pagination info to determine if there are more pages
          if (totalPages !== null && page >= totalPages) {
            // We've fetched all pages according to pagination info
            hasMore = false
          } else if (items.length < itemsPerPage) {
            // Fallback: fewer items than requested means last page
            hasMore = false
          } else {
            page++
            // Small delay between pages to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 200))
          }
        }
      } catch (paginationError) {
        // Log the error but continue with what we have so far
        console.error(`Error fetching page ${page} for seller ${seller.username}:`, paginationError)
        // If we have some items already, don't treat this as a complete failure
        if (allItems.length > 0) {
          result.error = `Partial scrape: failed on page ${page} after collecting ${allItems.length} items`
        } else {
          throw paginationError // Re-throw if we have no items at all
        }
        hasMore = false
      }
    }

    // Log if we hit the max pages limit
    if (page > maxPages) {
      console.warn(`Seller ${seller.username} hit max pages limit (${maxPages}). Some items may be missing.`)
    }

    result.itemsFound = allItems.length

    // Get previous snapshot
    const lastSnapshot = await withRetry(() => prisma.snapshot.findFirst({
      where: { sellerId },
      orderBy: { createdAt: 'desc' }
    }))

    const previousItemIds = new Set(lastSnapshot?.itemIds || [])
    const currentItemIds = new Set(allItems.map(i => i.itemId))

    // Find disappeared items (were in previous snapshot but not in current)
    const disappearedIds = [...previousItemIds].filter(id => !currentItemIds.has(id))
    result.disappeared = disappearedIds.length

    // Mark items as disappeared and immediately check if sold
    if (disappearedIds.length > 0) {
      await withRetry(() => prisma.item.updateMany({
        where: {
          sellerId,
          itemId: { in: disappearedIds },
          status: 'ACTIVE'
        },
        data: {
          status: 'DISAPPEARED',
          disappearedAt: new Date()
        }
      }))

      // Immediately check each disappeared item to see if it was sold
      const disappearedItems = await withRetry(() => prisma.item.findMany({
        where: {
          sellerId,
          itemId: { in: disappearedIds }
        },
        include: { seller: true }
      }))

      for (const item of disappearedItems) {
        // Check rate limit for each API call
        if (!await canMakeApiCall()) {
          console.warn('Rate limit reached while checking sold items')
          break
        }

        try {
          const details = await client.getItemDetails(item.itemId)
          await incrementApiCallCounter()

          const { isSold, soldPrice, soldCount, quantityAvailable, soldAt } = checkIfSold(details)

          if (isSold) {
            // Check if SoldItem already exists for this item
            const existingSoldItem = await withRetry(() => prisma.soldItem.findFirst({
              where: { itemId: item.id }
            }))

            if (existingSoldItem) {
              // Already recorded as sold, skip
              continue
            }

            // Create sold item record with quantity tracking
            const soldItem = await withRetry(() => prisma.soldItem.create({
              data: {
                itemId: item.id,
                ebayItemId: item.itemId,
                sellerId: item.sellerId,
                sellerName: item.seller.storeName || item.seller.username,
                title: item.title,
                soldPrice: soldPrice || item.price,
                originalPrice: item.price,
                currency: item.currency,
                images: item.images,
                listingUrl: item.listingUrl || `https://www.ebay.com/itm/${item.itemId}`,
                confirmationMethod: 'browse_api',
                soldAt: soldAt || new Date(),
                soldCount: soldCount || null,
                quantityAvailable: quantityAvailable ?? null
              }
            }))

            // Update item status to SOLD
            await withRetry(() => prisma.item.update({
              where: { id: item.id },
              data: { status: 'SOLD' }
            }))

            // Send notification
            try {
              await sendSaleNotification(soldItem)
            } catch (notifyError) {
              console.error('Failed to send notification:', notifyError)
            }

            result.soldConfirmed++
          }

          // Small delay between API calls
          await new Promise(resolve => setTimeout(resolve, 200))
        } catch (itemError) {
          console.error(`Error checking item ${item.itemId}:`, itemError)
        }
      }
    }

    // Batch upsert items for better performance
    if (allItems.length > 0) {
      const itemIds = allItems.map(i => i.itemId)

      // Get existing items in one query
      const existingItems = await withRetry(() => prisma.item.findMany({
        where: {
          sellerId,
          itemId: { in: itemIds }
        },
        select: { id: true, itemId: true }
      }))
      const existingItemIds = new Set(existingItems.map(e => e.itemId))

      // Separate new and existing items
      const newItems = allItems.filter(i => !existingItemIds.has(i.itemId))
      const updateItems = allItems.filter(i => existingItemIds.has(i.itemId))

      // Batch create new items
      if (newItems.length > 0) {
        await withRetry(() => prisma.item.createMany({
          data: newItems.map(item => ({
            itemId: item.itemId,
            sellerId,
            title: item.title,
            price: item.price,
            currency: item.currency,
            images: item.images,
            listingUrl: item.listingUrl,
            condition: item.condition,
            status: 'ACTIVE' as ItemStatus
          })),
          skipDuplicates: true
        }))
        result.newItems = newItems.length
      }

      // Batch update existing items using raw query for efficiency
      if (updateItems.length > 0) {
        const now = new Date()
        // Update in batches to avoid query size limits
        const batchSize = 100
        for (let i = 0; i < updateItems.length; i += batchSize) {
          const batch = updateItems.slice(i, i + batchSize)
          const batchIds = batch.map(item => item.itemId)

          await withRetry(() => prisma.item.updateMany({
            where: {
              sellerId,
              itemId: { in: batchIds }
            },
            data: {
              status: 'ACTIVE',
              lastSeenAt: now,
              disappearedAt: null
            }
          }))
        }
        result.updatedItems = updateItems.length
      }
    }

    // Create new snapshot
    await withRetry(() => prisma.snapshot.create({
      data: {
        sellerId,
        itemIds: [...currentItemIds],
        itemCount: currentItemIds.size
      }
    }))

    // Update seller last scraped time
    await withRetry(() => prisma.seller.update({
      where: { id: sellerId },
      data: { lastScrapedAt: new Date() }
    }))

  } catch (error) {
    result.error = error instanceof Error ? error.message : 'Unknown error'
    console.error(`Error scraping seller ${seller.username}:`, error)
  }

  return result
}

/**
 * Scrape all sellers in a tier
 */
export async function scrapeTier(tier: Tier): Promise<TierScrapeResult> {
  // First, quickly check if there are any active sellers in this tier
  const sellerCount = await withRetry(() => prisma.seller.count({
    where: {
      tier,
      isActive: true
    }
  }))

  // Early return if no sellers - skip job creation entirely
  if (sellerCount === 0) {
    return {
      tier,
      sellersScraped: 0,
      totalItems: 0,
      totalDisappeared: 0,
      totalSoldConfirmed: 0,
      errors: [],
      results: [],
      skipped: true,
      skipReason: 'No active sellers in tier'
    } as TierScrapeResult & { skipped?: boolean; skipReason?: string }
  }

  const result: TierScrapeResult = {
    tier,
    sellersScraped: 0,
    totalItems: 0,
    totalDisappeared: 0,
    totalSoldConfirmed: 0,
    errors: [],
    results: []
  }

  // Create scrape job record
  const job = await withRetry(() => prisma.scrapeJob.create({
    data: {
      tier,
      status: 'running'
    }
  }))

  try {
    // Get active sellers for this tier
    const sellers = await withRetry(() => prisma.seller.findMany({
      where: {
        tier,
        isActive: true
      }
    }))

    for (const seller of sellers) {
      const sellerResult = await scrapeSeller(seller.id)
      result.results.push(sellerResult)

      if (sellerResult.error) {
        result.errors.push(`${seller.username}: ${sellerResult.error}`)
      } else {
        result.sellersScraped++
        result.totalItems += sellerResult.itemsFound
        result.totalDisappeared += sellerResult.disappeared
        result.totalSoldConfirmed += sellerResult.soldConfirmed
      }

      // Small delay between sellers
      await new Promise(resolve => setTimeout(resolve, 500))
    }

    // Update job as completed
    await withRetry(() => prisma.scrapeJob.update({
      where: { id: job.id },
      data: {
        status: 'completed',
        itemsScraped: result.totalItems,
        newItems: result.results.reduce((sum, r) => sum + r.newItems, 0),
        disappeared: result.totalDisappeared,
        confirmed: result.totalSoldConfirmed,
        completedAt: new Date()
      }
    }))

  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error'
    result.errors.push(errorMsg)

    // Update job as failed
    await withRetry(() => prisma.scrapeJob.update({
      where: { id: job.id },
      data: {
        status: 'failed',
        errorMessage: errorMsg,
        completedAt: new Date()
      }
    }))
  }

  return result
}

/**
 * Scrape all sellers in a dynamic tier (by tierConfigId)
 */
export async function scrapeTierConfig(tierConfigId: string): Promise<TierScrapeResult> {
  // First, quickly check if there are any active sellers in this tier
  const sellerCount = await withRetry(() => prisma.seller.count({
    where: {
      tierConfigId,
      isActive: true
    }
  }))

  // Early return if no sellers - don't even fetch tier config
  if (sellerCount === 0) {
    return {
      tierConfigId,
      sellersScraped: 0,
      totalItems: 0,
      totalDisappeared: 0,
      totalSoldConfirmed: 0,
      errors: [],
      results: [],
      skipped: true,
      skipReason: 'No active sellers in tier'
    } as TierScrapeResult & { skipped?: boolean; skipReason?: string }
  }

  const tierConfig = await withRetry(() => prisma.tierConfig.findUnique({
    where: { id: tierConfigId }
  }))

  if (!tierConfig) {
    return {
      tierConfigId,
      sellersScraped: 0,
      totalItems: 0,
      totalDisappeared: 0,
      totalSoldConfirmed: 0,
      errors: ['Tier config not found'],
      results: []
    }
  }

  const result: TierScrapeResult = {
    tierConfigId,
    tierName: tierConfig.name,
    sellersScraped: 0,
    totalItems: 0,
    totalDisappeared: 0,
    totalSoldConfirmed: 0,
    errors: [],
    results: []
  }

  try {
    // Get active sellers for this tier config
    const sellers = await withRetry(() => prisma.seller.findMany({
      where: {
        tierConfigId,
        isActive: true
      }
    }))

    for (const seller of sellers) {
      const sellerResult = await scrapeSeller(seller.id)
      result.results.push(sellerResult)

      if (sellerResult.error) {
        result.errors.push(`${seller.username}: ${sellerResult.error}`)
      } else {
        result.sellersScraped++
        result.totalItems += sellerResult.itemsFound
        result.totalDisappeared += sellerResult.disappeared
        result.totalSoldConfirmed += sellerResult.soldConfirmed
      }

      // Small delay between sellers
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error'
    result.errors.push(errorMsg)
  }

  return result
}
