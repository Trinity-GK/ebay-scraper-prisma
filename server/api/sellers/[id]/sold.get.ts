import { prisma } from '../../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const query = getQuery(event)

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Seller ID is required'
    })
  }

  // Check if seller exists
  const seller = await prisma.seller.findUnique({
    where: { id }
  })

  if (!seller) {
    throw createError({
      statusCode: 404,
      message: 'Seller not found'
    })
  }

  // Parse query params
  const page = parseInt(query.page as string) || 1
  const limit = Math.min(parseInt(query.limit as string) || 50, 200)
  const skip = (page - 1) * limit

  // Date filters
  const from = query.from ? new Date(query.from as string) : undefined
  const to = query.to ? new Date(query.to as string) : undefined

  // Build where clause
  const where: any = { sellerId: id }
  if (from || to) {
    where.soldAt = {}
    if (from) where.soldAt.gte = from
    if (to) where.soldAt.lte = to
  }

  // Get sold items with pagination
  const [soldItems, total] = await Promise.all([
    prisma.soldItem.findMany({
      where,
      orderBy: { soldAt: 'desc' },
      skip,
      take: limit
    }),
    prisma.soldItem.count({ where })
  ])

  return {
    soldItems: soldItems.map(item => ({
      id: item.id,
      itemId: item.itemId,
      ebayItemId: item.ebayItemId,
      title: item.title,
      soldPrice: item.soldPrice,
      originalPrice: item.originalPrice,
      currency: item.currency,
      images: item.images,
      listingUrl: item.listingUrl,
      soldAt: item.soldAt,
      detectedAt: item.detectedAt,
      notifiedAt: item.notifiedAt,
      confirmationMethod: item.confirmationMethod
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  }
})
