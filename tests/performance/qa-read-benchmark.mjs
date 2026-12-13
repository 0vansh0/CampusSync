import { performance } from 'node:perf_hooks'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../../apps/api/src/config/qa-safety.ts'

assertQaEnvironment()
if (process.env.QA_ENVIRONMENT !== 'disposable' || process.env.QA_TESTS_ALLOWED !== 'true') throw new Error('Performance benchmark requires explicit disposable QA authorization.')
const apiOrigin = process.env.QA_API_ORIGIN
const appOrigin = process.env.QA_APP_ORIGIN
const password = process.env.DEMO_PASSWORD
if (!apiOrigin || !appOrigin || !password) throw new Error('Disposable QA API origin, app origin or synthetic password is missing.')

const db = new PrismaClient()
const failures = []
let active = 0
let maximumInFlight = 0
const delay = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms))
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] : null
}
function summarize(values) {
  return { n: values.length, p50Ms: percentile(values, .5), p95Ms: percentile(values, .95), p99Ms: percentile(values, .99), minMs: Math.min(...values), maxMs: Math.max(...values) }
}
const headers = { Origin: appOrigin, 'x-campus-request': '1', 'Content-Type': 'application/json' }

async function loginSessions() {
  const sessions = []
  for (let n = 1; n <= 10; n++) {
    const email = `student${String(n).padStart(4, '0')}@campussync.example`
    const response = await fetch(`${apiOrigin}/api/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email, password }) })
    const body = response.ok ? await response.json() : null
    if (!response.ok || !body?.accessToken) throw new Error(`Synthetic session setup failed with HTTP ${response.status}; request measurements were not started.`)
    sessions.push({ token: body.accessToken })
  }
  return sessions
}

async function measure(path, token) {
  const start = performance.now()
  active++
  maximumInFlight = Math.max(maximumInFlight, active)
  try {
    const response = await fetch(`${apiOrigin}${path}`, { headers: { ...headers, Authorization: `Bearer ${token}` } })
    const bytes = await response.arrayBuffer()
    const durationMs = performance.now() - start
    if (!response.ok) { failures.push({ path, status: response.status }); return null }
    return { durationMs, responseBytes: bytes.byteLength }
  } catch (error) {
    failures.push({ path, error: error instanceof Error ? error.name : 'NetworkError' })
    return null
  } finally { active-- }
}

async function runStage(name, concurrency, sessions, requestsPerEndpoint = 100) {
  const paths = ['/api/profile', '/api/student/dashboard']
  const tasks = Array.from({ length: requestsPerEndpoint * paths.length }, (_, index) => paths[index % paths.length])
  const latency = new Map(paths.map(path => [path, []]))
  const sizes = new Map(paths.map(path => [path, []]))
  let cursor = 0
  maximumInFlight = 0
  const started = performance.now()
  await Promise.all(Array.from({ length: concurrency }, async (_, worker) => {
    while (true) {
      const index = cursor++
      if (index >= tasks.length) return
      const path = tasks[index]
      const sample = await measure(path, sessions[worker % sessions.length].token)
      if (sample) {
        latency.get(path).push(sample.durationMs)
        sizes.get(path).push(sample.responseBytes)
      }
      await delay(25) // deterministic user think time between completed reads
    }
  }))
  const elapsedMs = performance.now() - started
  return {
    name, requestedConcurrency: concurrency, achievedMaximumInFlight: maximumInFlight,
    requestsPerEndpoint, totalRequests: paths.reduce((sum, path) => sum + latency.get(path).length, 0),
    elapsedMs, throughputRps: paths.reduce((sum, path) => sum + latency.get(path).length, 0) / (elapsedMs / 1000),
    endpoints: Object.fromEntries(paths.map(path => [path, { latency: summarize(latency.get(path)), meanResponseBytes: sizes.get(path).length ? sizes.get(path).reduce((a, b) => a + b, 0) / sizes.get(path).length : null }])),
  }
}

async function databaseStats() {
  const [stats] = await db.$queryRaw`SELECT xact_commit, xact_rollback, blks_hit, blks_read, tup_returned, tup_fetched FROM pg_stat_database WHERE datname = current_database()`
  return stats
}

async function explainQuery(label, query) {
  const rows = await query
  return { label, plan: rows[0]?.['QUERY PLAN'] ?? rows[0] }
}

let report
try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const identity = await db.$queryRaw`SELECT current_database() AS database, current_user AS username, inet_server_addr()::text AS address, inet_server_port() AS port, current_setting('server_version') AS postgres_version`
  const sessions = await loginSessions() // setup is intentionally excluded from endpoint timing
  const stages = []
  const firstReadMs = {}
  for (const path of ['/api/profile', '/api/student/dashboard']) {
    const first = await measure(path, sessions[0].token)
    firstReadMs[path] = first?.durationMs ?? null
  }
  // Warm-up requests are separate from measured samples.
  for (let i = 0; i < 10; i++) {
    await measure('/api/profile', sessions[0].token)
    await measure('/api/student/dashboard', sessions[0].token)
  }
  const postgresBefore = await databaseStats()
  stages.push(await runStage('warm-sequential', 1, sessions))
  for (const concurrency of [10, 25, 50]) stages.push(await runStage(`bounded-${concurrency}`, concurrency, sessions))
  const pg = await db.$queryRaw`SELECT state, count(*)::int AS connections FROM pg_stat_activity WHERE datname = current_database() GROUP BY state ORDER BY state`
  const postgresAfter = await databaseStats()
  const postgresMeasuredDeltas = Object.fromEntries(Object.keys(postgresBefore).map(key => [key, (postgresAfter[key] - postgresBefore[key]).toString()]))
  const profileUser = await db.user.findUniqueOrThrow({ where: { email: 'student0001@campussync.example' }, select: { id: true } })
  const studentProfile = await db.studentProfile.findUniqueOrThrow({ where: { userId: profileUser.id }, select: { id: true } })
  const eligibility = await db.phaseEligibility.findFirst({ where: { studentId: studentProfile.id }, select: { phaseId: true } })
  const plans = [
    await explainQuery('profile.userById', db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id FROM "User" WHERE id=${profileUser.id}`),
    await explainQuery('profile.studentByUserId', db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id, "batchId", "semesterId", verification, "academicStatus", "specializationCode", "accommodationCategory" FROM "StudentProfile" WHERE "userId"=${profileUser.id}`),
    ...(eligibility ? [await explainQuery('dashboard.phaseEligibilityByStudentAndPhase', db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT state, manual, snapshot FROM "PhaseEligibility" WHERE "studentId"=${studentProfile.id} AND "phaseId"=${eligibility.phaseId}`)] : []),
    ...(eligibility ? [await explainQuery('dashboard.confirmedBookingsByStudentAndPhase', db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id FROM "StudentBooking" WHERE "studentId"=${studentProfile.id} AND "phaseId"=${eligibility.phaseId} AND status='CONFIRMED' AND "cancelledAt" IS NULL`)] : []),
  ]
  report = {
    testRunId: process.env.QA_TEST_RUN_ID,
    sourceRevision: process.env.QA_SOURCE_REVISION ?? 'recorded by disposable runner manifest',
    fixtureVersion: process.env.QA_FIXTURE_VERSION,
    database: identity[0],
    methodology: {
      authenticatedSessions: sessions.length,
      authSetupIncludedInEndpointLatency: false,
      firstEndpointReadAfterAuthenticationMs: firstReadMs,
      coldStartCaveat: 'The first endpoint reads follow API health and login requests; they are first route reads, not a cold process or cold database measurement.',
      warmupRequestsPerEndpoint: 10,
      measuredRequestsPerEndpointPerStage: 100,
      stages: ['one worker, sequential', '10, 25 and 50 exact async workers'],
      thinkTimeMsAfterEachRequest: 25,
      bodyFullyConsumedBeforeLatencyStops: true,
      fetchKeepAlive: 'Node global fetch/Undici defaults; connection reuse after session setup',
      percentileMethod: 'nearest rank: sorted[Math.ceil(p*n)-1]',
      clientQueueWaitIncluded: false,
      requestDistribution: 'equal profile/dashboard requests, one request at a time per worker',
    },
    stages, failures,
    postgres: { connectionsByStateAtEnd: pg, measuredStageDatabaseCounterDeltas: postgresMeasuredDeltas },
    queryPlans: plans,
    notes: ['PostgreSQL counters bracket only the measured stages; benchmark-control queries contribute a small amount of overhead.', 'Connection counts are an end-of-run snapshot, not a sampled peak. Prisma operation/SQL query counts are not correlated per request.', 'EXPLAIN ANALYZE plans are safe QA SELECT probes representative of profile and dashboard lookup predicates; they are not a capture of every generated Prisma statement.', 'No transaction, mutation or fixture cleanup was performed by the measured endpoint workload.'],
  }
  const artifactDir = process.env.QA_ARTIFACT_DIR
  if (artifactDir) {
    await mkdir(artifactDir, { recursive: true })
    const json = JSON.stringify(report, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2)
    await writeFile(resolve(artifactDir, 'read-benchmark.json'), json + '\n', { encoding: 'utf8', mode: 0o600 })
  }
  console.log(JSON.stringify(report, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2))
  if (failures.length) process.exitCode = 1
} finally { await db.$disconnect() }
