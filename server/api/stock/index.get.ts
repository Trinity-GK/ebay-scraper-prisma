import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  // Parse query params
  const page = parseInt(query.page as string) || 1
  const limit = Math.min(parseInt(query.limit as string) || 50, 100)
  const skip = (page - 1) * limit

  // Search filter
  const search = query.search as string | undefined

  // Build where clause
  const where: any = {}
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { sellerName: { contains: search, mode: 'insensitive' } }
    ]
  }

  // Get stock items with pagination
  const [stockItems, total] = await Promise.all([
    prisma.stockItem.findMany({
      where,
      orderBy: { addedAt: 'desc' },
      skip,
      take: limit
    }),
    prisma.stockItem.count({ where })
  ])

  return {
    stockItems: stockItems.map(item => ({
      id: item.id,
      ebayItemId: item.ebayItemId,
      sellerName: item.sellerName,
      title: item.title,
      price: item.price,
      currency: item.currency,
      images: item.images,
      listingUrl: item.listingUrl,
      notes: item.notes,
      addedAt: item.addedAt
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    },
    maxItems: 300
  }
})
