import { prisma } from '../../utils/prisma'

export default defineEventHandler(async () => {
  const tiers = await prisma.tierConfig.findMany({
    orderBy: { priority: 'asc' },
    include: {
      _count: {
        select: { sellers: true }
      }
    }
  })

  return tiers.map(tier => ({
    ...tier,
    sellerCount: tier._count.sellers
  }))
})
