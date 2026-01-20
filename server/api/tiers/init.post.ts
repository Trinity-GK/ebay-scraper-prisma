import { prisma } from '../../utils/prisma'

// Default tier configurations matching documentation
// Night mode: 00:30-05:30 JST
// Calculate GCD (Greatest Common Divisor) for optimal cron interval
function gcd(a: number, b: number): number {
  while (b !== 0) {
    const temp = b
    b = a % b
    a = temp
  }
  return a
}

const defaultTiers = [
  {
    name: 'tier1',
    displayName: 'Tier 1',
    description: '高優先度 - 2分毎（日中）/ 60分毎（夜間）',
    color: '#ef4444',
    icon: 'i-lucide-flame',
    priority: 1,
    nightModeStart: '00:30', // Night mode starts at 00:30 JST
    nightModeEnd: '05:30', // Night mode ends at 05:30 JST
    dayInterval: 2, // Every 2 minutes during day (05:30-00:30 JST)
    nightInterval: 60, // Every 60 minutes during night (00:30-05:30 JST)
    cronInterval: gcd(2, 60) // = 2 minutes
  },
  {
    name: 'tier2',
    displayName: 'Tier 2',
    description: '中優先度 - 10分毎（日中）/ 60分毎（夜間）',
    color: '#f59e0b',
    icon: 'i-lucide-star',
    priority: 2,
    nightModeStart: '00:30',
    nightModeEnd: '05:30',
    dayInterval: 10, // Every 10 minutes during day
    nightInterval: 60, // Every 60 minutes during night
    cronInterval: gcd(10, 60) // = 10 minutes
  },
  {
    name: 'tier3',
    displayName: 'Tier 3',
    description: '低優先度 - 2時間毎（常時）',
    color: '#6366f1',
    icon: 'i-lucide-clock',
    priority: 3,
    nightModeStart: '00:30',
    nightModeEnd: '05:30',
    dayInterval: 120, // Every 2 hours (fixed)
    nightInterval: 120, // Every 2 hours (fixed)
    cronInterval: gcd(120, 120) // = 120 minutes
  }
]

export default defineEventHandler(async () => {
  const results = {
    created: [] as string[],
    skipped: [] as string[],
    errors: [] as string[]
  }

  for (const tier of defaultTiers) {
    try {
      const existing = await prisma.tierConfig.findUnique({
        where: { name: tier.name }
      })

      if (existing) {
        results.skipped.push(tier.name)
        continue
      }

      await prisma.tierConfig.create({
        data: {
          name: tier.name,
          displayName: tier.displayName,
          description: tier.description,
          color: tier.color,
          icon: tier.icon,
          priority: tier.priority,
          nightModeStart: tier.nightModeStart,
          nightModeEnd: tier.nightModeEnd,
          dayInterval: tier.dayInterval,
          nightInterval: tier.nightInterval,
          cronInterval: tier.cronInterval,
          isActive: true
        }
      })

      results.created.push(tier.name)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      results.errors.push(`${tier.name}: ${message}`)
    }
  }

  return {
    success: results.errors.length === 0,
    ...results
  }
})
