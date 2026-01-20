import { prisma } from '../../utils/prisma'
import type { Tier } from '../../../generated/prisma/client'

interface UpdateSellerBody {
  username?: string
  storeName?: string
  tier?: Tier
  tierConfigId?: string | null
  minPrice?: number | null
  maxPrice?: number | null
  isActive?: boolean
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<UpdateSellerBody>(event)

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

  // Build update data
  const updateData: Record<string, any> = {}

  // Update username if provided
  if (body.username !== undefined) {
    const username = body.username.trim().replace(/^@/, '')
    if (username.length < 1) {
      throw createError({
        statusCode: 400,
        message: 'Username cannot be empty'
      })
    }

    // Check if new username is taken by another seller
    if (username !== existing.username) {
      const duplicate = await prisma.seller.findUnique({
        where: { username }
      })
      if (duplicate) {
        throw createError({
          statusCode: 409,
          message: 'Username already taken by another seller'
        })
      }
    }
    updateData.username = username
  }

  // Update store name
  if (body.storeName !== undefined) {
    updateData.storeName = body.storeName?.trim() || null
  }

  // Update tier
  if (body.tier !== undefined) {
    const validTiers: Tier[] = ['TIER_1', 'TIER_2', 'TIER_3']
    if (!validTiers.includes(body.tier)) {
      throw createError({
        statusCode: 400,
        message: 'Invalid tier. Must be TIER_1, TIER_2, or TIER_3'
      })
    }
    updateData.tier = body.tier
  }

  // Update tierConfigId
  if (body.tierConfigId !== undefined) {
    if (body.tierConfigId !== null) {
      const tierConfig = await prisma.tierConfig.findUnique({
        where: { id: body.tierConfigId }
      })
      if (!tierConfig) {
        throw createError({
          statusCode: 400,
          message: 'Invalid tier configuration'
        })
      }
    }
    updateData.tierConfigId = body.tierConfigId
  }

  // Update price filters
  if (body.minPrice !== undefined) {
    if (body.minPrice !== null && body.minPrice < 0) {
      throw createError({
        statusCode: 400,
        message: 'Min price cannot be negative'
      })
    }
    updateData.minPrice = body.minPrice
  }

  if (body.maxPrice !== undefined) {
    if (body.maxPrice !== null && body.maxPrice < 0) {
      throw createError({
        statusCode: 400,
        message: 'Max price cannot be negative'
      })
    }
    updateData.maxPrice = body.maxPrice
  }

  // Validate min/max relationship
  const finalMinPrice = updateData.minPrice ?? existing.minPrice
  const finalMaxPrice = updateData.maxPrice ?? existing.maxPrice
  if (finalMinPrice !== null && finalMaxPrice !== null && finalMinPrice > finalMaxPrice) {
    throw createError({
      statusCode: 400,
      message: 'Min price cannot be greater than max price'
    })
  }

  // Update isActive
  if (body.isActive !== undefined) {
    updateData.isActive = body.isActive
  }

  // Only update if there are changes
  if (Object.keys(updateData).length === 0) {
    throw createError({
      statusCode: 400,
      message: 'No valid fields provided for update'
    })
  }

  const seller = await prisma.seller.update({
    where: { id },
    data: updateData
  })

  return {
    id: seller.id,
    username: seller.username,
    storeName: seller.storeName,
    tier: seller.tier,
    tierConfigId: seller.tierConfigId,
    minPrice: seller.minPrice,
    maxPrice: seller.maxPrice,
    isActive: seller.isActive,
    updatedAt: seller.updatedAt
  }
})
