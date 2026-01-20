import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Stock item ID is required'
    })
  }

  // Check if item exists
  const existing = await prisma.stockItem.findUnique({
    where: { id }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      message: 'Stock item not found'
    })
  }

  // Delete item
  await prisma.stockItem.delete({
    where: { id }
  })

  return {
    success: true,
    message: 'Stock item removed'
  }
})
