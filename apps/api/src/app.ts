import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import type { PrismaClient } from '@prisma/client'
import type { Config } from './config/env.js'
import { ApiError, handleError } from './middleware/errors.js'
import { requestProfiler } from './middleware/request-profiler.js'
import { observabilityMiddleware } from './middleware/observability.js'
import { createAuth } from './modules/auth.js'
import { createWorkspace } from './modules/workspace.js'
import { createInventory } from './modules/inventory/router.js'
import { createImmersions } from './modules/immersion/router.js'
import { createSupport } from './modules/support.js'
import { createAssistant } from './modules/assistant/router.js'
import { observabilitySnapshot } from './modules/observability/metrics.js'
import { createPilot } from './modules/pilot.js'

async function bounded<T>(work: Promise<T>, timeoutMs = 1_500): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([work, new Promise<T>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('DependencyTimeout')), timeoutMs)
      timer.unref()
    })])
  } finally { if (timer) clearTimeout(timer) }
}

export function createApp(db: PrismaClient, config: Config) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cookieParser())
  app.use(observabilityMiddleware)
  app.use(requestProfiler)
  app.get('/api/health/live', (_request, response) => {
    response.json({ status: 'ok' })
  })
  const readiness = async (_request: express.Request, response: express.Response) => {
    let database: 'available' | 'unavailable' = 'unavailable'
    let worker: 'healthy' | 'unhealthy' | 'not_required' | 'unknown' = config.REQUIRE_BACKGROUND_WORKER ? 'unknown' : 'not_required'
    try {
      await bounded(db.$queryRaw`SELECT 1`)
      database = 'available'
      if (config.REQUIRE_BACKGROUND_WORKER) {
        try {
          const workers = await bounded(db.$queryRaw<Array<{ status: string; heartbeatAt: Date; lastJobSuccessAt: Date | null; leaseUntil: Date }>>`
            SELECT "status", "heartbeatAt", "lastJobSuccessAt", "leaseUntil" FROM "WorkerHeartbeat" WHERE "id" = 'background'
          `)
          const heartbeat = workers[0]
          const now = Date.now()
          worker = heartbeat && heartbeat.status === 'RUNNING' && heartbeat.lastJobSuccessAt && now - heartbeat.lastJobSuccessAt.getTime() <= 45_000 && heartbeat.leaseUntil.getTime() > now && now - heartbeat.heartbeatAt.getTime() <= 45_000 ? 'healthy' : 'unhealthy'
        } catch {
          worker = 'unhealthy'
        }
      }
      const ready = database === 'available' && (worker === 'healthy' || worker === 'not_required')
      response.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'not_ready', database, worker })
    } catch {
      response.status(503).json({ status: 'not_ready', database: 'unavailable', worker })
    }
  }
  app.get(['/api/health', '/api/health/ready'], readiness)
  app.get('/api/public/schedule', async (_request, response) => {
    const events = await db.immersionEvent.findMany({
      where: { managed: true, releasedAt: { not: null }, status: { notIn: ['DRAFT', 'ARCHIVED'] }, NOT: { name: { startsWith: 'Synthetic ' } } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 100,
      select: { id: true, name: true, description: true, location: true, status: true, timezone: true, startsAt: true, endsAt: true,
        phases: { where: { status: { notIn: ['DRAFT', 'ARCHIVED'] } }, orderBy: [{ number: 'asc' }, { id: 'asc' }],
          select: { id: true, name: true, number: true, status: true, accommodationStart: true, accommodationEnd: true,
            checkInOpen: true, checkInClose: true, checkoutDeadline: true, turnoverBufferMinutes: true, rules: true } },
      },
    })
    response.json({ items: events.map(event => ({ ...event, phases: event.phases.map(phase => ({ ...phase,
      rules: Array.isArray(phase.rules) ? phase.rules.map((raw: unknown) => {
        if (!raw || typeof raw !== 'object') return null
        const rule = raw as Record<string, unknown>
        return { programmeCode: rule.programmeCode, specializationMode: rule.specializationMode,
          specializationCodes: rule.specializationCodes, semesterOrdinals: rule.semesterOrdinals }
      }).filter(Boolean) : [],
    })) })) })
  })
  const auth = createAuth(db, config)
  const diagnosticsLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false })
  app.get('/api/ops/observability', auth.authenticate, auth.authorize('ADMIN'), diagnosticsLimit, async (_request, response) => {
    try {
      const now = new Date()
      const [connectionRows, databaseRows, workerRows, pendingRealtime, oldestRealtime, realtimeAttempts, pendingJobs, dueJobs, pendingDeliveries, deliveryAttempts, oldestDelivery] = await bounded(Promise.all([
        db.$queryRaw<Array<{ state: string | null; count: number; lockWaits: number }>>`
          SELECT state, count(*)::int AS count,
            count(*) FILTER (WHERE wait_event_type = 'Lock')::int AS "lockWaits"
          FROM pg_stat_activity WHERE datname = current_database() AND usename = current_user GROUP BY state
        `,
        db.$queryRaw<Array<{ deadlocks: bigint }>>`
          SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()
        `,
        db.$queryRaw<Array<{ status: string; instanceId: string; heartbeatAt: Date; lastJobSuccessAt: Date | null; lastFailureCode: string | null; leaseUntil: Date }>>`
          SELECT "status", "instanceId", "heartbeatAt", "lastJobSuccessAt", "lastFailureCode", "leaseUntil"
          FROM "WorkerHeartbeat" WHERE "id" = 'background'
        `,
        db.realtimeOutbox.count({ where: { publishedAt: null } }),
        db.realtimeOutbox.findFirst({ where: { publishedAt: null }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
        db.realtimeOutbox.aggregate({ where: { publishedAt: null }, _sum: { attempts: true } }),
        db.scheduledJob.count({ where: { doneAt: null } }),
        db.scheduledJob.count({ where: { doneAt: null, runAt: { lte: now } } }),
        db.notificationDelivery.count({ where: { status: 'PENDING' } }),
        db.notificationDelivery.aggregate({ where: { status: 'PENDING' }, _sum: { attempts: true } }),
        db.notificationDelivery.findFirst({ where: { status: 'PENDING' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      ]), 2_000)
      const worker = workerRows[0]
      const ageSeconds = (date?: Date | null) => date ? Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000)) : null
      const snapshot = observabilitySnapshot()
      const totalRequests = snapshot.http.reduce((sum, item) => sum + item.count, 0)
      const failedRequests = snapshot.http.reduce((sum, item) => sum + item.serverErrors, 0)
      const oldestRealtimeAge = ageSeconds(oldestRealtime?.createdAt)
      const workerHealthy = !!worker && worker.status === 'RUNNING' && worker.leaseUntil > now
        && now.getTime() - worker.heartbeatAt.getTime() <= 45_000 && !!worker.lastJobSuccessAt
        && now.getTime() - worker.lastJobSuccessAt.getTime() <= 45_000 && !worker.lastFailureCode
      const repeatedJobFailures = snapshot.jobs.some(job => job.failures >= 3)
      const alerts = [
        ...(!workerHealthy ? [{ code: 'WORKER_UNHEALTHY', severity: 'warning' }] : []),
        ...(worker?.lastFailureCode ? [{ code: 'WORKER_LAST_CYCLE_FAILED', severity: 'warning' }] : []),
        ...(oldestRealtimeAge !== null && oldestRealtimeAge > config.OBSERVABILITY_OUTBOX_AGE_WARN_SECONDS ? [{ code: 'REALTIME_OUTBOX_AGE_HIGH', severity: 'warning' }] : []),
        ...(totalRequests >= 20 && failedRequests / totalRequests > config.OBSERVABILITY_API_ERROR_RATIO_WARN ? [{ code: 'API_ERROR_RATIO_HIGH', severity: 'warning' }] : []),
        ...(repeatedJobFailures ? [{ code: 'REPEATED_JOB_FAILURES', severity: 'warning' }] : []),
        ...(config.OBSERVABILITY_API_RSS_WARN_MB > 0 && snapshot.process.rssBytes > config.OBSERVABILITY_API_RSS_WARN_MB * 1024 * 1024 ? [{ code: 'API_RSS_HIGH', severity: 'warning' }] : []),
        ...(config.OBSERVABILITY_EVENT_LOOP_P95_WARN_MS > 0 && (snapshot.process.eventLoopDelayP95Ms ?? 0) > config.OBSERVABILITY_EVENT_LOOP_P95_WARN_MS ? [{ code: 'API_EVENT_LOOP_DELAY_HIGH', severity: 'warning' }] : []),
      ]
      response.set('Cache-Control', 'no-store').json({
        ...snapshot,
        database: {
          ...snapshot.database,
          available: true,
          connections: connectionRows.reduce((result, row) => ({ ...result, [row.state ?? 'unknown']: row.count }), {} as Record<string, number>),
          lockWaits: connectionRows.reduce((sum, row) => sum + row.lockWaits, 0), deadlocks: Number(databaseRows[0]?.deadlocks ?? 0n),
          poolAcquisitionWait: 'not_exposed_by_current_prisma_client',
        },
        worker: worker ? {
          state: workerHealthy ? 'HEALTHY' : 'STALE_OR_DEGRADED',
          instanceId: worker.instanceId, heartbeatAt: worker.heartbeatAt, heartbeatAgeSeconds: ageSeconds(worker.heartbeatAt),
          leaseExpiresAt: worker.leaseUntil, lastSuccessfulJobAt: worker.lastJobSuccessAt,
          lastFailureCode: worker.lastFailureCode ? (/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(worker.lastFailureCode) ? worker.lastFailureCode : 'UnknownError') : null,
        } : { state: 'UNKNOWN', instanceId: null, heartbeatAt: null, heartbeatAgeSeconds: null, leaseExpiresAt: null, lastSuccessfulJobAt: null, lastFailureCode: null },
        backlog: {
          pendingRealtimeOutbox: pendingRealtime, realtimeOutboxAttempts: realtimeAttempts._sum.attempts ?? 0,
          oldestRealtimeOutboxAgeSeconds: oldestRealtimeAge,
          scheduledJobs: pendingJobs, dueScheduledJobs: dueJobs, pendingCommunicationDeliveries: pendingDeliveries,
          pendingCommunicationAttempts: deliveryAttempts._sum.attempts ?? 0,
          oldestPendingCommunicationAgeSeconds: ageSeconds(oldestDelivery?.createdAt),
        },
        alerts,
        alertThresholds: { outboxAgeWarnSeconds: config.OBSERVABILITY_OUTBOX_AGE_WARN_SECONDS,
          api5xxRatioWarn: config.OBSERVABILITY_API_ERROR_RATIO_WARN, minimumApiRequestCount: 20,
          apiRssWarnMb: config.OBSERVABILITY_API_RSS_WARN_MB || null,
          eventLoopP95WarnMs: config.OBSERVABILITY_EVENT_LOOP_P95_WARN_MS || null },
      })
    } catch {
      response.status(503).set('Cache-Control', 'no-store').json({ status: 'unavailable', error: 'OPERATIONAL_DIAGNOSTICS_UNAVAILABLE' })
    }
  })
  app.use('/api/inventory', createInventory(db, auth))
  app.use('/api/immersion', createImmersions(db, auth, config.NODE_ENV === 'test', config.NODE_ENV === 'development'))
  app.use('/api/support', createSupport(db, auth))
  app.use(express.json({ limit: '12kb' }))
  app.use('/api/assistant', createAssistant(db, auth))
  app.use('/api', createPilot(db, auth))
  app.use('/api/auth', auth.router)
  app.use('/api', createWorkspace(db, auth))
  app.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.')))
  app.use(handleError)
  return app
}
