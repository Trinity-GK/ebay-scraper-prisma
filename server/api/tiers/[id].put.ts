import { prisma } from '../../utils/prisma'
import { syncTierCronJob } from '../../utils/tier-cron'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Tier ID is required'
    })
  }

  const body = await readBody(event)

  const {
    name,
    displayName,
    description,
    color,
    icon,
    priority,
    dayInterval,
    nightInterval,
    nightModeStart,
    nightModeEnd,
    cronInterval,
    isActive
  } = body

  // Check if tier exists
  const existing = await prisma.tierConfig.findUnique({
    where: { id }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      message: 'Tier not found'
    })
  }

  // Check for duplicate name (if name is being changed)
  if (name && name !== existing.name) {
    const duplicate = await prisma.tierConfig.findUnique({
      where: { name }
    })

    if (duplicate) {
      throw createError({
        statusCode: 409,
        message: 'A tier with this name already exists'
      })
    }
  }

  const tier = await prisma.tierConfig.update({
    where: { id },
    data: {
      name: name ?? existing.name,
      displayName: displayName ?? existing.displayName,
      description: description !== undefined ? description : existing.description,
      color: color ?? existing.color,
      icon: icon ?? existing.icon,
      priority: priority ?? existing.priority,
      dayInterval: dayInterval ?? existing.dayInterval,
      nightInterval: nightInterval ?? existing.nightInterval,
      nightModeStart: nightModeStart ?? existing.nightModeStart,
      nightModeEnd: nightModeEnd ?? existing.nightModeEnd,
      cronInterval: cronInterval ?? existing.cronInterval,
      isActive: isActive ?? existing.isActive
    }
  })

  // Sync cron job (create/update/delete based on tier state)
  const cronResult = await syncTierCronJob(tier)
  if (!cronResult.success) {
    console.warn(`Failed to sync cron job for tier ${tier.id}: ${cronResult.error}`)
  }

  return tier
})
