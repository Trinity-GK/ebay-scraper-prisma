import { prisma } from '../../utils/prisma'

export default defineEventHandler(async () => {
  const devices = await prisma.device.findMany({
    orderBy: [
      { priority: 'asc' },
      { createdAt: 'asc' }
    ],
    select: {
      id: true,
      name: true,
      deviceId: true,
      clientId: true,
      hmacAlgorithm: true,
      hmacKeyExpiresInDays: true,
      registrationDate: true,
      fourPP: true,
      guid: true,
      isActive: true,
      lastUsedAt: true,
      lastError: true,
      lastErrorAt: true,
      requestCount: true,
      errorCount: true,
      priority: true,
      createdAt: true,
      updatedAt: true
      // Note: hmacKey is intentionally excluded for security
    }
  })

  return {
    devices,
    count: devices.length
  }
})
