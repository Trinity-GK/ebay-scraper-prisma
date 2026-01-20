import { prisma } from '../../utils/prisma'
import { createQStashService } from '../../utils/qstash'
import { createCronJobOrgService } from '../../utils/cronjob-org'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const query = getQuery(event)
  const service = query.service as 'qstash' | 'cronjob' | undefined

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Schedule ID is required'
    })
  }

  if (!service || !['qstash', 'cronjob'].includes(service)) {
    throw createError({
      statusCode: 400,
      message: 'service query parameter is required (qstash or cronjob)'
    })
  }

  const settings = await prisma.settings.findUnique({
    where: { id: 'singleton' }
  })

  if (!settings) {
    throw createError({
      statusCode: 500,
      message: 'Settings not configured'
    })
  }

  if (service === 'qstash') {
    if (!settings.qstashToken) {
      throw createError({
        statusCode: 400,
        message: 'QStash token not configured'
      })
    }

    const qstash = createQStashService(settings.qstashToken)
    await qstash.deleteSchedule(id)
  } else if (service === 'cronjob') {
    if (!settings.cronJobOrgApiKey) {
      throw createError({
        statusCode: 400,
        message: 'cron-job.org API key not configured'
      })
    }

    const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
    await cronjob.deleteJob(parseInt(id, 10))
  }

  // Delete execution tracking record
  await prisma.cronExecution.deleteMany({
    where: { externalId: id }
  })

  return { success: true }
})
