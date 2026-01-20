import { prisma } from '../../utils/prisma'
import { createQStashService } from '../../utils/qstash'
import { createCronJobOrgService, cronExpressionToSchedule } from '../../utils/cronjob-org'

interface UpdateScheduleBody {
  service: 'qstash' | 'cronjob'
  enabled?: boolean
  cron?: string
  name?: string
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<UpdateScheduleBody>(event)

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Schedule ID is required'
    })
  }

  const { service, enabled, cron, name } = body

  if (!service || !['qstash', 'cronjob'].includes(service)) {
    throw createError({
      statusCode: 400,
      message: 'service is required (qstash or cronjob)'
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

    // QStash doesn't support updating cron expression directly
    // You need to delete and recreate the schedule
    if (cron) {
      throw createError({
        statusCode: 400,
        message: 'QStash does not support updating cron expression. Delete and recreate the schedule instead.'
      })
    }

    // Handle enable/disable
    if (enabled !== undefined) {
      if (enabled) {
        await qstash.resumeSchedule(id)
      } else {
        await qstash.pauseSchedule(id)
      }
    }

    const schedule = await qstash.getSchedule(id)
    if (!schedule) {
      throw createError({
        statusCode: 404,
        message: 'Schedule not found'
      })
    }

    return {
      id: schedule.scheduleId,
      service: 'qstash',
      cron: schedule.cron,
      url: schedule.destination,
      enabled: !schedule.paused
    }
  } else if (service === 'cronjob') {
    if (!settings.cronJobOrgApiKey) {
      throw createError({
        statusCode: 400,
        message: 'cron-job.org API key not configured'
      })
    }

    const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)
    const jobId = parseInt(id, 10)

    const updates: Parameters<typeof cronjob.updateJob>[1] = {}

    if (enabled !== undefined) {
      updates.enabled = enabled
    }

    if (cron) {
      updates.schedule = cronExpressionToSchedule(cron)
    }

    if (name) {
      updates.title = name
    }

    const job = await cronjob.updateJob(jobId, updates)

    return {
      id: String(job.jobId),
      service: 'cronjob',
      name: job.title,
      url: job.url,
      enabled: job.enabled
    }
  }

  throw createError({
    statusCode: 400,
    message: 'Invalid service'
  })
})
