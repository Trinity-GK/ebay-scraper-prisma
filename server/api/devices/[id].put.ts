import { prisma } from '../../utils/prisma'

interface UpdateDeviceBody {
  name?: string
  clientId?: string
  hmacKey?: string
  hmacAlgorithm?: string
  hmacKeyExpiresInDays?: number
  fourPP?: string
  guid?: string
  isActive?: boolean
  priority?: number
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<UpdateDeviceBody>(event)

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Device ID is required'
    })
  }

  // Check if device exists
  const existing = await prisma.device.findUnique({
    where: { id }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      message: 'Device not found'
    })
  }

  // Build update data
  const updateData: Record<string, any> = {}

  if (body.name !== undefined) updateData.name = body.name
  if (body.clientId !== undefined) updateData.clientId = body.clientId
  if (body.hmacKey !== undefined && body.hmacKey !== '') updateData.hmacKey = body.hmacKey
  if (body.hmacAlgorithm !== undefined) updateData.hmacAlgorithm = body.hmacAlgorithm
  if (body.hmacKeyExpiresInDays !== undefined) updateData.hmacKeyExpiresInDays = body.hmacKeyExpiresInDays
  if (body.fourPP !== undefined) updateData.fourPP = body.fourPP
  if (body.guid !== undefined) updateData.guid = body.guid
  if (body.isActive !== undefined) updateData.isActive = body.isActive
  if (body.priority !== undefined) updateData.priority = body.priority

  if (Object.keys(updateData).length === 0) {
    throw createError({
      statusCode: 400,
      message: 'No valid fields provided for update'
    })
  }

  const device = await prisma.device.update({
    where: { id },
    data: updateData
  })

  return {
    success: true,
    device: {
      id: device.id,
      name: device.name,
      deviceId: device.deviceId,
      isActive: device.isActive,
      updatedAt: device.updatedAt
    }
  }
})
