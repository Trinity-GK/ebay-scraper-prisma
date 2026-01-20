import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  // Parse query params
  const page = parseInt(query.page as string) || 1
  const limit = Math.min(parseInt(query.limit as string) || 50, 200)
  const skip = (page - 1) * limit

  // Filter by seller
  const sellerId = query.sellerId as string | undefined

  // Filter by tier
  const tier = query.tier as string | undefined

  // Date filters
  const from = query.from ? new Date(query.from as string) : undefined
  const to = query.to ? new Date(query.to as string) : undefined

  // Date range shortcuts
  const range = query.range as string | undefined
  let dateFilter: { gte?: Date; lte?: Date } | undefined

  if (range) {
    const now = new Date()
    switch (range) {
      case 'today':
        dateFilter = {
          gte: new Date(now.getFullYear(), now.getMonth(), now.getDate())
        }
        break
      case 'week':
        dateFilter = {
          gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        }
        break
      case 'month':
        dateFilter = {
          gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        }
        break
    }
  } else if (from || to) {
    dateFilter = {}
    if (from) dateFilter.gte = from
    if (to) dateFilter.lte = to
  }

  // Build where clause
  const where: any = {}
  if (sellerId) where.sellerId = sellerId
  if (dateFilter) where.soldAt = dateFilter
  if (tier) {
    where.seller = { tier }
  }

  // Get sold items with pagination
  const [soldItems, total, totalValue] = await Promise.all([
    prisma.soldItem.findMany({
      where,
      orderBy: { soldAt: 'desc' },
      skip,
      take: limit,
      include: {
        seller: {
          select: {
            id: true,
            username: true,
            storeName: true,
            tier: true
          }
        }
      }
    }),
    prisma.soldItem.count({ where }),
    prisma.soldItem.aggregate({
      where,
      _sum: { soldPrice: true }
    })
  ])

  return {
    soldItems: soldItems.map(item => ({
      id: item.id,
      itemId: item.itemId,
      ebayItemId: item.ebayItemId,
      sellerId: item.sellerId,
      sellerName: item.sellerName,
      seller: item.seller,
      title: item.title,
      soldPrice: item.soldPrice,
      originalPrice: item.originalPrice,
      currency: item.currency,
      images: item.images,
      listingUrl: item.listingUrl,
      soldAt: item.soldAt,
      detectedAt: item.detectedAt,
      notifiedAt: item.notifiedAt,
      confirmationMethod: item.confirmationMethod,
      soldCount: item.soldCount,
      quantityAvailable: item.quantityAvailable
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    },
    summary: {
      totalSales: total,
      totalValue: totalValue._sum.soldPrice || 0
    }
  }
})
