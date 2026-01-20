import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Seller ID is required'
    })
  }

  // Check if seller exists
  const existing = await prisma.seller.findUnique({
    where: { id }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      message: 'Seller not found'
    })
  }

  // Delete seller (cascades to items, snapshots, soldItems due to schema)
  await prisma.seller.delete({
    where: { id }
  })

  return {
    success: true,
    message: 'Seller deleted successfully'
  }
})
