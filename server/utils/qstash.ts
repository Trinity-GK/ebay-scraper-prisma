import { Client } from '@upstash/qstash'

export interface QStashSchedule {
  scheduleId: string
  cron: string
  destination: string
  method: string
  header?: Record<string, string[]>
  body?: string
  retries?: number
  callback?: string
  failureCallback?: string
  delay?: number
  createdAt: number
  paused?: boolean
}

export interface CreateScheduleOptions {
  destination: string
  cron: string
  body?: string | object
  headers?: Record<string, string>
  retries?: number
  callback?: string
  failureCallback?: string
}

export interface QStashService {
  listSchedules(): Promise<QStashSchedule[]>
  getSchedule(scheduleId: string): Promise<QStashSchedule | null>
  createSchedule(options: CreateScheduleOptions): Promise<QStashSchedule>
  deleteSchedule(scheduleId: string): Promise<void>
  pauseSchedule(scheduleId: string): Promise<void>
  resumeSchedule(scheduleId: string): Promise<void>
}

export function createQStashService(token: string): QStashService {
  const client = new Client({ token })

  return {
    async listSchedules(): Promise<QStashSchedule[]> {
      const schedules = await client.schedules.list()
      return schedules.map(s => ({
        scheduleId: s.scheduleId,
        cron: s.cron,
        destination: s.destination,
        method: s.method || 'POST',
        header: s.header,
        body: s.body,
        retries: s.retries,
        callback: s.callback,
        failureCallback: s.failureCallback,
        delay: s.delay,
        createdAt: s.createdAt,
        paused: s.isPaused
      }))
    },

    async getSchedule(scheduleId: string): Promise<QStashSchedule | null> {
      try {
        const s = await client.schedules.get(scheduleId)
        return {
          scheduleId: s.scheduleId,
          cron: s.cron,
          destination: s.destination,
          method: s.method || 'POST',
          header: s.header,
          body: s.body,
          retries: s.retries,
          callback: s.callback,
          failureCallback: s.failureCallback,
          delay: s.delay,
          createdAt: s.createdAt,
          paused: s.isPaused
        }
      } catch {
        return null
      }
    },

    async createSchedule(options: CreateScheduleOptions): Promise<QStashSchedule> {
      const body = typeof options.body === 'object'
        ? JSON.stringify(options.body)
        : options.body

      const result = await client.schedules.create({
        destination: options.destination,
        cron: options.cron,
        body,
        headers: options.headers,
        retries: options.retries,
        callback: options.callback,
        failureCallback: options.failureCallback
      })

      // Fetch the created schedule to get full details
      const schedule = await client.schedules.get(result.scheduleId)
      return {
        scheduleId: schedule.scheduleId,
        cron: schedule.cron,
        destination: schedule.destination,
        method: schedule.method || 'POST',
        header: schedule.header,
        body: schedule.body,
        retries: schedule.retries,
        callback: schedule.callback,
        failureCallback: schedule.failureCallback,
        delay: schedule.delay,
        createdAt: schedule.createdAt,
        paused: schedule.isPaused
      }
    },

    async deleteSchedule(scheduleId: string): Promise<void> {
      await client.schedules.delete(scheduleId)
    },

    async pauseSchedule(scheduleId: string): Promise<void> {
      await client.schedules.pause({ schedule: scheduleId })
    },

    async resumeSchedule(scheduleId: string): Promise<void> {
      await client.schedules.resume({ schedule: scheduleId })
    }
  }
}

// Helper to verify QStash webhook signature
export async function verifyQStashSignature(
  signature: string,
  body: string,
  signingKey: string
): Promise<boolean> {
  try {
    const { Receiver } = await import('@upstash/qstash')
    const receiver = new Receiver({
      currentSigningKey: signingKey,
      nextSigningKey: signingKey
    })

    await receiver.verify({
      signature,
      body
    })
    return true
  } catch {
    return false
  }
}
