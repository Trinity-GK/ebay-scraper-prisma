import type { SoldItem } from '../../generated/prisma/client'
import { prisma, getSettings } from './prisma'

interface NotificationPayload {
  sellerName: string
  title: string
  price: number
  currency: string
  listingUrl: string
  imageUrl?: string
}

/**
 * Send a sale notification via configured channels (Slack, LINE)
 */
export async function sendSaleNotification(soldItem: SoldItem): Promise<void> {
  const settings = await getSettings()

  const payload: NotificationPayload = {
    sellerName: soldItem.sellerName,
    title: soldItem.title,
    price: soldItem.soldPrice,
    currency: soldItem.currency,
    listingUrl: soldItem.listingUrl,
    imageUrl: soldItem.images[0]
  }

  const promises: Promise<void>[] = []

  if (settings.slackEnabled && settings.slackWebhookUrl) {
    promises.push(sendSlackNotification(settings.slackWebhookUrl, payload))
  }

  if (settings.lineEnabled && settings.lineNotifyToken) {
    promises.push(sendLineNotification(settings.lineNotifyToken, payload))
  }

  await Promise.allSettled(promises)

  // Mark as notified
  await prisma.soldItem.update({
    where: { id: soldItem.id },
    data: { notifiedAt: new Date() }
  })
}

/**
 * Send notification to Slack via webhook
 * Format: Price, Title, Shop, URL
 */
export async function sendSlackNotification(
  webhookUrl: string,
  payload: NotificationPayload
): Promise<void> {
  // Format price with currency symbol
  const priceStr = payload.currency === 'USD'
    ? `$${payload.price.toLocaleString()}`
    : `${payload.currency} ${payload.price.toLocaleString()}`

  // Simple text format: Price, Title, Shop, URL
  const text = `${priceStr}, ${payload.title}, ${payload.sellerName},\n${payload.listingUrl}`

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ text })
  })

  if (!response.ok) {
    throw new Error(`Slack notification failed: ${response.statusText}`)
  }
}

/**
 * Send notification to LINE via LINE Notify API
 * Format: Price, Title, Shop, URL
 */
export async function sendLineNotification(
  token: string,
  payload: NotificationPayload
): Promise<void> {
  // Format price with currency symbol
  const priceStr = payload.currency === 'USD'
    ? `$${payload.price.toLocaleString()}`
    : `${payload.currency} ${payload.price.toLocaleString()}`

  // Simple text format: Price, Title, Shop, URL
  const message = `${priceStr}, ${payload.title}, ${payload.sellerName},\n${payload.listingUrl}`

  const response = await fetch('https://notify-api.line.me/api/notify', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ message })
  })

  if (!response.ok) {
    throw new Error(`LINE notification failed: ${response.statusText}`)
  }
}

/**
 * Send a test notification to verify configuration
 */
export async function sendTestNotification(
  channel: 'slack' | 'line'
): Promise<{ success: boolean; error?: string }> {
  const settings = await getSettings()

  const testPayload: NotificationPayload = {
    sellerName: 'Test Shop',
    title: 'Test Item - Notification Test',
    price: 1500,
    currency: 'USD',
    listingUrl: 'https://www.ebay.com/itm/123456789'
  }

  try {
    if (channel === 'slack') {
      if (!settings.slackWebhookUrl) {
        return { success: false, error: 'Slack webhook URL not configured' }
      }
      await sendSlackNotification(settings.slackWebhookUrl, testPayload)
    } else if (channel === 'line') {
      if (!settings.lineNotifyToken) {
        return { success: false, error: 'LINE Notify token not configured' }
      }
      await sendLineNotification(settings.lineNotifyToken, testPayload)
    }

    return { success: true }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}
