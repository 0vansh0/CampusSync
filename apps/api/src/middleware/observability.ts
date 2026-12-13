import { performance } from 'node:perf_hooks'
import type { RequestHandler } from 'express'
import { log, requestIdFromHeader, withRequestContext } from '../modules/observability/logger.js'
import { recordRequest } from '../modules/observability/metrics.js'

export const observabilityMiddleware: RequestHandler = (request, response, next) => {
  const requestId = requestIdFromHeader(request.get('x-campus-request-id'))
  const started = performance.now()
  response.setHeader('x-campus-request-id', requestId)
  response.setHeader('Cache-Control', 'no-store')
  response.once('finish', () => {
    const durationMs = performance.now() - started
    const routePath = request.route?.path
    const route = typeof routePath === 'string' ? `${request.baseUrl}${routePath}` : 'unmatched'
    const method = /^[A-Z]{1,10}$/.test(request.method) ? request.method : 'OTHER'
    recordRequest(method, route, response.statusCode, durationMs)
    withRequestContext(requestId, () => log(response.statusCode >= 500 ? 'error' : 'info', 'http.request.completed', {
      method, route, status: response.statusCode, durationMs: Number(durationMs.toFixed(2)),
    }))
  })
  withRequestContext(requestId, next)
}

