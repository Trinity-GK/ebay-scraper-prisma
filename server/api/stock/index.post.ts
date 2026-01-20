import { prisma } from '../../utils/prisma'

interface AddStockBody {
  ebayItemId: string
  sellerName: string
  title: string
  price: number
  currency?: string
  images?: string[]
  listingUrl: string
  notes?: string
}

const MAX_STOCK_ITEMS = 300

export default defineEventHandler(async (event) => {
  const body = await readBody<AddStockBody>(event)

  // Validate required fields
  if (!body.ebayItemId || !body.sellerName || !body.title || !body.listingUrl) {
    throw createError({
      statusCode: 400,
      message: 'Missing required fields: ebayItemId, sellerName, title, listingUrl'
    })
  }

  if (body.price === undefined || body.price < 0) {
    throw createError({
      statusCode: 400,
      message: 'Invalid price'
    })
  }

  // Check if item already exists in stock
  const existing = await prisma.stockItem.findUnique({
    where: { ebayItemId: body.ebayItemId }
  })

  if (existing) {
    throw createError({
      statusCode: 409,
      message: 'Item already in stock'
    })
  }

  // Check stock limit
  const currentCount = await prisma.stockItem.count()

  if (currentCount >= MAX_STOCK_ITEMS) {
    // Delete oldest item to make room
    const oldestItem = await prisma.stockItem.findFirst({
      orderBy: { addedAt: 'asc' }
    })

    if (oldestItem) {
      await prisma.stockItem.delete({
        where: { id: oldestItem.id }
      })
    }
  }

  // Create stock item
  const stockItem = await prisma.stockItem.create({
    data: {
      ebayItemId: body.ebayItemId,
      sellerName: body.sellerName,
      title: body.title,
      price: body.price,
      currency: body.currency || 'JPY',
      images: body.images || [],
      listingUrl: body.listingUrl,
      notes: body.notes || null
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
