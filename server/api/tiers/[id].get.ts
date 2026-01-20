import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Tier ID is required'
    })
  }

  const tier = await prisma.tierConfig.findUnique({
    where: { id },
    include: {
      sellers: {
        select: {
          id: true,
          username: true,
          storeName: true,
          isActive: true,
          lastScrapedAt: true
        }
      },
      _count: {
        select: { sellers: true }
      }
    }
  })

  if (!tier) {
    throw createError({
      statusCode: 404,
      message: 'Tier not found'
    })
  }

  return {
    ...tier,
    sellerCount: tier._count.sellers
  }
})
