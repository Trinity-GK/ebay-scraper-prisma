import { testProxyConnection } from '../../utils/ebay'

export default defineEventHandler(async () => {
  const result = await testProxyConnection()

  if (!result.success) {
    throw createError({
      statusCode: 400,
      message: result.error || 'Proxy connection test failed'
    })
  }

  return {
    success: true,
    message: result.error // Contains the connected IP info
  }
})
