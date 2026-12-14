import { createServer } from 'node:http'
import { PrismaClient } from '@prisma/client'
import { createApp } from './app.js'
import { readConfig } from './config/env.js'
import { inventoryWrite } from './modules/inventory/core.js'
import { dispatchJobs } from './modules/immersion/service.js'
import { dispatchCommunicationBatch } from './modules/communication/dispatcher.js'
import { configuredCommunicationProviders } from './modules/communication/providers.js'
import { createRealtimeServer } from './modules/realtime/server.js'
import { workerAttempt, workerFailed, workerSucceeded } from './modules/worker-health.js'
import { profilingEnabled } from './middleware/request-profiler.js'
import { log } from './modules/observability/logger.js'
import { observabilitySnapshot, recordDatabaseError, recordDatabaseQuery, recordJob, startProcessMetrics, stopProcessMetrics } from './modules/observability/metrics.js'

const failureCode = (error: unknown) => {
  const name = error instanceof Error ? error.name : 'UnknownError'
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) ? name : 'UnknownError'
}

const config = readConfig()
process.env.SERVICE_NAME ||= 'campussync-api'
const db = new PrismaClient({ log: [{ emit: 'event', level: 'query' }, { emit: 'event', level: 'error' }] })
db.$on('query', event => recordDatabaseQuery(event.duration))
db.$on('error', () => recordDatabaseError())
let performanceInterval: NodeJS.Timeout | undefined
startProcessMetrics()
if (profilingEnabled()) {
  performanceInterval = setInterval(() => log('info', 'qa.process.sample', observabilitySnapshot().process), 60_000)
}
const communicationProviders = configuredCommunicationProviders()
await db.$connect()
const server = createServer(createApp(db, config))
const realtime = createRealtimeServer(server, db, config)
await realtime.ready
server.listen(config.PORT, config.HOST, () => log('info', 'api.started', { host: config.HOST, port: config.PORT }))

let realtimePolling = false
async function pollRealtimeOutbox() {
  if (realtimePolling) return
  realtimePolling = true
  workerAttempt('realtime-outbox')
  recordJob('realtime-outbox', 'attempt')
  const startedAt = Date.now()
  try {
    await realtime.dispatchOutbox()
    workerSucceeded('realtime-outbox')
    recordJob('realtime-outbox', 'success', Date.now() - startedAt)
  } catch (error) {
    workerFailed('realtime-outbox', failureCode(error))
    recordJob('realtime-outbox', 'failure')
    log('error', 'worker.cycle.failed', { worker: 'realtime-outbox', workerInstanceId: `api:${process.pid}`, errorCategory: error instanceof Error ? error.name : 'UnknownError' })
  } finally { realtimePolling = false }
}
const realtimeScheduler = setInterval(() => void pollRealtimeOutbox(), 350)
void pollRealtimeOutbox()

// Keep the one-command local workflow. Production config requires an external worker.
let scheduler: NodeJS.Timeout | undefined
let communicationScheduler: NodeJS.Timeout | undefined
if (config.BACKGROUND_PROCESSING_MODE === 'embedded') {
  let polling = false
  const pollImmersions = async () => {
    if (polling) return
    polling = true
    workerAttempt('immersion-scheduler')
    recordJob('immersion-scheduler', 'attempt')
    const startedAt = Date.now()
    try {
      const due = await db.scheduledJob.findFirst({ where: { doneAt: null, runAt: { lte: new Date() } }, select: { id: true } })
      if (due) await inventoryWrite(db, tx => dispatchJobs(tx))
      workerSucceeded('immersion-scheduler')
      recordJob('immersion-scheduler', 'success', Date.now() - startedAt)
    } catch (error) {
      workerFailed('immersion-scheduler', failureCode(error))
      recordJob('immersion-scheduler', 'failure')
      log('error', 'worker.cycle.failed', { worker: 'immersion-scheduler', workerInstanceId: `api:${process.pid}`, errorCategory: error instanceof Error ? error.name : 'UnknownError' })
    } finally { polling = false }
  }
  let communicationPolling = false
  const pollCommunication = async () => {
    if (communicationPolling) return
    communicationPolling = true
    workerAttempt('communication-dispatcher')
    recordJob('communication-dispatcher', 'attempt')
    const startedAt = Date.now()
    try {
      await dispatchCommunicationBatch(db, communicationProviders)
      workerSucceeded('communication-dispatcher')
      recordJob('communication-dispatcher', 'success', Date.now() - startedAt)
    } catch (error) {
      workerFailed('communication-dispatcher', failureCode(error))
      recordJob('communication-dispatcher', 'failure')
      log('error', 'worker.cycle.failed', { worker: 'communication-dispatcher', workerInstanceId: `api:${process.pid}`, errorCategory: error instanceof Error ? error.name : 'UnknownError' })
    } finally { communicationPolling = false }
  }
  scheduler = setInterval(() => void pollImmersions(), 15_000)
  communicationScheduler = setInterval(() => void pollCommunication(), 15_000)
  void pollImmersions()
  void pollCommunication()
}

let shuttingDown = false
async function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  clearInterval(realtimeScheduler)
  if (scheduler) clearInterval(scheduler)
  if (communicationScheduler) clearInterval(communicationScheduler)
  if (performanceInterval) clearInterval(performanceInterval)
  stopProcessMetrics()
  const timeout = setTimeout(() => { process.exitCode = 1; process.exit() }, 10_000)
  timeout.unref()
  await realtime.close()
  await new Promise<void>(resolve => server.close(() => resolve()))
  await db.$disconnect()
  clearTimeout(timeout)
}

process.once('SIGINT', () => { void shutdown().catch(() => { process.exitCode = 1 }) })
process.once('SIGTERM', () => { void shutdown().catch(() => { process.exitCode = 1 }) })
