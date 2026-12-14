import { createServer } from 'node:http'
import { hostname } from 'node:os'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { readWorkerConfig } from './config/env.js'
import { inventoryWrite } from './modules/inventory/core.js'
import { dispatchJobs } from './modules/immersion/service.js'
import { dispatchCommunicationBatch } from './modules/communication/dispatcher.js'
import { configuredCommunicationProviders } from './modules/communication/providers.js'
import { log } from './modules/observability/logger.js'
import { observabilitySnapshot, recordDatabaseError, recordDatabaseQuery, recordJob, startProcessMetrics, stopProcessMetrics } from './modules/observability/metrics.js'

const config = readWorkerConfig()
if (config.BACKGROUND_PROCESSING_MODE !== 'external') {
  throw new Error('The independent worker requires BACKGROUND_PROCESSING_MODE=external on both API and worker processes.')
}
const db = new PrismaClient({ log: [{ emit: 'event', level: 'query' }, { emit: 'event', level: 'error' }] })
const communicationProviders = configuredCommunicationProviders()
process.env.SERVICE_NAME ||= 'campussync-worker'
db.$on('query', event => recordDatabaseQuery(event.duration))
db.$on('error', () => recordDatabaseError())
startProcessMetrics()
const instanceId = `${hostname()}:${process.pid}:${randomUUID()}`
const leaseMs = 45_000
const healthPort = config.WORKER_HEALTH_PORT
let stopped = false
let inCycle = false
let lastSuccessAt: string | null = null
let lastFailureCode: string | null = null
let lastTelemetryCleanupAt = 0
const failureCode = (error: unknown) => {
  const name = error instanceof Error ? error.name : 'UnknownError'
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) ? name : 'UnknownError'
}

await db.$connect()
const claimed = await db.$queryRaw<Array<{ id: string }>>`
  UPDATE "WorkerHeartbeat"
  SET "instanceId" = ${instanceId}, "startedAt" = NOW(), "heartbeatAt" = NOW(),
      "lastJobSuccessAt" = NULL, "lastFailureCode" = NULL, "status" = 'RUNNING',
      "leaseUntil" = NOW() + (${leaseMs} * INTERVAL '1 millisecond')
  WHERE "id" = 'background' AND "leaseUntil" <= NOW()
  RETURNING "id"
`
if (!claimed.length) {
  await db.$disconnect()
  log('error', 'worker.lease.acquisition_failed', { workerInstanceId: instanceId })
  throw new Error('Background worker lease is already held; refusing duplicate scheduler ownership.')
}
log('info', 'worker.started', { workerInstanceId: instanceId, leaseMs })

async function renewLease() {
  if (stopped) return false
  const updated = await db.$queryRaw<Array<{ id: string }>>`
    UPDATE "WorkerHeartbeat"
    SET "heartbeatAt" = NOW(), "leaseUntil" = NOW() + (${leaseMs} * INTERVAL '1 millisecond')
    WHERE "id" = 'background' AND "instanceId" = ${instanceId} AND "leaseUntil" > NOW()
    RETURNING "id"
  `
  if (!updated.length) {
    log('error', 'worker.lease.lost', { workerInstanceId: instanceId })
    process.exitCode = 1
    void shutdown()
    return false
  }
  return true
}

async function runCycle() {
  if (stopped || inCycle || !(await renewLease())) return
  inCycle = true
  const startedAt = Date.now()
  recordJob('background-cycle', 'attempt')
  try {
    const due = await db.scheduledJob.findFirst({ where: { doneAt: null, runAt: { lte: new Date() } }, select: { id: true } })
    if (due) await inventoryWrite(db, tx => dispatchJobs(tx))
    // Provider adapters remain absent until explicitly configured and authorized.
    await dispatchCommunicationBatch(db, communicationProviders)
    if (Date.now() - lastTelemetryCleanupAt >= 24 * 60 * 60_000) {
      const cutoff = new Date(Date.now() - config.PILOT_TELEMETRY_RETENTION_DAYS * 86_400_000)
      await db.pilotTelemetry.deleteMany({ where: { createdAt: { lt: cutoff } } })
      lastTelemetryCleanupAt = Date.now()
    }
    lastSuccessAt = new Date().toISOString()
    lastFailureCode = null
    await db.$executeRaw`
      UPDATE "WorkerHeartbeat" SET "lastJobSuccessAt" = NOW(), "lastFailureCode" = NULL, "status" = 'RUNNING'
      WHERE "id" = 'background' AND "instanceId" = ${instanceId}
    `
    recordJob('background-cycle', 'success', Date.now() - startedAt)
  } catch (error) {
    lastFailureCode = failureCode(error)
    await db.$executeRaw`
      UPDATE "WorkerHeartbeat" SET "lastFailureCode" = ${lastFailureCode}, "status" = 'DEGRADED'
      WHERE "id" = 'background' AND "instanceId" = ${instanceId}
    `.catch(() => undefined)
    recordJob('background-cycle', 'failure')
    log('error', 'worker.cycle.failed', { workerInstanceId: instanceId, errorCategory: lastFailureCode })
  } finally {
    inCycle = false
  }
}

const healthServer = createServer(async (request, response) => {
  if (request.url === '/health/live') {
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end('{"status":"ok"}')
    return
  }
  if (request.url !== '/health/ready') {
    response.writeHead(404).end()
    return
  }
  try {
    const [rows, dueJobs, pendingDeliveries] = await Promise.all([
      db.$queryRaw<Array<{ status: string; instanceId: string; heartbeatAt: Date; leaseUntil: Date }>>`
        SELECT "status", "instanceId", "heartbeatAt", "leaseUntil" FROM "WorkerHeartbeat" WHERE "id" = 'background'
      `,
      db.scheduledJob.count({ where: { doneAt: null, runAt: { lte: new Date() } } }),
      db.notificationDelivery.count({ where: { status: 'PENDING' } }),
    ])
    const row = rows[0]
    const ready = !stopped && !!row && row.instanceId === instanceId && row.status === 'RUNNING'
      && lastSuccessAt !== null && Date.now() - Date.parse(lastSuccessAt) <= leaseMs
      && row.leaseUntil.getTime() > Date.now() && Date.now() - row.heartbeatAt.getTime() <= leaseMs
    response.writeHead(ready ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end(JSON.stringify({ status: ready ? 'ok' : 'not_ready', workerInstanceId: instanceId, leaseMs, lastJobSuccessAt: lastSuccessAt,
      degraded: lastFailureCode !== null, lastFailureCode, backlog: { dueScheduledJobs: dueJobs, pendingDeliveries }, ...observabilitySnapshot() }))
  } catch {
    response.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end('{"status":"not_ready"}')
  }
})
healthServer.listen(healthPort, config.HOST)

const heartbeat = setInterval(() => { void renewLease().catch(() => { process.exitCode = 1; void shutdown() }) }, 10_000)
const scheduler = setInterval(() => { void runCycle() }, 15_000)
void runCycle()

let shuttingDown: Promise<void> | undefined
function shutdown() {
  if (shuttingDown) return shuttingDown
  shuttingDown = (async () => {
    stopped = true
    clearInterval(heartbeat)
    clearInterval(scheduler)
    const timeout = setTimeout(() => { process.exitCode = 1; process.exit() }, 10_000)
    timeout.unref()
    await new Promise<void>(resolve => healthServer.close(() => resolve()))
    await db.$executeRaw`
      UPDATE "WorkerHeartbeat" SET "status" = 'STOPPED', "leaseUntil" = NOW()
      WHERE "id" = 'background' AND "instanceId" = ${instanceId}
    `.catch(() => undefined)
    await db.$disconnect()
    stopProcessMetrics()
    clearTimeout(timeout)
  })()
  return shuttingDown
}

process.once('SIGINT', () => { void shutdown().catch(() => { process.exitCode = 1 }) })
process.once('SIGTERM', () => { void shutdown().catch(() => { process.exitCode = 1 }) })
