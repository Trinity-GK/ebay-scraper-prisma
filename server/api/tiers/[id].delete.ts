import { prisma } from '../../utils/prisma'
import { deleteTierCronJob } from '../../utils/tier-cron'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Tier ID is required'
    })
  }

  // Check if tier exists
  const existing = await prisma.tierConfig.findUnique({
    where: { id },
    include: {
      _count: {
        select: { sellers: true }
      }
    }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      message: 'Tier not found'
    })
  }

  // Prevent deletion if tier has sellers
  if (existing._count.sellers > 0) {
    throw createError({
      statusCode: 400,
      message: `Cannot delete tier with ${existing._count.sellers} assigned seller(s). Move sellers to another tier first.`
    })
  }

  // Delete the cron job from the external service first
  const cronResult = await deleteTierCronJob(existing)
  if (!cronResult.success) {
    console.warn(`Failed to delete cron job for tier ${id}: ${cronResult.error}`)
  }

  await prisma.tierConfig.delete({
    where: { id }
  })

  return { success: true }
})
