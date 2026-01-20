import { PrismaClient } from '../../generated/prisma/client'

// Prevent multiple instances of Prisma Client in development
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error']
})

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}

/**
 * Retry a database operation with exponential backoff
 * Handles connection resets and transient errors
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: {
    maxRetries?: number
    initialDelayMs?: number
    maxDelayMs?: number
    retryableErrors?: string[]
  } = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelayMs = 100,
    maxDelayMs = 2000,
    retryableErrors = [
      'ConnectionReset',
      'connection was forcibly closed',
      'Connection refused',
      'ECONNRESET',
      'ETIMEDOUT',
      'ENOTFOUND',
      'P1001', // Prisma: Can't reach database server
      'P1002', // Prisma: Database server timed out
      'P1008', // Prisma: Operations timed out
      'P1017', // Prisma: Server has closed the connection
      'P2024', // Prisma: Connection pool timeout
    ]
  } = options

  let lastError: Error | undefined
  let delay = initialDelayMs

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      return await operation()
    } catch (error: any) {
      lastError = error
      const errorMessage = error?.message || ''
      const errorCode = error?.code || ''

      // Check if this is a retryable error
      const isRetryable = retryableErrors.some(
        pattern => errorMessage.includes(pattern) || errorCode.includes(pattern)
      )

      if (!isRetryable || attempt > maxRetries) {
        throw error
      }

      console.warn(
        `[Prisma] Retryable error on attempt ${attempt}/${maxRetries + 1}: ${errorMessage.substring(0, 100)}`
      )

      // Wait before retrying with exponential backoff
      await new Promise(resolve => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, maxDelayMs)

      // Attempt to reconnect
      try {
        await prisma.$disconnect()
        await prisma.$connect()
      } catch {
        // Ignore reconnect errors, the next operation will try again
      }
    }
  }

  throw lastError
}

// Helper to get or create singleton settings
export async function getSettings() {
  return withRetry(async () => {
    let settings = await prisma.settings.findUnique({
      where: { id: 'singleton' }
    })

    if (!settings) {
      settings = await prisma.settings.create({
        data: { id: 'singleton' }
      })
    }

    return settings
  })
}

// Helper to update settings
export async function updateSettings(data: Record<string, any>) {
  return withRetry(async () => {
    // First ensure the settings record exists
    await prisma.settings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' }
    })

    // Then update with the provided data
    return prisma.settings.update({
      where: { id: 'singleton' },
      data
    })
  })
}
