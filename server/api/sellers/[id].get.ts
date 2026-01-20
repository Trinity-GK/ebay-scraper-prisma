import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Seller ID is required'
    })
  }

  const seller = await prisma.seller.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          items: true,
          soldItems: true,
          snapshots: true
        }
      },
      snapshots: {
        orderBy: { createdAt: 'desc' },
        take: 1
      }
    }
  })

  if (!seller) {
    throw createError({
      statusCode: 404,
      message: 'Seller not found'
    })
  }

  return {
    id: seller.id,
    username: seller.username,
    storeName: seller.storeName,
    sellerId: seller.sellerId,
    tier: seller.tier,
    minPrice: seller.minPrice,
    maxPrice: seller.maxPrice,
    isActive: seller.isActive,
    lastScrapedAt: seller.lastScrapedAt,
    createdAt: seller.createdAt,
    updatedAt: seller.updatedAt,
    itemCount: seller._count.items,
    soldCount: seller._count.soldItems,
    snapshotCount: seller._count.snapshots,
    lastSnapshot: seller.snapshots[0] || null
  }
})
