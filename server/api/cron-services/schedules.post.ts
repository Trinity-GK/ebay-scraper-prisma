import { prisma } from '../../utils/prisma'
import { createQStashService } from '../../utils/qstash'
import { createCronJobOrgService, cronExpressionToSchedule } from '../../utils/cronjob-org'

interface CreateScheduleBody {
  service: 'qstash' | 'cronjob'
  name: string
  cron: string
  jobType: 'scrape-tier'
  tierId?: string
  enabled?: boolean
}

export default defineEventHandler(async (event) => {
  const body = await readBody<CreateScheduleBody>(event)

  const { service, name, cron, jobType, tierId, enabled = true } = body

  if (!service || !name || !cron || !jobType) {
    throw createError({
      statusCode: 400,
      message: 'service, name, cron, and jobType are required'
    })
  }

  if (jobType === 'scrape-tier' && !tierId) {
    throw createError({
      statusCode: 400,
      message: 'tierId is required for scrape-tier jobs'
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

  if (!settings.cronCallbackUrl) {
    throw createError({
      statusCode: 400,
      message: 'Callback URL not configured in settings'
    })
  }

  // Build the callback URL
  const callbackUrl = new URL('/api/cron/execute', settings.cronCallbackUrl)
  callbackUrl.searchParams.set('jobType', jobType)
  if (tierId) {
    callbackUrl.searchParams.set('tierId', tierId)
  }

  const cronSecret = process.env.CRON_SECRET

  if (service === 'qstash') {
    if (!settings.qstashToken) {
      throw createError({
        statusCode: 400,
        message: 'QStash token not configured'
      })
    }

    const qstash = createQStashService(settings.qstashToken)

    const schedule = await qstash.createSchedule({
      destination: callbackUrl.toString(),
      cron,
      body: JSON.stringify({ jobType, tierId, scheduleName: name }),
      headers: cronSecret ? { Authorization: `Bearer ${cronSecret}` } : undefined
    })

    // Create execution tracking record
    await prisma.cronExecution.create({
      data: {
        externalId: schedule.scheduleId,
        service: 'qstash'
      }
    })

    if (!enabled) {
      await qstash.pauseSchedule(schedule.scheduleId)
    }

    return {
      id: schedule.scheduleId,
      service: 'qstash',
      name,
      cron: schedule.cron,
      url: schedule.destination,
      enabled
    }
  } else if (service === 'cronjob') {
    if (!settings.cronJobOrgApiKey) {
      throw createError({
        statusCode: 400,
        message: 'cron-job.org API key not configured'
      })
    }

    const cronjob = createCronJobOrgService(settings.cronJobOrgApiKey)

    const schedule = cronExpressionToSchedule(cron)

    const job = await cronjob.createJob({
      title: name,
      url: callbackUrl.toString(),
      enabled,
      schedule: {
        timezone: 'Asia/Tokyo',
        ...schedule
      },
      requestMethod: 'POST',
      headers: cronSecret ? { Authorization: `Bearer ${cronSecret}` } : undefined,
      body: JSON.stringify({ jobType, tierId, scheduleName: name })
    })

    // Create execution tracking record
    await prisma.cronExecution.create({
      data: {
        externalId: String(job.jobId),
        service: 'cronjob'
      }
    })

    return {
      id: String(job.jobId),
      service: 'cronjob',
      name: job.title,
      cron,
      url: job.url,
      enabled: job.enabled
    }
  }

  throw createError({
    statusCode: 400,
    message: 'Invalid service. Must be "qstash" or "cronjob"'
  })
})
