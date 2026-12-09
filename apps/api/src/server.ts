import { createServer } from 'node:http'
import { PrismaClient } from '@prisma/client'
import { createApp } from './app.js'
import { readConfig } from './config/env.js'
import { inventoryWrite } from './modules/inventory/core.js'
import { dispatchJobs } from './modules/immersion/service.js'
import { dispatchCommunicationBatch } from './modules/communication/dispatcher.js'
import { createRealtimeServer } from './modules/realtime/server.js'
import { workerAttempt, workerFailed, workerSucceeded } from './modules/worker-health.js'

const config = readConfig()
const db = new PrismaClient()
await db.$connect()
const server = createServer(createApp(db, config))
const realtime = createRealtimeServer(server, db, config)
await realtime.ready
server.listen(config.PORT, '127.0.0.1', () => {
  console.log('CampusSync API listening on port ' + config.PORT)
})

let polling = false
async function pollImmersions() {
  if (polling) return
  polling = true
  workerAttempt('immersion-scheduler')
  try {
    const due = await db.scheduledJob.findFirst({ where: { doneAt: null, runAt: { lte: new Date() } }, select: { id: true } })
    if (due) await inventoryWrite(db, tx => dispatchJobs(tx))
    workerSucceeded('immersion-scheduler')
  } catch (error) {
    workerFailed('immersion-scheduler', error instanceof Error ? error.name : 'UnknownError')
    console.error('Immersion scheduler retry pending', error instanceof Error ? error.name : 'Unknown error')
  } finally {
    polling = false
  }
}
const scheduler = setInterval(() => void pollImmersions(), 15_000)
void pollImmersions()

let communicationPolling = false
async function pollCommunication() {
  if (communicationPolling) return
  communicationPolling = true
  workerAttempt('communication-dispatcher')
  try {
    // No external adapters are registered until provider credentials, contact verification,
    // recipient consent, and jurisdiction-specific templates have been configured.
    await dispatchCommunicationBatch(db)
    workerSucceeded('communication-dispatcher')
  } catch (error) {
    workerFailed('communication-dispatcher', error instanceof Error ? error.name : 'UnknownError')
    console.error('Communication delivery retry pending', error instanceof Error ? error.name : 'Unknown error')
  } finally {
    communicationPolling = false
  }
}
const communicationScheduler = setInterval(() => void pollCommunication(), 15_000)
void pollCommunication()

let realtimePolling = false
async function pollRealtimeOutbox() {
  if (realtimePolling) return
  realtimePolling = true
  workerAttempt('realtime-outbox')
  try {
    await realtime.dispatchOutbox()
    workerSucceeded('realtime-outbox')
  } catch (error) {
    workerFailed('realtime-outbox', error instanceof Error ? error.name : 'UnknownError')
    console.error('Realtime outbox retry pending', error instanceof Error ? error.name : 'Unknown error')
  } finally { realtimePolling = false }
}
const realtimeScheduler = setInterval(() => void pollRealtimeOutbox(), 350)
void pollRealtimeOutbox()

function shutdown() {
  clearInterval(scheduler)
  clearInterval(communicationScheduler)
  clearInterval(realtimeScheduler)
  void realtime.close()
  server.close(() => {
    void db.$disconnect().catch(() => { process.exitCode = 1 })
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
