import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Config } from '../apps/api/src/config/env.js'
import { observabilityMiddleware } from '../apps/api/src/middleware/observability.js'
import { log, requestIdFromHeader } from '../apps/api/src/modules/observability/logger.js'
import { observabilitySnapshot, recordAssistant, recordRequest, recordRealtimeConnection, recordRealtimePublish, recordJob, resetObservabilityForTests } from '../apps/api/src/modules/observability/metrics.js'
import { createApp } from '../apps/api/src/app.js'

const config = {
  NODE_ENV: 'test', PORT: 3001, HOST: '127.0.0.1', BACKGROUND_PROCESSING_MODE: 'embedded',
  APP_ORIGIN: 'http://localhost:5173', DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
  ACCESS_TOKEN_SECRET: 'x'.repeat(40), REQUIRE_BACKGROUND_WORKER: false,
  LOG_LEVEL: 'error', OBSERVABILITY_OUTBOX_AGE_WARN_SECONDS: 300, OBSERVABILITY_API_ERROR_RATIO_WARN: 0.05,
} as Config

afterEach(() => {
  resetObservabilityForTests()
  vi.restoreAllMocks()
})

describe('observability privacy and bounded metrics', () => {
  it('redacts secrets and private content and strips log-injection newlines', () => {
    const sink = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    log('info', 'test.event', { authorization: 'Bearer private', message: 'private prompt\nforbidden', safeLabel: 'line1\nline2' })
    const emitted = JSON.parse(String(sink.mock.calls[0][0])) as Record<string, unknown>
    expect(emitted.authorization).toBe('[REDACTED]')
    expect(emitted.message).toBe('[REDACTED]')
    expect(emitted.safeLabel).toBe('line1 line2')
    expect(JSON.stringify(emitted)).not.toContain('private')
  })

  it('creates a request ID when the supplied correlation value is unsafe', () => {
    const generated = requestIdFromHeader('bad\r\nforged')
    expect(generated).toMatch(/^[0-9a-f-]{36}$/i)
    expect(requestIdFromHeader('request-123')).toBe('request-123')
  })

  it('records a route template without recording a path identifier', async () => {
    const app = express()
    app.use(observabilityMiddleware)
    app.get('/students/:studentId', (_req, res) => res.json({ status: 'ok' }))
    const sink = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const response = await request(app).get('/students/ROLL-PRIVATE-123').set('x-campus-request-id', 'request-123').expect(200)
    expect(response.headers['x-campus-request-id']).toBe('request-123')
    expect(sink.mock.calls.some(call => String(call[0]).includes('request-123'))).toBe(true)
    const series = observabilitySnapshot().http.find(item => item.route === 'GET /students/:studentId')
    expect(series?.count).toBe(1)
    expect(JSON.stringify(observabilitySnapshot())).not.toContain('ROLL-PRIVATE-123')
  })

  it('bounds route series cardinality and exposes latency quantiles only with samples', () => {
    for (let i = 0; i < 150; i++) recordRequest('GET', `/route-${i}`, 200, i)
    const snapshot = observabilitySnapshot()
    expect(snapshot.http.length).toBeLessThanOrEqual(100)
    expect(snapshot.http.some(item => item.route === 'OTHER /__overflow__')).toBe(true)
  })

  it('records realtime, worker, and assistant operational counts without payloads', () => {
    recordRealtimeConnection('connected')
    recordRealtimeConnection('failed')
    for (let i = 0; i < 20; i++) recordRealtimePublish('published', 125)
    recordRealtimePublish('failed')
    recordJob('realtime-outbox', 'attempt')
    recordJob('realtime-outbox', 'success', 20)
    recordJob('realtime-outbox', 'failure')
    recordAssistant('success', 18)
    const snapshot = observabilitySnapshot()
    expect(snapshot.realtime.connected).toBe(1)
    expect(snapshot.realtime.connectionFailures).toBe(1)
    expect(snapshot.realtime.recentOutboxDelay.p95Ms).toBe(125)
    expect(snapshot.jobs[0]).toMatchObject({ name: 'realtime-outbox', attempts: 1, successes: 1, failures: 1 })
    expect(snapshot.assistant).toMatchObject({ requests: 1, successes: 1, failures: 0 })
    expect(JSON.stringify(snapshot)).not.toMatch(/prompt|ROLL|email|studentId/i)
  })

  it('keeps operational metrics unavailable to unauthenticated users and separates liveness from database readiness', async () => {
    const db = { $queryRaw: vi.fn().mockRejectedValue(new Error('offline')) } as never
    const app = createApp(db, config)
    await request(app).get('/api/ops/observability').expect(401)
    await request(app).get('/api/health/live').expect(200, { status: 'ok' })
    await request(app).get('/api/health/ready').expect(503, { status: 'not_ready', database: 'unavailable', worker: 'not_required' })
    expect(db.$queryRaw).toHaveBeenCalledTimes(1)
  })
})
