import { getSettings, prisma } from '../../utils/prisma'

export default defineEventHandler(async () => {
  const settings = await getSettings()

  // Check what's configured
  const deviceCount = await prisma.device.count({ where: { isActive: true } })
  const tierCount = await prisma.tierConfig.count({ where: { isActive: true } })
  const sellerCount = await prisma.seller.count()

  // Determine step statuses
  const steps = {
    device: {
      completed: deviceCount > 0,
      count: deviceCount
    },
    tiers: {
      completed: tierCount > 0,
      count: tierCount
    },
    cron: {
      completed: !!(settings.cronService && settings.cronCallbackUrl),
      service: settings.cronService,
      hasCallback: !!settings.cronCallbackUrl
    },
    notifications: {
      completed: settings.slackEnabled || settings.lineEnabled,
      slack: settings.slackEnabled,
      line: settings.lineEnabled
    },
    seller: {
      completed: sellerCount > 0,
      count: sellerCount
    }
  }

  // Required steps for basic functionality
  const requiredComplete = steps.device.completed && steps.tiers.completed

  return {
    setupCompleted: settings.setupCompleted,
    requiredComplete,
    steps,
    canComplete: requiredComplete
  }
})
