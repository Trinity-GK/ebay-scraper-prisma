export default defineNuxtRouteMiddleware(async (to) => {
  // Skip middleware for setup page itself
  if (to.path === '/setup') {
    return
  }

  // Skip for API routes
  if (to.path.startsWith('/api')) {
    return
  }

  // Check setup status
  try {
    const status = await $fetch<{ setupCompleted: boolean }>('/api/setup/status')

    // If setup is not complete, redirect to setup page
    if (!status.setupCompleted) {
      return navigateTo('/setup')
    }
  } catch {
    // If we can't check status, allow navigation
    // This prevents blocking if there's a server error
  }
})
