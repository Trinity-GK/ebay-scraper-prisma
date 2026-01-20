import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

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

  await prisma.device.delete({
    where: { id }
  })

  return {
    success: true,
    message: 'Device deleted successfully'
  }
})
