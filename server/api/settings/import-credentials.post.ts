import { importDeviceCredentialsFromFile, hasDeviceCredentials } from '../../utils/ebay'

export default defineEventHandler(async () => {
  try {
    await importDeviceCredentialsFromFile()
    const hasCredentials = await hasDeviceCredentials()

    return {
      success: true,
      message: 'Device credentials imported successfully',
      hasCredentials
    }
  } catch (error) {
    console.error('Failed to import credentials:', error)
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : 'Failed to import credentials'
    })
  }
})
