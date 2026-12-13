import { monitorEventLoopDelay } from 'node:perf_hooks'

type RequestSample = { durationMs: number; status: number }
type RequestSeries = { count: number; errors: number; statuses: Record<string, number>; samples: RequestSample[] }
const requestSeries = new Map<string, RequestSeries>()
const requestLimit = 100
const sampleLimit = 256
const querySamples: number[] = []
let databaseErrors = 0
const buckets = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]
const realtime = { connected: 0, connections: 0, disconnections: 0, connectionFailures: 0, published: 0, publishFailures: 0, outboxDelayTotalMs: 0, outboxDelaySamples: 0 }
const realtimeDelaySamples: number[] = []
const assistant = { requests: 0, successes: 0, failures: 0, rateLimited: 0, durationTotalMs: 0, durationSamples: 0 }
const jobSeries = new Map<string, { attempts: number; successes: number; failures: number; durationTotalMs: number; durationSamples: number }>()
let eventLoop: ReturnType<typeof monitorEventLoopDelay> | undefined
let apiStartedAt: string | null = null
let apiCpuBaseline = process.cpuUsage()

function percentile(samples: number[], pct: number) {
  if (!samples.length) return null
  const sorted = [...samples].sort((a, b) => a - b)
  return Number(sorted[Math.ceil(pct * sorted.length) - 1].toFixed(2))
}

function boundedRoute(method: string, route: string) {
  const safeMethod = /^[A-Z]{1,10}$/.test(method) ? method : 'OTHER'
  const safeRoute = route.replace(/[^a-zA-Z0-9_/:.*-]/g, '').slice(0, 160) || 'unmatched'
  const key = `${safeMethod} ${safeRoute}`
  if (requestSeries.has(key) || requestSeries.size < requestLimit - 1) return key
  return 'OTHER /__overflow__'
}

export function recordRequest(method: string, route: string, status: number, durationMs: number) {
  const key = boundedRoute(method, route)
  let series = requestSeries.get(key)
  if (!series) { series = { count: 0, errors: 0, statuses: {}, samples: [] }; requestSeries.set(key, series) }
  series.count++
  series.statuses[String(status)] = (series.statuses[String(status)] ?? 0) + 1
  if (status >= 500) series.errors++
  series.samples.push({ durationMs: Math.max(0, durationMs), status })
  if (series.samples.length > sampleLimit) series.samples.shift()
}

export function recordDatabaseQuery(durationMs: number) {
  querySamples.push(Math.max(0, durationMs))
  if (querySamples.length > 2048) querySamples.shift()
}

export function recordDatabaseError() { databaseErrors++ }

export function recordAssistant(outcome: 'success' | 'failure' | 'rate_limited', durationMs: number) {
  assistant.requests++
  if (outcome === 'success') assistant.successes++
  if (outcome === 'failure') assistant.failures++
  if (outcome === 'rate_limited') assistant.rateLimited++
  assistant.durationTotalMs += Math.max(0, durationMs)
  assistant.durationSamples++
}

export function recordRealtimeConnection(outcome: 'connected' | 'disconnected' | 'failed') {
  if (outcome === 'connected') { realtime.connected++; realtime.connections++ }
  else if (outcome === 'disconnected') { realtime.connected = Math.max(0, realtime.connected - 1); realtime.disconnections++ }
  else realtime.connectionFailures++
}

export function recordRealtimePublish(outcome: 'published' | 'failed', delayMs = 0) {
  if (outcome === 'published') {
    realtime.published++
    realtime.outboxDelayTotalMs += Math.max(0, delayMs)
    realtime.outboxDelaySamples++
    realtimeDelaySamples.push(Math.max(0, delayMs))
    if (realtimeDelaySamples.length > sampleLimit) realtimeDelaySamples.shift()
  } else realtime.publishFailures++
}

export function recordJob(name: string, outcome: 'attempt' | 'success' | 'failure', durationMs = 0) {
  const key = /^[a-z-]{1,48}$/.test(name) ? name : 'other'
  const stats = jobSeries.get(key) ?? { attempts: 0, successes: 0, failures: 0, durationTotalMs: 0, durationSamples: 0 }
  if (outcome === 'attempt') stats.attempts++
  if (outcome === 'success') { stats.successes++; stats.durationTotalMs += Math.max(0, durationMs); stats.durationSamples++ }
  if (outcome === 'failure') stats.failures++
  jobSeries.set(key, stats)
}

export function startProcessMetrics() {
  if (eventLoop) return
  apiStartedAt = new Date().toISOString()
  eventLoop = monitorEventLoopDelay({ resolution: 20 })
  eventLoop.enable()
}

export function stopProcessMetrics() { eventLoop?.disable(); eventLoop = undefined }

function histogram(samples: number[]) {
  const enough = samples.length >= 20
  return { count: samples.length, percentileMinimumSamples: 20,
    p50Ms: enough ? percentile(samples, 0.5) : null, p95Ms: enough ? percentile(samples, 0.95) : null, p99Ms: enough ? percentile(samples, 0.99) : null,
    buckets: Object.fromEntries([...buckets.map(bound => [`le_${bound}ms`, samples.filter(sample => sample <= bound).length]), ['le_inf', samples.length]]) }
}

export function observabilitySnapshot() {
  const memory = process.memoryUsage()
  const cpu = process.cpuUsage(apiCpuBaseline)
  apiCpuBaseline = process.cpuUsage()
  const requests = [...requestSeries.entries()].map(([route, series]) => ({ route, count: series.count, statuses: { ...series.statuses }, serverErrors: series.errors,
    latency: { count: series.samples.length, percentileMinimumSamples: 20,
      p50Ms: series.samples.length >= 20 ? percentile(series.samples.map(sample => sample.durationMs), 0.5) : null,
      p95Ms: series.samples.length >= 20 ? percentile(series.samples.map(sample => sample.durationMs), 0.95) : null,
      p99Ms: series.samples.length >= 20 ? percentile(series.samples.map(sample => sample.durationMs), 0.99) : null,
      buckets: Object.fromEntries([...buckets.map(bound => [`le_${bound}ms`, series.samples.filter(sample => sample.durationMs <= bound).length]), ['le_inf', series.samples.length]]) } }))
  return {
    generatedAt: new Date().toISOString(), process: { startedAt: apiStartedAt, pid: process.pid, cpuUserMsSincePreviousRead: cpu.user / 1000,
      cpuSystemMsSincePreviousRead: cpu.system / 1000, rssBytes: memory.rss, heapUsedBytes: memory.heapUsed, heapTotalBytes: memory.heapTotal,
      eventLoopDelayP95Ms: eventLoop ? Number((eventLoop.percentile(95) / 1e6).toFixed(2)) : null },
    http: requests, database: { observedQueryCount: querySamples.length, errorCount: databaseErrors, queryDuration: histogram(querySamples) },
    realtime: { ...realtime, averageOutboxDelayMs: realtime.outboxDelaySamples ? Number((realtime.outboxDelayTotalMs / realtime.outboxDelaySamples).toFixed(2)) : null,
      recentOutboxDelay: { count: realtimeDelaySamples.length, percentileMinimumSamples: 20,
        p50Ms: realtimeDelaySamples.length >= 20 ? percentile(realtimeDelaySamples, 0.5) : null,
        p95Ms: realtimeDelaySamples.length >= 20 ? percentile(realtimeDelaySamples, 0.95) : null,
        p99Ms: realtimeDelaySamples.length >= 20 ? percentile(realtimeDelaySamples, 0.99) : null } },
    assistant: { ...assistant, averageDurationMs: assistant.durationSamples ? Number((assistant.durationTotalMs / assistant.durationSamples).toFixed(2)) : null },
    jobs: [...jobSeries.entries()].map(([name, stats]) => ({ name, ...stats, averageDurationMs: stats.durationSamples ? Number((stats.durationTotalMs / stats.durationSamples).toFixed(2)) : null })),
  }
}

export function resetObservabilityForTests() {
  requestSeries.clear(); querySamples.length = 0; jobSeries.clear(); databaseErrors = 0
  Object.assign(realtime, { connected: 0, connections: 0, disconnections: 0, connectionFailures: 0, published: 0, publishFailures: 0, outboxDelayTotalMs: 0, outboxDelaySamples: 0 })
  realtimeDelaySamples.length = 0
  Object.assign(assistant, { requests: 0, successes: 0, failures: 0, rateLimited: 0, durationTotalMs: 0, durationSamples: 0 })
}

