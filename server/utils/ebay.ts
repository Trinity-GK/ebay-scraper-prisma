import { EbayClient } from '../../ebay'
import type { DeviceCredentials } from '../../ebay/types'
import { prisma, getSettings } from './prisma'

// Track which device was used last for round-robin rotation
let lastUsedDeviceIndex = -1

/**
 * Get the next available device using round-robin rotation
 */
export async function getNextDevice() {
  const devices = await prisma.device.findMany({
    where: { isActive: true },
    orderBy: [
      { priority: 'asc' },
      { lastUsedAt: 'asc' }
    ]
  })

  if (devices.length === 0) {
    return null
  }

  // Round-robin selection
  lastUsedDeviceIndex = (lastUsedDeviceIndex + 1) % devices.length
  return devices[lastUsedDeviceIndex]
}

/**
 * Create an EbayClient instance with credentials from a device in the database
 * Uses round-robin rotation between active devices
 */
export async function createEbayClient(): Promise<EbayClient> {
  const device = await getNextDevice()

  if (!device) {
    throw new Error('No active devices configured. Please add a device first.')
  }

  // Update last used timestamp
  await prisma.device.update({
    where: { id: device.id },
    data: { lastUsedAt: new Date() }
  })

  // Build device credentials
  const credentials: DeviceCredentials = {
    deviceId: device.deviceId,
    hmacKey: device.hmacKey,
    hmacAlgorithm: device.hmacAlgorithm,
    hmacKeyExpiresInDays: device.hmacKeyExpiresInDays,
    registrationDate: device.registrationDate.toISOString(),
    fourPP: device.fourPP,
    guid: device.guid,
    clientId: device.clientId
  }

  return new EbayClient(credentials)
}

/**
 * Create an EbayClient using a specific device by ID
 */
export async function createEbayClientForDevice(deviceId: string): Promise<EbayClient> {
  const device = await prisma.device.findUnique({
    where: { id: deviceId }
  })

  if (!device) {
    throw new Error(`Device not found: ${deviceId}`)
  }

  if (!device.isActive) {
    throw new Error(`Device is not active: ${device.name}`)
  }

  // Update last used timestamp
  await prisma.device.update({
    where: { id: device.id },
    data: { lastUsedAt: new Date() }
  })

  const credentials: DeviceCredentials = {
    deviceId: device.deviceId,
    hmacKey: device.hmacKey,
    hmacAlgorithm: device.hmacAlgorithm,
    hmacKeyExpiresInDays: device.hmacKeyExpiresInDays,
    registrationDate: device.registrationDate.toISOString(),
    fourPP: device.fourPP,
    guid: device.guid,
    clientId: device.clientId
  }

  return new EbayClient(credentials)
}

/**
 * Create EbayClient from device_credentials.json file (for testing/initial setup)
 */
export function createEbayClientFromFile(): EbayClient {
  return EbayClient.fromFile('./ebay/device_credentials.json')
}

/**
 * Import device credentials from the JSON file into the database as a new device
 */
export async function importDeviceCredentialsFromFile(): Promise<void> {
  // Read the file directly to get all fields
  const fs = await import('fs')
  const content = fs.readFileSync('./ebay/device_credentials.json', 'utf8')
  const credentials = JSON.parse(content) as DeviceCredentials

  // Check if device already exists
  const existing = await prisma.device.findUnique({
    where: { deviceId: credentials.deviceId }
  })

  if (existing) {
    // Update existing device
    await prisma.device.update({
      where: { deviceId: credentials.deviceId },
      data: {
        hmacKey: credentials.hmacKey,
        hmacAlgorithm: credentials.hmacAlgorithm,
        hmacKeyExpiresInDays: credentials.hmacKeyExpiresInDays,
        registrationDate: new Date(credentials.registrationDate),
        fourPP: credentials.fourPP,
        guid: credentials.guid,
        clientId: credentials.clientId
      }
    })
  } else {
    // Create new device
    await prisma.device.create({
      data: {
        name: `Imported Device ${credentials.deviceId.substring(0, 8)}`,
        deviceId: credentials.deviceId,
        hmacKey: credentials.hmacKey,
        hmacAlgorithm: credentials.hmacAlgorithm,
        hmacKeyExpiresInDays: credentials.hmacKeyExpiresInDays,
        registrationDate: new Date(credentials.registrationDate),
        fourPP: credentials.fourPP,
        guid: credentials.guid,
        clientId: credentials.clientId
      }
    })
  }
}

/**
 * Check if any device credentials are configured in the database
 */
export async function hasDeviceCredentials(): Promise<boolean> {
  const count = await prisma.device.count({
    where: { isActive: true }
  })
  return count > 0
}

/**
 * Record a successful request for a device
 */
export async function recordDeviceSuccess(deviceId: string): Promise<void> {
  await prisma.device.update({
    where: { deviceId },
    data: {
      lastUsedAt: new Date(),
      requestCount: { increment: 1 }
    }
  })
}

/**
 * Record an error for a device
 */
export async function recordDeviceError(deviceId: string, error: string): Promise<void> {
  await prisma.device.update({
    where: { deviceId },
    data: {
      lastError: error,
      lastErrorAt: new Date(),
      errorCount: { increment: 1 }
    }
  })
}

/**
 * Test proxy connection by making a request to a test endpoint
 */
export async function testProxyConnection(): Promise<{ success: boolean; error?: string }> {
  try {
    const settings = await getSettings()

    if (!settings.proxyEnabled || !settings.proxyUrl) {
      return { success: false, error: 'Proxy not configured or not enabled' }
    }

    // Build proxy URL with authentication if provided
    let proxyUrl = settings.proxyUrl
    if (settings.proxyUsername && settings.proxyPassword) {
      const url = new URL(settings.proxyUrl)
      url.username = encodeURIComponent(settings.proxyUsername)
      url.password = encodeURIComponent(settings.proxyPassword)
      proxyUrl = url.toString()
    }

    // Test by making a request to httpbin to check our IP
    const { HttpsProxyAgent } = await import('https-proxy-agent')
    const agent = new HttpsProxyAgent(proxyUrl)

    const response = await fetch('https://httpbin.org/ip', {
      // @ts-ignore - agent property exists
      agent
    })

    if (!response.ok) {
      return { success: false, error: `HTTP ${response.status}: ${response.statusText}` }
    }

    const data = await response.json() as { origin: string }
    return { success: true, error: `Connected via IP: ${data.origin}` }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}
