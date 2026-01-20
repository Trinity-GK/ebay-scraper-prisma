import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Device ID is required'
    })
  }

  const device = await prisma.device.findUnique({
    where: { id }
  })

  if (!device) {
    throw createError({
      statusCode: 404,
      message: 'Device not found'
    })
  }

  // Return device with masked HMAC key
  return {
    ...device,
    hmacKey: '********' // Never expose the actual key
  }
})
