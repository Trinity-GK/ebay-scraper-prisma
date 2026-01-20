import { prisma } from '../../../utils/prisma'
import type { ItemStatus } from '../../../../generated/prisma/client'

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
  const status = query.status as ItemStatus | undefined
  const page = parseInt(query.page as string) || 1
  const limit = Math.min(parseInt(query.limit as string) || 50, 200)
  const skip = (page - 1) * limit

  // Build where clause
  const where: any = { sellerId: id }
  if (status) {
    where.status = status
  }

  // Get items with pagination
  const [items, total] = await Promise.all([
    prisma.item.findMany({
      where,
      orderBy: { lastSeenAt: 'desc' },
      skip,
      take: limit
    }),
    prisma.item.count({ where })
  ])

  return {
    items: items.map(item => ({
      id: item.id,
      itemId: item.itemId,
      title: item.title,
      price: item.price,
      currency: item.currency,
      images: item.images,
      status: item.status,
      listingUrl: item.listingUrl,
      condition: item.condition,
      firstSeenAt: item.firstSeenAt,
      lastSeenAt: item.lastSeenAt,
      disappearedAt: item.disappearedAt
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  }
})
