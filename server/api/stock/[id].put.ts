import { prisma } from '../../utils/prisma'

interface UpdateStockBody {
  notes?: string
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<UpdateStockBody>(event)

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

  // Update item (currently only notes can be updated)
  const stockItem = await prisma.stockItem.update({
    where: { id },
    data: {
      notes: body.notes ?? existing.notes
    }
  })

  return {
    id: stockItem.id,
    ebayItemId: stockItem.ebayItemId,
    sellerName: stockItem.sellerName,
    title: stockItem.title,
    price: stockItem.price,
    currency: stockItem.currency,
    images: stockItem.images,
    listingUrl: stockItem.listingUrl,
    notes: stockItem.notes,
    addedAt: stockItem.addedAt
  }
})
