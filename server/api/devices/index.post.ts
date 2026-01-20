import { prisma } from '../../utils/prisma'

interface CreateDeviceBody {
  name: string
  deviceId: string
  clientId?: string
  hmacKey: string
  hmacAlgorithm?: string
  hmacKeyExpiresInDays?: number
  registrationDate?: string
  fourPP: string
  guid: string
  priority?: number
}

export default defineEventHandler(async (event) => {
  const body = await readBody<CreateDeviceBody>(event)

  // Validate required fields
  if (!body.name) {
    throw createError({
      statusCode: 400,
      message: 'Device name is required'
    })
  }

  if (!body.deviceId) {
    throw createError({
      statusCode: 400,
      message: 'Device ID is required'
    })
  }

  if (!body.hmacKey) {
    throw createError({
      statusCode: 400,
      message: 'HMAC Key is required'
    })
  }

  if (!body.fourPP) {
    throw createError({
      statusCode: 400,
      message: '4PP is required'
    })
  }

  if (!body.guid) {
    throw createError({
      statusCode: 400,
      message: 'GUID is required'
    })
  }

  // Check if device with same deviceId already exists
  const existing = await prisma.device.findUnique({
    where: { deviceId: body.deviceId }
  })

  if (existing) {
    throw createError({
      statusCode: 409,
      message: 'A device with this Device ID already exists'
    })
  }

  // Create the device
  const device = await prisma.device.create({
    data: {
      name: body.name,
      deviceId: body.deviceId,
      clientId: body.clientId || 'eBayInc52-907e-4b8a-ba0c-707469bb4d5',
      hmacKey: body.hmacKey,
      hmacAlgorithm: body.hmacAlgorithm || 'HMACSHA512',
      hmacKeyExpiresInDays: body.hmacKeyExpiresInDays || 365,
      registrationDate: body.registrationDate ? new Date(body.registrationDate) : new Date(),
      fourPP: body.fourPP,
      guid: body.guid,
      priority: body.priority ?? 0
    }
  })

  return {
    success: true,
    device: {
      id: device.id,
      name: device.name,
      deviceId: device.deviceId,
      isActive: device.isActive,
      createdAt: device.createdAt
    }
  }
})
