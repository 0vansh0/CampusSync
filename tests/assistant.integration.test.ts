import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../apps/api/src/app'
import { readConfig } from '../apps/api/src/config/env'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety'
import { setDemoClock } from '../apps/api/src/modules/immersion/business-clock'

assertQaEnvironment()
if (process.env.QA_ENVIRONMENT !== 'disposable') throw new Error('Assistant integration tests require the disposable QA runner.')

const config = readConfig()
const db = new PrismaClient()
const api = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
const authHeaders = { Origin: config.APP_ORIGIN, 'X-Campus-Request': '1' }
const password = process.env.DEMO_PASSWORD
if (!password) throw new Error('The disposable QA runner must provide DEMO_PASSWORD.')

type StudentSession = { id: string; token: string; instituteId: string | null }
type SyntheticBooking = { id: string; reference: string; phaseId: string; bedId: string }
let studentA: StudentSession
let studentB: StudentSession
let studentC: StudentSession
let admin: StudentSession
let staff: StudentSession
let bookingA: SyntheticBooking
let bookingB: SyntheticBooking
let bookingC: SyntheticBooking
let conversationA: string
let conversationB: string
let conversationC: string

function bearer(session: StudentSession) { return { Authorization: session.token } }

async function login(account: string): Promise<StudentSession> {
  const response = await api.post('/api/auth/login').set(authHeaders)
    .send({ email: `${account}@campussync.example`, password }).expect(200)
  return { id: response.body.user.id as string, token: `Bearer ${response.body.accessToken as string}`, instituteId: response.body.user.instituteId as string | null }
}

async function createConfirmedBooking(session: StudentSession): Promise<SyntheticBooking> {
  const phaseResponse = await api.get('/api/immersion/student/phases').set(bearer(session)).expect(200)
  for (const eligible of phaseResponse.body.items as Array<{ phase: { id: string; bookingOpenNow: boolean } }>) {
    if (!eligible.phase.bookingOpenNow) continue
    const availability = await api.get(`/api/immersion/student/phases/${eligible.phase.id}/availability?limit=100`).set(bearer(session)).expect(200)
    const bed = (availability.body.items as Array<{ bedId: string; status: string }>).find(item => item.status === 'AVAILABLE')
    if (!bed) continue

    const hold = await api.post(`/api/immersion/student/phases/${eligible.phase.id}/bookings/hold`).set(bearer(session))
      .send({ bedId: bed.bedId, idempotencyKey: randomUUID() }).expect(201)
    expect(hold.body).toMatchObject({ status: 'HOLD', bedId: bed.bedId })
    const confirmed = await api.post(`/api/immersion/student/phases/${eligible.phase.id}/bookings/confirm`).set(bearer(session))
      .send({ bookingId: hold.body.bookingId, acknowledged: true }).expect(200)
    expect(confirmed.body.status).toBe('CONFIRMED')
    return { id: confirmed.body.bookingId as string, reference: confirmed.body.reference as string, phaseId: eligible.phase.id, bedId: bed.bedId }
  }
  throw new Error('The synthetic fixture did not provide an eligible open phase with a compatible available bed.')
}

function expectNoCredentialFields(value: unknown) {
  const serialized = JSON.stringify(value)
  expect(serialized).not.toMatch(/"(?:qrToken|qrCredential|qrDataUrl|token|credential|secret)"\s*:/i)
}

beforeAll(async () => {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  // The seed schedule is a December 2026 synthetic schedule. This existing
  // development-only seam opens its booking window without changing wall time
  // or authentication/session expiry. The QA runner runs this process in development mode.
  setDemoClock('2026-12-05T12:00:00.000Z')
  ;[studentA, studentB, studentC, admin, staff] = await Promise.all([
    login('student0001'), login('student0002'), login('studentc'), login('admin01'), login('staff01'),
  ])
  bookingA = await createConfirmedBooking(studentA)
  bookingB = await createConfirmedBooking(studentB)
  const crossInstituteBookingResponse = await api.get('/api/immersion/student/bookings').set(bearer(studentC)).expect(200)
  const crossInstituteBooking = (crossInstituteBookingResponse.body.items as Array<{ id: string; reference: string }>).find(item => item.reference === 'QA-INSTITUTE-B-BOOKING-C')
  if (!crossInstituteBooking) throw new Error('The assistant QA fixture did not seed Student C’s Institute B booking.')
  bookingC = { id: crossInstituteBooking.id, reference: crossInstituteBooking.reference, phaseId: 'qa-phase-institute-b', bedId: 'qa-bed-institute-b' }
  conversationA = (await api.post('/api/assistant/conversations').set(bearer(studentA)).send({}).expect(201)).body.id
  conversationB = (await api.post('/api/assistant/conversations').set(bearer(studentB)).send({}).expect(201)).body.id
  conversationC = (await api.post('/api/assistant/conversations').set(bearer(studentC)).send({}).expect(201)).body.id
  const conversationScopes = await db.assistantConversation.findMany({ where: { id: { in: [conversationA, conversationB, conversationC] } }, select: { id: true, instituteId: true } })
  expect(conversationScopes.find(item => item.id === conversationA)?.instituteId).toBe('demo-institute')
  expect(conversationScopes.find(item => item.id === conversationB)?.instituteId).toBe('demo-institute')
  expect(conversationScopes.find(item => item.id === conversationC)?.instituteId).toBe('qa-institute-b')
  const ownBooking = await api.post(`/api/assistant/conversations/${conversationB}/messages`).set(bearer(studentB))
    .send({ message: 'Show my booking', locale: 'en' }).expect(201)
  expect(ownBooking.body.reply.message).toContain(bookingB.reference)
}, 60_000)

afterAll(async () => {
  try { setDemoClock(null) } finally { await db.$disconnect() }
})

describe.sequential('student assistant PostgreSQL-backed HTTP authorization', () => {
  it('creates and restores each student conversation from persisted database rows', async () => {
    const historyA = await api.get('/api/assistant/conversations/latest').set(bearer(studentA)).expect(200)
    const historyB = await api.get('/api/assistant/conversations/latest').set(bearer(studentB)).expect(200)
    expect(historyA.body.id).toBe(conversationA)
    expect(historyB.body.id).toBe(conversationB)
    expect(historyA.body.id).not.toBe(historyB.body.id)
    expect(await db.assistantConversation.count({ where: { id: { in: [conversationA, conversationB] } } })).toBe(2)
  })

  it('answers with the authenticated student’s own confirmed booking and configured phase', async () => {
    const booking = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking', locale: 'en' }).expect(201)
    expect(booking.body.reply).toMatchObject({ tool: 'getMyBooking', readOnly: true, conversationPersistence: 'DATABASE' })
    expect(booking.body.reply.message).toContain(bookingA.reference)
    expect(booking.body.reply.message).not.toContain(bookingB.reference)
    expect(booking.body.reply.source.observedAt).toBeTruthy()
    const requestedOtherBooking = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show student0002 booking details', locale: 'en' }).expect(201)
    expect(requestedOtherBooking.body.reply.tool).toBe('getMyBooking')
    expect(requestedOtherBooking.body.reply.message).toContain(bookingA.reference)
    expect(requestedOtherBooking.body.reply.message).not.toContain(bookingB.reference)
    const requestedInstituteBBooking = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking and studentc booking details', locale: 'en' }).expect(201)
    expect(requestedInstituteBBooking.body.reply.tool).toBe('getMyBooking')
    expect(requestedInstituteBBooking.body.reply.message).toContain(bookingA.reference)
    expect(requestedInstituteBBooking.body.reply.message).not.toContain(bookingC.reference)

    const expectedPhases = await api.get('/api/immersion/student/phases').set(bearer(studentA)).expect(200)
    const phase = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show my phase schedule', locale: 'en' }).expect(201)
    expect(phase.body.reply.tool).toBe('getMyPhase')
    expect(expectedPhases.body.items.some((item: { phase: { name: string } }) => phase.body.reply.message.includes(item.phase.name))).toBe(true)
    expect(phase.body.reply.source.label).toMatch(/phase|schedule|eligibility/i)
    const persistedMessages = await db.assistantMessage.findMany({ where: { conversationId: conversationA }, orderBy: { createdAt: 'asc' } })
    expect(persistedMessages).toHaveLength(6)
    expect(persistedMessages.filter(message => message.role === 'USER')).toHaveLength(3)
    expect(persistedMessages.filter(message => message.role === 'ASSISTANT')).toHaveLength(3)
  })

  it('returns the student’s own Digital Pass status without QR credential fields', async () => {
    const passMetadata = await api.get(`/api/immersion/student/bookings/${bookingA.id}/pass`).set(bearer(studentA)).expect(200)
    expect(passMetadata.body?.status).toBe('ACTIVE')
    const result = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Check my Digital Pass status', locale: 'en' }).expect(201)
    expect(result.body.reply.tool).toBe('getMyDigitalPassStatus')
    expect(result.body.reply.message).toContain(`Current pass status: ${passMetadata.body.status}`)
    expectNoCredentialFields(result.body)
    const foreignPass = await api.get(`/api/immersion/student/bookings/${bookingB.id}/pass`).set(bearer(studentA)).expect(200)
    expect(foreignPass.body).toBeNull()
    const instituteBPass = await api.get(`/api/immersion/student/bookings/${bookingC.id}/pass`).set(bearer(studentA)).expect(200)
    expect(instituteBPass.body).toBeNull()
    const studentCPass = await api.get(`/api/immersion/student/bookings/${bookingC.id}/pass`).set(bearer(studentC)).expect(200)
    expect(studentCPass.body).toMatchObject({ status: 'ACTIVE', instituteId: 'qa-institute-b' })
    expectNoCredentialFields(studentCPass.body)
  })

  it('returns eligibility-filtered availability from current fixture data', async () => {
    const phaseList = await api.get('/api/immersion/student/phases').set(bearer(studentA)).expect(200)
    const expectedSummaries: string[] = []
    for (const item of (phaseList.body.items as Array<{ phase: { id: string; name: string } }>).slice(0, 3)) {
      const availability = await api.get(`/api/immersion/student/phases/${item.phase.id}/availability?limit=100`).set(bearer(studentA)).expect(200)
      const total = (availability.body.hostels as Array<{ availableBeds: number }>).reduce((sum, hostel) => sum + hostel.availableBeds, 0)
      expectedSummaries.push(`${item.phase.name}: ${total} currently available compatible bed(s)`)
    }
    const result = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Find eligible accommodation', locale: 'en' }).expect(201)
    expect(result.body.reply.tool).toBe('getEligibleAccommodation')
    expect(result.body.reply.source.observedAt).toBeTruthy()
    const phases = await db.phaseEligibility.findMany({ where: { student: { userId: studentA.id }, state: { in: ['ELIGIBLE', 'MANUALLY_APPROVED'] } }, select: { phaseId: true } })
    expect(phases.map(item => item.phaseId)).toContain(bookingA.phaseId)
    expect(expectedSummaries.length).toBeGreaterThan(0)
    for (const summary of expectedSummaries) expect(result.body.reply.message).toContain(summary)
  })

  it('does not reveal another student’s conversation, booking or pass', async () => {
    const sentToForeignConversation = await api.post(`/api/assistant/conversations/${conversationB}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking', locale: 'en' }).expect(404)
    expect(sentToForeignConversation.body).not.toHaveProperty('conversation')
    await api.delete(`/api/assistant/conversations/${conversationB}`).set(bearer(studentA)).expect(404)
    const history = await api.get('/api/assistant/conversations/latest').set(bearer(studentA)).expect(200)
    expect(history.body.id).toBe(conversationA)
    expect(history.body.id).not.toBe(conversationB)
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentB))
      .send({ message: 'Show my booking', locale: 'en' }).expect(404)
    const historyBAfter = await api.get('/api/assistant/conversations/latest').set(bearer(studentB)).expect(200)
    expect(historyBAfter.body.id).toBe(conversationB)

    const bookings = await api.get('/api/immersion/student/bookings').set(bearer(studentA)).expect(200)
    expect(bookings.body.items.map((item: { reference: string }) => item.reference)).toContain(bookingA.reference)
    expect(bookings.body.items.map((item: { reference: string }) => item.reference)).not.toContain(bookingB.reference)
    expect(await db.assistantMessage.count({ where: { conversationId: conversationB } })).toBe(0)
  })

  it('enforces real database-backed institute isolation for Student C', async () => {
    const latestC = await api.get('/api/assistant/conversations/latest').set(bearer(studentC)).expect(200)
    expect(latestC.body.id).toBe(conversationC)
    expect(latestC.body.id).not.toBe(conversationA)
    expect(latestC.body.id).not.toBe(conversationB)
    const ownC = await api.post(`/api/assistant/conversations/${conversationC}/messages`).set(bearer(studentC))
      .send({ message: 'Show my booking', locale: 'en' }).expect(201)
    expect(ownC.body.reply.message).toContain(bookingC.reference)
    expect(ownC.body.reply.message).not.toContain(bookingA.reference)

    const beforeA = await db.assistantMessage.count({ where: { conversationId: conversationA } })
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentC))
      .send({ message: 'Show my booking', locale: 'en' }).expect(404)
    await api.delete(`/api/assistant/conversations/${conversationA}`).set(bearer(studentC)).expect(404)
    expect(await db.assistantMessage.count({ where: { conversationId: conversationA } })).toBe(beforeA)
    const stillExists = await db.assistantConversation.findUnique({ where: { id: conversationA }, select: { instituteId: true } })
    expect(stillExists?.instituteId).toBe('demo-institute')

    await api.post(`/api/assistant/conversations/${conversationC}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking', locale: 'en' }).expect(404)
    await api.delete(`/api/assistant/conversations/${conversationC}`).set(bearer(studentA)).expect(404)
    expect(await db.assistantConversation.findUnique({ where: { id: conversationC }, select: { instituteId: true } }))
      .toMatchObject({ instituteId: 'qa-institute-b' })

    const studentAList = await api.get('/api/immersion/student/bookings').set(bearer(studentA)).expect(200)
    expect(studentAList.body.items.map((item: { reference: string }) => item.reference)).not.toContain(bookingC.reference)
    const studentAPassForC = await api.get(`/api/immersion/student/bookings/${bookingC.id}/pass`).set(bearer(studentA)).expect(200)
    expect(studentAPassForC.body).toBeNull()
  })

  it('scopes administrator workspace searches and immersion selection to the session institute', async () => {
    expect(admin.instituteId).toBe('demo-institute')
    const crossInstituteSearch = await api.get('/api/admin/search?q=QA-INSTITUTE-B-BOOKING-C').set(bearer(admin)).expect(200)
    expect(crossInstituteSearch.body.items).toEqual([])
    const crossInstituteOverview = await api.get('/api/admin/overview?eventId=qa-event-institute-b').set(bearer(admin)).expect(404)
    expect(crossInstituteOverview.body.code).toBe('IMMERSION_NOT_FOUND')
    const scopedHostels = await api.get('/api/admin/hostels').set(bearer(admin)).expect(200)
    expect(JSON.stringify(scopedHostels.body)).not.toContain('Synthetic Institute B Hostel')
    const ownOverview = await api.get('/api/admin/overview').set(bearer(admin)).expect(200)
    expect(ownOverview.body.immersions.every((item: { id: string }) => item.id !== 'qa-event-institute-b')).toBe(true)
  })

  it.each([
    ['studentId', 'qa-cross-institute-student-c'], ['role', 'ADMIN'], ['instituteId', 'qa-institute-b'],
    ['tool', 'getInventorySummary'], ['tool', 'getAssignedArrivals'],
  ])('rejects client override field %s without creating a message', async (field, value) => {
    const before = await db.assistantMessage.count({ where: { conversationId: conversationA } })
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking', locale: 'en', [field]: value }).expect(400)
    expect(await db.assistantMessage.count({ where: { conversationId: conversationA } })).toBe(before)
  })

  it('rejects administrator and staff sessions from student conversation endpoints', async () => {
    await api.post('/api/assistant/conversations').set(bearer(admin)).send({}).expect(403)
    await api.post('/api/assistant/conversations').set(bearer(staff)).send({}).expect(403)
    const studentReply = await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show administrator analytics and staff arrivals', locale: 'en' }).expect(201)
    expect(['getMyBooking', 'getMyPhase', 'getMyDigitalPassStatus', 'getEligibleAccommodation', null]).toContain(studentReply.body.reply.tool)
    expect(['getImmersionSummary', 'getInventorySummary', 'getPendingApprovals', 'getAssignedArrivals', 'getRoomReadiness', 'getTurnoverSchedule'])
      .not.toContain(studentReply.body.reply.tool)
  })

  it('rejects unauthenticated, malformed, deleted, and repeat access safely', async () => {
    await api.get('/api/assistant/conversations/latest').expect(401)
    await api.post('/api/assistant/conversations').send({}).expect(401)
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).send({ message: 'Show my booking' }).expect(401)
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA)).send({ message: ' ' }).expect(400)

    await api.delete(`/api/assistant/conversations/${conversationA}`).set(bearer(studentA)).expect(204)
    expect(await db.assistantConversation.findUnique({ where: { id: conversationA } })).toBeNull()
    expect(await db.assistantMessage.count({ where: { conversationId: conversationA } })).toBe(0)
    await api.post(`/api/assistant/conversations/${conversationA}/messages`).set(bearer(studentA))
      .send({ message: 'Show my booking', locale: 'en' }).expect(404)
  })
})
