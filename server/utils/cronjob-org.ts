// cron-job.org API wrapper
// API Documentation: https://docs.cron-job.org/rest-api.html

const CRONJOB_API_BASE = 'https://api.cron-job.org'

export interface CronJobOrgJob {
  jobId: number
  enabled: boolean
  title: string
  saveResponses: boolean
  url: string
  auth: {
    enable: boolean
    user: string
    password: string
  }
  notification: {
    onFailure: boolean
    onSuccess: boolean
    onDisable: boolean
  }
  extendedData: {
    headers: Record<string, string>
    body: string
  }
  schedule: {
    timezone: string
    expiresAt: number
    hours: number[]
    mdays: number[]
    minutes: number[]
    months: number[]
    wdays: number[]
  }
  requestTimeout: number
  redirectSuccess: boolean
  folderId: number
  requestMethod: number // 0=GET, 1=POST, 2=OPTIONS, 3=HEAD, 4=PUT, 5=DELETE, 6=TRACE, 7=CONNECT, 8=PATCH
}

export interface CronJobOrgJobSummary {
  jobId: number
  enabled: boolean
  title: string
  url: string
  lastStatus: number
  lastDuration: number
  lastExecution: string
  nextExecution: string
}

export interface CreateCronJobOptions {
  title: string
  url: string
  enabled?: boolean
  schedule: {
    timezone?: string
    minutes?: number[]
    hours?: number[]
    mdays?: number[]
    months?: number[]
    wdays?: number[]
  }
  requestMethod?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  headers?: Record<string, string>
  body?: string
  auth?: {
    user: string
    password: string
  }
  saveResponses?: boolean
  notification?: {
    onFailure?: boolean
    onSuccess?: boolean
    onDisable?: boolean
  }
}

export interface CronJobOrgService {
  listJobs(): Promise<CronJobOrgJobSummary[]>
  getJob(jobId: number): Promise<CronJobOrgJob | null>
  createJob(options: CreateCronJobOptions): Promise<CronJobOrgJob>
  updateJob(jobId: number, options: Partial<CreateCronJobOptions>): Promise<CronJobOrgJob>
  deleteJob(jobId: number): Promise<void>
  enableJob(jobId: number): Promise<void>
  disableJob(jobId: number): Promise<void>
}

const REQUEST_METHOD_MAP: Record<string, number> = {
  GET: 0,
  POST: 1,
  OPTIONS: 2,
  HEAD: 3,
  PUT: 4,
  DELETE: 5,
  TRACE: 6,
  CONNECT: 7,
  PATCH: 8
}

export function createCronJobOrgService(apiKey: string): CronJobOrgService {
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  }

  async function apiRequest<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    // No retries - cron-job.org has strict 100 requests/day limit on free tier
    // If rate limited, fail fast and let caller use cached data
    const response = await fetch(`${CRONJOB_API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    })

    if (response.status === 429) {
      // Rate limited - don't retry, throw immediately
      console.warn('[cronjob-org] Rate limit hit (100 requests/day). Use cached data or wait until tomorrow.')
      throw new Error('cron-job.org API error: 429 Too Many Requests - daily limit reached')
    }

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`cron-job.org API error: ${response.status} ${errorText}`)
    }

    return response.json()
  }

  return {
    async listJobs(): Promise<CronJobOrgJobSummary[]> {
      const result = await apiRequest<{ jobs: CronJobOrgJobSummary[] }>('GET', '/jobs')
      console.log('[cronjob-org] listJobs raw response:', JSON.stringify(result))
      return result.jobs || []
    },

    async getJob(jobId: number): Promise<CronJobOrgJob | null> {
      try {
        const result = await apiRequest<{ jobDetails: CronJobOrgJob }>('GET', `/jobs/${jobId}`)
        return result.jobDetails
      } catch {
        return null
      }
    },

    async createJob(options: CreateCronJobOptions): Promise<CronJobOrgJob> {
      const job = {
        enabled: options.enabled ?? true,
        title: options.title,
        url: options.url,
        saveResponses: options.saveResponses ?? false,
        requestMethod: REQUEST_METHOD_MAP[options.requestMethod || 'POST'],
        schedule: {
          timezone: options.schedule.timezone || 'Asia/Tokyo',
          minutes: options.schedule.minutes || [-1],
          hours: options.schedule.hours || [-1],
          mdays: options.schedule.mdays || [-1],
          months: options.schedule.months || [-1],
          wdays: options.schedule.wdays || [-1],
          expiresAt: 0
        },
        extendedData: {
          headers: options.headers || {},
          body: options.body || ''
        },
        auth: options.auth
          ? { enable: true, user: options.auth.user, password: options.auth.password }
          : { enable: false, user: '', password: '' },
        notification: {
          onFailure: options.notification?.onFailure ?? true,
          onSuccess: options.notification?.onSuccess ?? false,
          onDisable: options.notification?.onDisable ?? false
        }
      }

      const result = await apiRequest<{ jobId: number }>('PUT', '/jobs', { job })
      const created = await this.getJob(result.jobId)
      if (!created) {
        throw new Error('Failed to fetch created job')
      }
      return created
    },

    async updateJob(jobId: number, options: Partial<CreateCronJobOptions>): Promise<CronJobOrgJob> {
      const existing = await this.getJob(jobId)
      if (!existing) {
        throw new Error(`Job ${jobId} not found`)
      }

      const job: Record<string, unknown> = {}

      if (options.enabled !== undefined) job.enabled = options.enabled
      if (options.title) job.title = options.title
      if (options.url) job.url = options.url
      if (options.saveResponses !== undefined) job.saveResponses = options.saveResponses
      if (options.requestMethod) job.requestMethod = REQUEST_METHOD_MAP[options.requestMethod]

      if (options.schedule) {
        job.schedule = {
          timezone: options.schedule.timezone || existing.schedule.timezone,
          minutes: options.schedule.minutes || existing.schedule.minutes,
          hours: options.schedule.hours || existing.schedule.hours,
          mdays: options.schedule.mdays || existing.schedule.mdays,
          months: options.schedule.months || existing.schedule.months,
          wdays: options.schedule.wdays || existing.schedule.wdays,
          expiresAt: existing.schedule.expiresAt
        }
      }

      if (options.headers || options.body) {
        job.extendedData = {
          headers: options.headers || existing.extendedData.headers,
          body: options.body || existing.extendedData.body
        }
      }

      if (options.auth) {
        job.auth = { enable: true, user: options.auth.user, password: options.auth.password }
      }

      if (options.notification) {
        job.notification = {
          onFailure: options.notification.onFailure ?? existing.notification.onFailure,
          onSuccess: options.notification.onSuccess ?? existing.notification.onSuccess,
          onDisable: options.notification.onDisable ?? existing.notification.onDisable
        }
      }

      await apiRequest('PATCH', `/jobs/${jobId}`, { job })
      const updated = await this.getJob(jobId)
      if (!updated) {
        throw new Error('Failed to fetch updated job')
      }
      return updated
    },

    async deleteJob(jobId: number): Promise<void> {
      await apiRequest('DELETE', `/jobs/${jobId}`)
    },

    async enableJob(jobId: number): Promise<void> {
      await this.updateJob(jobId, { enabled: true })
    },

    async disableJob(jobId: number): Promise<void> {
      await this.updateJob(jobId, { enabled: false })
    }
  }
}

// Helper to convert cron expression to cron-job.org schedule format
export function cronExpressionToSchedule(cron: string): {
  minutes: number[]
  hours: number[]
  mdays: number[]
  months: number[]
  wdays: number[]
} {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) {
    throw new Error('Invalid cron expression: must have 5 parts (minute hour day month weekday)')
  }

  const parsePart = (part: string, max: number): number[] => {
    if (part === '*') return [-1] // -1 means "all" in cron-job.org

    const values: number[] = []

    for (const segment of part.split(',')) {
      if (segment.includes('/')) {
        // Step value: */5 or 0-30/5
        const stepParts = segment.split('/')
        const range = stepParts[0] || '*'
        const step = stepParts[1] || '1'
        const stepNum = parseInt(step, 10)
        let start = 0
        let end = max

        if (range !== '*') {
          if (range.includes('-')) {
            const rangeParts = range.split('-')
            start = parseInt(rangeParts[0] || '0', 10)
            end = parseInt(rangeParts[1] || String(max), 10)
          } else {
            start = parseInt(range, 10)
          }
        }

        for (let i = start; i <= end; i += stepNum) {
          values.push(i)
        }
      } else if (segment.includes('-')) {
        // Range: 1-5
        const rangeParts = segment.split('-')
        const start = parseInt(rangeParts[0] || '0', 10)
        const end = parseInt(rangeParts[1] || String(max), 10)
        for (let i = start; i <= end; i++) {
          values.push(i)
        }
      } else {
        // Single value
        values.push(parseInt(segment, 10))
      }
    }

    return values.length > 0 ? [...new Set(values)].sort((a, b) => a - b) : [-1]
  }

  return {
    minutes: parsePart(parts[0] || '*', 59),
    hours: parsePart(parts[1] || '*', 23),
    mdays: parsePart(parts[2] || '*', 31),
    months: parsePart(parts[3] || '*', 12),
    wdays: parsePart(parts[4] || '*', 6)
  }
}

// Helper to convert cron-job.org schedule to cron expression
export function scheduleToCronExpression(schedule: {
  minutes: number[]
  hours: number[]
  mdays: number[]
  months: number[]
  wdays: number[]
}): string {
  const formatPart = (values: number[]): string => {
    if (values.length === 1 && values[0] === -1) return '*'
    return values.join(',')
  }

  return [
    formatPart(schedule.minutes),
    formatPart(schedule.hours),
    formatPart(schedule.mdays),
    formatPart(schedule.months),
    formatPart(schedule.wdays)
  ].join(' ')
}
