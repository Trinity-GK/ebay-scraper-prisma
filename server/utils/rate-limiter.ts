import { prisma, getSettings, updateSettings } from './prisma'

/**
 * Check if we can make an API call (within daily limit)
 */
export async function canMakeApiCall(): Promise<boolean> {
  const settings = await getSettings()
  await resetDailyCounterIfNeeded(settings)

  return settings.dailyApiCalls < settings.maxDailyApiCalls
}

/**
 * Increment the API call counter
 */
export async function incrementApiCallCounter(count: number = 1): Promise<void> {
  const settings = await getSettings()
  await resetDailyCounterIfNeeded(settings)

  await updateSettings({
    dailyApiCalls: settings.dailyApiCalls + count
  })
}

/**
 * Get current API usage stats
 */
export async function getApiUsageStats(): Promise<{
  used: number
  limit: number
  remaining: number
  resetAt: Date | null
  percentUsed: number
}> {
  const settings = await getSettings()
  await resetDailyCounterIfNeeded(settings)

  const used = settings.dailyApiCalls
  const limit = settings.maxDailyApiCalls
  const remaining = Math.max(0, limit - used)
  const percentUsed = Math.round((used / limit) * 100)

  return {
    used,
    limit,
    remaining,
    resetAt: settings.dailyApiCallsResetAt,
    percentUsed
  }
}

/**
 * Reset daily counter if it's a new day (UTC)
 */
async function resetDailyCounterIfNeeded(settings: Awaited<ReturnType<typeof getSettings>>): Promise<void> {
  const now = new Date()
  const resetAt = settings.dailyApiCallsResetAt

  // If no reset date set, or it's a new day, reset the counter
  if (!resetAt || isNewDay(resetAt, now)) {
    await updateSettings({
      dailyApiCalls: 0,
      dailyApiCallsResetAt: getNextMidnightUTC()
    })
  }
}

/**
 * Check if current time is past the reset time
 */
function isNewDay(resetAt: Date, now: Date): boolean {
  return now >= resetAt
}

/**
 * Get the next midnight UTC
 */
function getNextMidnightUTC(): Date {
  const now = new Date()
  const tomorrow = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0, 0, 0, 0
  ))
  return tomorrow
}

/**
 * Check if currently in night mode (reduced scraping)
 */
export async function isNightMode(): Promise<boolean> {
  const settings = await getSettings()
  const now = new Date()

  // Parse night mode times (format: "HH:mm")
  const startParts = settings.nightModeStart.split(':').map(Number)
  const endParts = settings.nightModeEnd.split(':').map(Number)
  const startHour = startParts[0] ?? 0
  const startMin = startParts[1] ?? 30
  const endHour = endParts[0] ?? 5
  const endMin = endParts[1] ?? 30

  // Convert to JST (UTC+9) for comparison since that's the target timezone
  const jstHour = (now.getUTCHours() + 9) % 24
  const jstMin = now.getUTCMinutes()

  const currentMinutes = jstHour * 60 + jstMin
  const startMinutes = startHour * 60 + startMin
  const endMinutes = endHour * 60 + endMin

  // Handle overnight case (e.g., 23:00 to 05:00)
  if (startMinutes > endMinutes) {
    return currentMinutes >= startMinutes || currentMinutes < endMinutes
  }

  return currentMinutes >= startMinutes && currentMinutes < endMinutes
}

/**
 * Get the scraping interval for a tier based on current time
 */
export async function getScrapeInterval(tier: 'TIER_1' | 'TIER_2' | 'TIER_3'): Promise<number> {
  const nightMode = await isNightMode()

  // Return interval in minutes
  switch (tier) {
    case 'TIER_1':
      return nightMode ? 60 : 2
    case 'TIER_2':
      return nightMode ? 60 : 10
    case 'TIER_3':
      return 120 // Always 2 hours
    default:
      return 60
  }
}
