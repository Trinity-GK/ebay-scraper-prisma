import { updateSettings } from '../../utils/prisma'

export default defineEventHandler(async () => {
  await updateSettings({ setupCompleted: true })

  return { success: true }
})
