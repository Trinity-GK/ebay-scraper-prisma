import { prisma } from '../../utils/prisma'
import type { Tier } from '../../../generated/prisma/client'

interface CreateSellerBody {
  username: string
  storeName?: string
  tier?: Tier
  tierConfigId?: string
  minPrice?: number
  maxPrice?: number
  isActive?: boolean
}

export default defineEventHandler(async (event) => {
  const body = await readBody<CreateSellerBody>(event)

  // Validate required fields
  if (!body.username || typeof body.username !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.usernameRequired'
    })
  }

  // Clean username (remove @ if present)
  const username = body.username.trim().replace(/^@/, '')

  if (username.length < 1) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.usernameEmpty'
    })
  }

  // Check if seller already exists
  const existing = await prisma.seller.findUnique({
    where: { username }
  })

  if (existing) {
    throw createError({
      statusCode: 409,
      statusMessage: 'errors.sellerExists'
    })
  }

  // Validate tier if provided
  const validTiers: Tier[] = ['TIER_1', 'TIER_2', 'TIER_3']
  if (body.tier && !validTiers.includes(body.tier)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.invalidTier'
    })
  }

  // Validate price filters
  if (body.minPrice !== undefined && body.minPrice < 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.minPriceNegative'
    })
  }

  if (body.maxPrice !== undefined && body.maxPrice < 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.maxPriceNegative'
    })
  }

  if (body.minPrice !== undefined && body.maxPrice !== undefined && body.minPrice > body.maxPrice) {
    throw createError({
      statusCode: 400,
      statusMessage: 'errors.minPriceGreater'
    })
  }

  // Validate tierConfigId if provided
  if (body.tierConfigId) {
    const tierConfig = await prisma.tierConfig.findUnique({
      where: { id: body.tierConfigId }
    })
    if (!tierConfig) {
      throw createError({
        statusCode: 400,
        statusMessage: 'errors.invalidTierConfig'
      })
    }
  }

  // Create seller
  const seller = await prisma.seller.create({
    data: {
      username,
      storeName: body.storeName?.trim() || null,
      tier: body.tier || 'TIER_2',
      tierConfigId: body.tierConfigId || null,
      minPrice: body.minPrice ?? null,
      maxPrice: body.maxPrice ?? null,
      isActive: body.isActive ?? true
    }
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
    createdAt: seller.createdAt
  }
})
