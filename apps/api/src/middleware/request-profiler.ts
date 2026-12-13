import { AsyncLocalStorage } from 'node:async_hooks'
import { performance } from 'node:perf_hooks'
import type { RequestHandler } from 'express'
import { currentRequestId, log } from '../modules/observability/logger.js'

type Profile = { requestId: string; phasesMs: Record<string, number> }
const current = new AsyncLocalStorage<Profile>()

export function profilingEnabled() {
  return process.env.QA_PERF_PROFILE === 'true' && process.env.QA_ENVIRONMENT === 'disposable' && process.env.QA_TESTS_ALLOWED === 'true'
}

export function profilePhase<T>(name: string, work: () => PromiseLike<T>): Promise<T>
export function profilePhase<T>(name: string, work: () => T): T
export function profilePhase<T>(name: string, work: () => T | PromiseLike<T>): T | Promise<T> {
  const profile = current.getStore()
  if (!profile) return work() as T | Promise<T>
  const started = performance.now()
  const record = () => { profile.phasesMs[name] = (profile.phasesMs[name] ?? 0) + (performance.now() - started) }
  try {
    const result = work()
    if (result && typeof result === 'object' && 'then' in result) return Promise.resolve(result).finally(record)
    record()
    return result
  } catch (error) { record(); throw error }
}

export const requestProfiler: RequestHandler = (request, response, next) => {
  if (!profilingEnabled()) return next()
  const profile: Profile = { requestId: currentRequestId() ?? 'unavailable', phasesMs: {} }
  const started = performance.now()
  response.once('finish', () => {
    const routePath = request.route?.path
    const route = typeof routePath === 'string' ? `${request.baseUrl}${routePath}` : 'unmatched'
    log('info', 'qa.request.profile', { method: request.method, route, status: response.statusCode,
      serverDurationMs: Number((performance.now() - started).toFixed(2)), phasesMs: profile.phasesMs })
  })
  current.run(profile, next)
}
