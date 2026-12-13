import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../../apps/api/src/config/qa-safety.ts'

assertQaEnvironment()
if (process.env.QA_ENVIRONMENT !== 'disposable' || process.env.QA_TESTS_ALLOWED !== 'true' || process.env.QA_EXTERNAL_DELIVERY !== 'false') {
  throw new Error('Mixed load requires explicitly authorized disposable QA with external delivery disabled.')
}
const apiOrigin = process.env.QA_API_ORIGIN
const appOrigin = process.env.QA_APP_ORIGIN
const password = process.env.DEMO_PASSWORD
const runId = process.env.QA_TEST_RUN_ID
const artifactDir = process.env.QA_ARTIFACT_DIR
if (!apiOrigin || !appOrigin || !password || !runId || !artifactDir) throw new Error('Run-owned API, fixture, or evidence configuration is missing.')

const eventId = 'demo-dec-2026-immersion'
const phases = [{ id: 'demo-dec-2026-phase-1', number: 1 }, { id: 'demo-dec-2026-phase-2', number: 2 }]
const businessNow = '2026-12-01T12:00:00.000Z'
const baseHeaders = { Origin: appOrigin, 'x-campus-request': '1', 'Content-Type': 'application/json' }
const db = new PrismaClient()
const samples = []
const failures = []
let inFlight = 0
let maxInFlight = 0

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] : null
}
const summarize = values => ({ n: values.length, p50Ms: percentile(values, .5), p95Ms: percentile(values, .95), p99Ms: percentile(values, .99), minMs: Math.min(...values), maxMs: Math.max(...values) })

async function login(email) {
  const response = await fetch(`${apiOrigin}/api/auth/login`, { method: 'POST', headers: baseHeaders, body: JSON.stringify({ email, password }) })
  const body = response.ok ? await response.json() : null
  if (!response.ok || !body?.accessToken) throw new Error(`Synthetic login failed with HTTP ${response.status}; request workload did not start.`)
  return body.accessToken
}

async function request(label, token, method, path, body) {
  const started = performance.now()
  inFlight++
  maxInFlight = Math.max(maxInFlight, inFlight)
  try {
    const response = await fetch(`${apiOrigin}${path}`, { method, headers: { ...baseHeaders, Authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    const bytes = await response.arrayBuffer()
    const result = { status: response.status, durationMs: performance.now() - started, responseBytes: bytes.byteLength,
      body: bytes.byteLength ? JSON.parse(Buffer.from(bytes).toString('utf8')) : null }
    samples.push({ label, method, path, status: result.status, durationMs: result.durationMs, responseBytes: result.responseBytes })
    if (!response.ok) {
      failures.push({ label, method, path, status: response.status })
      throw new Error(`${label} returned HTTP ${response.status}.`)
    }
    return result
  } catch (error) {
    if (!(error instanceof Error && error.message.startsWith(label + ' returned HTTP'))) failures.push({ label, method, path, error: error instanceof Error ? error.name : 'NetworkError' })
    throw error
  } finally { inFlight-- }
}

async function main() {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const [identity] = await db.$queryRaw`SELECT current_database() AS database,current_user AS username,current_setting('server_version') AS postgres_version`
  const adminToken = await login('admin01@campussync.example')
  const staffToken = await login('staff01@campussync.example')
  const clock = await fetch(`${apiOrigin}/api/immersion/admin/demo-clock`, { method: 'PUT', headers: { ...baseHeaders, Authorization: `Bearer ${adminToken}` }, body: JSON.stringify({ now: businessNow }) })
  if (!clock.ok) throw new Error(`Isolated virtual business clock setup returned HTTP ${clock.status}; no measured workflow started.`)

  const registrations = await db.phaseRegistration.findMany({
    where: { phaseId: { in: phases.map(phase => phase.id) }, attendance: 'ATTENDING', accommodation: true,
      student: { verification: 'VERIFIED', academicStatus: 'ACTIVE', user: { isDemo: true } } },
    select: { phaseId: true, studentId: true, student: { select: { registrationNo: true, accommodationCategory: true, user: { select: { email: true } } } } },
    orderBy: [{ student: { registrationNo: 'asc' } }, { phaseId: 'asc' }],
  })
  const eligible = []
  for (const registration of registrations) {
    const eligibility = await db.phaseEligibility.findUnique({ where: { phaseId_studentId: { phaseId: registration.phaseId, studentId: registration.studentId } }, select: { state: true } })
    if (eligibility && ['ELIGIBLE', 'MANUALLY_APPROVED'].includes(eligibility.state) && registration.student.user.email.startsWith('student')) eligible.push(registration)
  }

  const bookers = []
  for (const category of ['MEN', 'WOMEN']) for (const phase of phases) {
    const match = eligible.find(item => item.student.accommodationCategory === category && item.phaseId === phase.id && !bookers.some(booker => booker.studentId === item.studentId))
    if (match) bookers.push({ ...match, phaseNumber: phase.number })
  }
  if (bookers.length !== 4) throw new Error(`Fixture precondition: expected one eligible booker for each category and phase; found ${bookers.length}. No mixed workload started.`)
  const bookedStudentIds = new Set(bookers.map(item => item.studentId))
  const browsers = eligible.filter(item => !bookedStudentIds.has(item.studentId)).slice(0, 1)
  if (browsers.length !== 1) throw new Error(`Fixture precondition: one additional eligible student account required; found ${browsers.length}. No mixed workload started.`)

  for (const booker of bookers) {
    const allocation = await db.phaseBedAllocation.findFirst({
      where: { phaseId: booker.phaseId, category: booker.student.accommodationCategory, pool: 'GENERAL', active: true,
        bed: { status: 'ACTIVE', studentBookings: { none: { status: { in: ['HOLD', 'CONFIRMED'] }, startsAt: { lt: new Date('2026-12-29T04:30:00.000Z') }, endsAt: { gt: new Date('2026-12-10T08:30:00.000Z') } } } } },
      select: { bedId: true }, orderBy: { bedId: 'asc' },
    })
    if (!allocation || bookers.some(other => other.phaseId === booker.phaseId && other.bedId === allocation.bedId)) throw new Error(`Fixture precondition: compatible released inventory unavailable for ${booker.student.accommodationCategory} Phase ${booker.phaseNumber}.`)
    booker.bedId = allocation.bedId
  }

  const studentSessions = await Promise.all([...browsers, ...bookers].map(async participant => ({ ...participant, token: await login(participant.student.user.email) })))
  const staffSessions = await Promise.all([1, 2, 3, 4].map(async n => login(`staff${String(n).padStart(2, '0')}@campussync.example`)))
  const sessions = [
    ...studentSessions.slice(0, 1).map(participant => ({ role: 'student-browse', run: () => studentJourney(participant, false) })),
    ...studentSessions.slice(1).map(participant => ({ role: 'student-book', run: () => studentJourney(participant, true) })),
    { role: 'administrator', run: async () => {
      await request('admin-dashboard', adminToken, 'GET', '/api/admin/dashboard')
      await request('admin-reservations', adminToken, 'GET', `/api/immersion/admin/bookings?eventId=${eventId}&status=CONFIRMED&page=1&limit=25`)
    } },
    ...staffSessions.map((token, index) => ({ role: `staff-${index + 1}`, run: async () => {
      await request('staff-dashboard', token, 'GET', '/api/staff/dashboard')
      await request('staff-counters', token, 'GET', '/api/immersion/staff/check-in/counters')
      await request('staff-arrival-queue', token, 'GET', '/api/immersion/staff/arrival-queue')
    } })),
  ]

  async function studentJourney(participant, makeBooking) {
    const phasePath = `/api/immersion/student/phases/${participant.phaseId}`
    await request('student-profile', participant.token, 'GET', '/api/profile')
    await request('student-dashboard', participant.token, 'GET', '/api/student/dashboard')
    await request('phase-discovery', participant.token, 'GET', '/api/immersion/student/phases')
    await request('bed-availability', participant.token, 'GET', `${phasePath}/availability?page=1&limit=10`)
    if (!makeBooking) return null
    const hold = await request('hold-create', participant.token, 'POST', `${phasePath}/bookings/hold`, { bedId: participant.bedId, idempotencyKey: randomUUID() })
    if (hold.status !== 201 || hold.body?.status !== 'HOLD') throw new Error(`Expected an authoritative active hold; got HTTP ${hold.status}.`)
    const confirmation = await request('booking-confirm', participant.token, 'POST', `${phasePath}/bookings/confirm`, { bookingId: hold.body.bookingId, acknowledged: true })
    if (confirmation.status !== 200 || confirmation.body?.status !== 'CONFIRMED') throw new Error(`Expected authoritative confirmation; got HTTP ${confirmation.status}.`)
    await request('student-bookings', participant.token, 'GET', '/api/immersion/student/bookings')
    const pass = await request('digital-pass', participant.token, 'GET', `/api/immersion/student/bookings/${confirmation.body.bookingId}/pass`)
    if (pass.status !== 200) throw new Error(`Expected issued Digital Pass; got HTTP ${pass.status}.`)
    return confirmation.body.bookingId
  }

  const start = performance.now()
  const results = await Promise.allSettled(sessions.map(async session => ({ role: session.role, bookingId: await session.run() })))
  const durationMs = performance.now() - start
  const journeyErrors = results.filter(result => result.status === 'rejected').map(result => result.reason instanceof Error ? result.reason.message : 'Unknown journey failure')
  if (journeyErrors.length) failures.push(...journeyErrors.map(message => ({ journey: message })))

  const bookings = await db.studentBooking.findMany({ where: { studentId: { in: bookers.map(item => item.studentId) }, eventId, status: 'CONFIRMED', cancelledAt: null }, select: { id: true, studentId: true, bedId: true, phaseId: true } })
  const passes = await db.digitalAllotmentPass.count({ where: { bookingId: { in: bookings.map(item => item.id) }, status: { in: ['ISSUED', 'ACTIVE'] }, revokedAt: null } })
  const outboxWhere = { aggregateId: { in: bookings.map(item => item.id) }, type: 'reservation.confirmed' }
  const outboxDeadline = Date.now() + 15000
  let outbox = []
  do {
    outbox = await db.realtimeOutbox.findMany({ where: outboxWhere, select: { aggregateId: true, publishedAt: true } })
    if (outbox.length === bookings.length && outbox.every(item => item.publishedAt)) break
    await new Promise(resolve => setTimeout(resolve, 250))
  } while (Date.now() < outboxDeadline)
  const overlaps = await db.$queryRaw`SELECT count(*)::int AS count FROM "StudentBooking" a JOIN "StudentBooking" b ON a."bedId"=b."bedId" AND a.id<b.id AND a."startsAt"<b."endsAt" AND a."endsAt">b."startsAt" WHERE a.status='CONFIRMED' AND b.status='CONFIRMED' AND a."cancelledAt" IS NULL AND b."cancelledAt" IS NULL`
  const connections = await db.$queryRaw`SELECT state,count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() GROUP BY state ORDER BY state`
  const labels = Object.groupBy(samples, sample => sample.label)
  const endpointStats = Object.fromEntries(Object.entries(labels).map(([label, rows]) => [label, {
    requests: rows.length, latency: summarize(rows.map(row => row.durationMs)), statuses: Object.fromEntries(Object.entries(Object.groupBy(rows, row => String(row.status))).map(([status, items]) => [status, items.length])),
  }]))
  const report = {
    testRunId: runId, fixtureVersion: process.env.QA_FIXTURE_VERSION, database: identity,
    methodology: { concurrentAuthenticatedJourneys: sessions.length, studentSessions: studentSessions.length, administratorSessions: 1, staffSessions: staffSessions.length, browserContexts: false,
      journeyDistribution: { eligibleStudentBrowse: browsers.length, eligibleStudentBooking: bookers.length, administrator: 1, staffSessions: staffSessions.length },
      authenticationAndFixtureSetupTimed: false, responseBodiesFullyConsumed: true, artificialThinkTimeMs: 0,
      requestLatencyExcludesSessionSetupAndQueueWait: true, durationMs, maximumObservedInFlight: maxInFlight,
      percentileMethod: 'nearest rank: sorted[Math.ceil(p*n)-1]', workloadDescription: 'One-shot 10-journey mixed smoke; not sustained load.' },
    traffic: { requests: samples.length, throughputRequestsPerSecond: samples.length / (durationMs / 1000), endpoints: endpointStats, failures },
    bookings: { attempts: bookers.length, successfulHolds: samples.filter(item => item.label === 'hold-create' && item.status === 201).length,
      successfulConfirmations: bookings.length, issuedCurrentPasses: passes, reservationConfirmedOutboxEvents: outbox.length,
      publishedReservationConfirmedEvents: outbox.filter(item => item.publishedAt).length, overlappingConfirmedBedPairCount: overlaps[0].count },
    databaseConnectionsAtCompletion: connections,
    notes: ['Requests used only run-owned synthetic accounts and canonical booking endpoints; demo business time was changed only in this disposable API process.',
      'No private student identifiers, credentials, pass values, or QR content are persisted to this report.',
      'This API-session smoke does not measure browser rendering, Socket.IO connection scalability, or end-to-end real-time delivery.'],
  }
  await mkdir(artifactDir, { recursive: true })
  await writeFile(resolve(artifactDir, 'mixed-load.json'), JSON.stringify(report, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  console.log(JSON.stringify(report, null, 2))
  if (journeyErrors.length || bookings.length !== bookers.length || passes !== bookers.length || outbox.length !== bookers.length || outbox.some(item => !item.publishedAt) || overlaps[0].count !== 0) process.exitCode = 1
}

try { await main() }
finally { await db.$disconnect() }
