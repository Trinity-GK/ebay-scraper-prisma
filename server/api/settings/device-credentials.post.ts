import { prisma } from '../../utils/prisma'

interface DeviceCredentialsBody {
  // Required credentials
  deviceId: string
  hmacKey: string
  fourPP: string
  guid: string
  clientId: string

  // Optional metadata
  name?: string
  hmacAlgorithm?: string
  hmacKeyExpiresInDays?: number
  registrationDate?: string

  // Optional status update
  error?: string
}

export default defineEventHandler(async (event) => {
  const body = await readBody<DeviceCredentialsBody>(event)

  // Validate required fields
  if (!body.deviceId || !body.hmacKey || !body.fourPP || !body.guid || !body.clientId) {
    throw createError({
      statusCode: 400,
      message: 'Missing required fields: deviceId, hmacKey, fourPP, guid, clientId'
    })
  }

  try {
    // Check if device already exists
    const existing = await prisma.device.findUnique({
      where: { deviceId: body.deviceId }
    })

    let device

    if (existing) {
      // Update existing device
      const updateData: Record<string, any> = {
        hmacKey: body.hmacKey,
        fourPP: body.fourPP,
        guid: body.guid,
        clientId: body.clientId,
        hmacAlgorithm: body.hmacAlgorithm || 'HMACSHA512',
        hmacKeyExpiresInDays: body.hmacKeyExpiresInDays || 365,
        lastUsedAt: new Date(),
        requestCount: { increment: 1 }
      }

      if (body.name) updateData.name = body.name
      if (body.registrationDate) updateData.registrationDate = new Date(body.registrationDate)

      // Track errors if reported
      if (body.error) {
        updateData.lastError = body.error
        updateData.lastErrorAt = new Date()
        updateData.errorCount = { increment: 1 }
      }

      device = await prisma.device.update({
        where: { deviceId: body.deviceId },
        data: updateData
      })
    } else {
      // Create new device
      device = await prisma.device.create({
        data: {
          name: body.name || `Device ${body.deviceId.substring(0, 8)}`,
          deviceId: body.deviceId,
          hmacKey: body.hmacKey,
          fourPP: body.fourPP,
          guid: body.guid,
          clientId: body.clientId,
          hmacAlgorithm: body.hmacAlgorithm || 'HMACSHA512',
          hmacKeyExpiresInDays: body.hmacKeyExpiresInDays || 365,
          registrationDate: body.registrationDate ? new Date(body.registrationDate) : new Date(),
          lastUsedAt: new Date(),
          requestCount: 1
        }
      })
    }

    return {
      success: true,
      message: existing ? 'Device credentials updated' : 'Device credentials saved',
      deviceId: device.deviceId,
      id: device.id,
      name: device.name,
      registrationDate: device.registrationDate,
      requestCount: device.requestCount,
      updatedAt: device.updatedAt
    }
  } catch (error) {
    console.error('Failed to save device credentials:', error)
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : 'Failed to save device credentials'
    })
  }
})
