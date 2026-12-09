import { z } from 'zod'

const businessClockInput = z.string().datetime({ offset: true }).nullable()
let developmentOverride: Date | null = null

/**
 * A process-local clock override used only by the development testing centre.
 * Authentication/session expiry continues to use wall-clock time.
 */
export function businessNow() {
  return process.env.NODE_ENV === 'development' && developmentOverride
    ? new Date(developmentOverride)
    : new Date()
}

export function demoClockState() {
  return { enabled: process.env.NODE_ENV === 'development', overridden: !!developmentOverride,
    now: businessNow().toISOString() }
}

export function setDemoClock(raw: unknown) {
  if (process.env.NODE_ENV !== 'development') throw new Error('The virtual business clock is only available in development.')
  const value = businessClockInput.parse(raw)
  developmentOverride = value ? new Date(value) : null
  return demoClockState()
}
