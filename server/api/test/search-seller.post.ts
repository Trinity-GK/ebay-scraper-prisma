import { createEbayClient, createEbayClientFromFile, hasDeviceCredentials } from '../../utils/ebay'

interface SearchSellerRequest {
  username: string
  page?: number
  limit?: number
}

export default defineEventHandler(async (event) => {
  const body = await readBody<SearchSellerRequest>(event)

  if (!body.username) {
    throw createError({
      statusCode: 400,
      message: 'Username is required'
    })
  }

  try {
    // Try database credentials first, fallback to file
    const hasDbCredentials = await hasDeviceCredentials()
    const client = hasDbCredentials
      ? await createEbayClient()
      : createEbayClientFromFile()

    // Search by seller username using the new client
    const items = await client.searchBySeller(body.username, {
      page: body.page || 1,
      limit: body.limit || 50
    })

    return {
      success: true,
      username: body.username,
      items,
      pagination: {
        page: body.page || 1,
        totalResults: items.length
      }
    }
  } catch (error) {
    console.error('Search seller error:', error)
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : 'Failed to search seller'
    })
  }
})
