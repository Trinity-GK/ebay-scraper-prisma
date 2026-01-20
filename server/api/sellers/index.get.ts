import { prisma } from '../../utils/prisma'
import type { Tier } from '../../../generated/prisma/client'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  // Filter by tier (legacy) or tierConfigId (new dynamic tier)
  const tier = query.tier as Tier | undefined
  const tierConfigId = query.tierConfigId as string | undefined
  const isActive = query.active === 'true' ? true : query.active === 'false' ? false : undefined

  const sellers = await prisma.seller.findMany({
    where: {
      ...(tier && { tier }),
      ...(tierConfigId && { tierConfigId }),
      ...(isActive !== undefined && { isActive })
    },
    include: {
      _count: {
        select: {
          items: true,
          soldItems: true
        }
      }
    },
    orderBy: [
      { tier: 'asc' },
      { createdAt: 'desc' }
    ]
  })

  return sellers.map(seller => ({
    id: seller.id,
    username: seller.username,
    storeName: seller.storeName,
    sellerId: seller.sellerId,
    tier: seller.tier,
    tierConfigId: seller.tierConfigId,
    minPrice: seller.minPrice,
    maxPrice: seller.maxPrice,
    isActive: seller.isActive,
    lastScrapedAt: seller.lastScrapedAt,
    createdAt: seller.createdAt,
    updatedAt: seller.updatedAt,
    itemCount: seller._count.items,
    soldCount: seller._count.soldItems
  }))
})
