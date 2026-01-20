import { prisma } from '../../utils/prisma'
import { syncTierCronJob } from '../../utils/tier-cron'

export default defineEventHandler(async (event) => {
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

  if (!name || !displayName) {
    throw createError({
      statusCode: 400,
      message: 'Name and displayName are required'
    })
  }

  // Check for duplicate name
  const existing = await prisma.tierConfig.findUnique({
    where: { name }
  })

  if (existing) {
    throw createError({
      statusCode: 409,
      message: 'A tier with this name already exists'
    })
  }

  const tier = await prisma.tierConfig.create({
    data: {
      name,
      displayName,
      description,
      color: color || '#6366f1',
      icon: icon || 'i-lucide-star',
      priority: priority ?? 0,
      dayInterval: dayInterval ?? 10,
      nightInterval: nightInterval ?? 60,
      nightModeStart: nightModeStart || '00:30',
      nightModeEnd: nightModeEnd || '05:30',
      cronInterval: cronInterval ?? 10,
      isActive: isActive ?? true
    }
  })

  // Auto-create cron job for this tier
  const cronResult = await syncTierCronJob(tier)
  if (!cronResult.success) {
    console.warn(`Failed to create cron job for tier ${tier.id}: ${cronResult.error}`)
  }

  return tier
})
