import { sendTestNotification } from '../../utils/notifications'

interface TestNotificationBody {
  channel: 'slack' | 'line'
}

export default defineEventHandler(async (event) => {
  const body = await readBody<TestNotificationBody>(event)

  if (!body.channel || !['slack', 'line'].includes(body.channel)) {
    throw createError({
      statusCode: 400,
      message: 'Invalid channel. Must be "slack" or "line"'
    })
  }

  const result = await sendTestNotification(body.channel)

  if (!result.success) {
    throw createError({
      statusCode: 400,
      message: result.error || 'Test notification failed'
    })
  }

  return {
    success: true,
    message: `Test notification sent to ${body.channel}`
  }
})
