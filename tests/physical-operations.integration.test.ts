import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../apps/api/src/app'
import { readConfig } from '../apps/api/src/config/env'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety'

assertQaEnvironment()
const config = readConfig()
const db = new PrismaClient({ log: ['error'] })
const api = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
const runtimeApi = supertest(createApp(db, { ...config, NODE_ENV: 'development' }))
const prefix = '/api/immersion'
let authorized = ''
let unauthorized = ''
let secondAuthorized = ''
let counterId = ''
let phaseId = ''
let bedId = ''
let assignedStaffId = ''

async function login(email: string) {
  const result = await api.post('/api/auth/login').set({ Origin: config.APP_ORIGIN, 'X-Campus-Request': '1' })
    .send({ email, password: process.env.DEMO_PASSWORD }).expect(200)
  return 'Bearer ' + result.body.accessToken
}

beforeAll(async () => {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const found = await db.counterStaffAssignment.findFirst({
    where: { counterId: 'demo-1-GRL-counter', canConfirmReadiness: true, canCheckIn: true, canIssueKeys: true },
    include: { staff: { include: { user: { select: { email: true } } } }, counter: true },
  })
  if (!found?.counter.phaseId || !found.counter.hostelId) throw new Error('QA fixture is missing a scoped readiness assignment.')
  counterId = found.counterId
  assignedStaffId = found.staffId
  phaseId = found.counter.phaseId
  const bed = await db.bed.findFirst({ where: { room: { floor: { hostelId: found.counter.hostelId } } }, select: { id: true } })
  if (!bed) throw new Error('QA fixture is missing a bed in the assigned hostel.')
  bedId = bed.id
  authorized = await login(found.staff.user.email)
  const otherStaff = await db.staffProfile.findFirst({ where: { userId: { not: found.staff.userId } }, include: { user: { select: { email: true } } } })
  if (!otherStaff) throw new Error('QA fixture is missing an unrelated staff account.')
  unauthorized = await login(otherStaff.user.email)
  const secondary = await db.staffProfile.findFirstOrThrow({ where: { user: { email: 'staff04@campussync.example' } }, include: { user: { select: { email: true } } } })
  await db.staffProfile.update({ where: { id: secondary.id }, data: { hostelId: found.counter.hostelId } })
  await db.counterStaffAssignment.upsert({ where: { counterId_staffId: { counterId, staffId: secondary.id } }, create: {
    counterId, staffId: secondary.id, canVerify: true, canCheckIn: true, canIssueKeys: true, canConfirmReadiness: true,
  }, update: { canVerify: true, canCheckIn: true, canIssueKeys: true, canConfirmReadiness: true } })
  secondAuthorized = await login(secondary.user.email)
})

afterAll(() => db.$disconnect())

describe('physical operations authorization and readiness', () => {
  it('records readiness only through the staff member assigned to the phase and hostel', async () => {
    const response = await api.post(prefix + '/staff/readiness').set('Authorization', authorized).send({
      counterId, phaseId, bedId, status: 'NOT_READY', reason: 'Synthetic QA readiness rejection check.',
    }).expect(200)
    expect(response.body).toMatchObject({ phaseId, bedId, status: 'NOT_READY' })
    const persisted = await db.roomReadiness.findUnique({ where: { id: response.body.id }, select: { status: true, confirmedById: true } })
    expect(persisted?.status).toBe('NOT_READY')
    expect(persisted?.confirmedById).toBe(assignedStaffId)
  })

  it('rejects readiness changes from staff without the scoped counter assignment', async () => {
    const before = await db.roomReadiness.count({ where: { phaseId, bedId } })
    await api.post(prefix + '/staff/readiness').set('Authorization', unauthorized).send({
      counterId, phaseId, bedId, status: 'READY', reason: 'Unauthorized synthetic QA attempt.',
    }).expect(403)
    expect(await db.roomReadiness.count({ where: { phaseId, bedId } })).toBe(before)
  })

  it('books a compatible synthetic bed, admits the student, reconciles a committed operation after revocation, issues and returns a key, then checks out', async () => {
    const student = await db.studentProfile.findUniqueOrThrow({ where: { id: 'demo-student-0004' }, select: { user: { select: { email: true } } } })
    const studentToken = await login(student.user.email)
    const adminProfile = await db.user.findFirstOrThrow({ where: { email: 'admin01@campussync.example' }, select: { email: true } })
    const adminToken = await login(adminProfile.email)
    const phase = await db.immersionPhase.findUniqueOrThrow({ where: { id: phaseId } })
    const allocation = await db.phaseBedAllocation.findFirstOrThrow({ where: { phaseId, active: true, pool: 'GENERAL', category: 'WOMEN', bed: { room: { floor: { hostelId: 'demo-girls' } } } }, select: { bedId: true } })
    bedId = allocation.bedId
    await runtimeApi.put('/api/immersion/admin/demo-clock').set('Authorization', adminToken).send({ now: new Date(phase.bookingOpen!.getTime() + 1000).toISOString() }).expect(200)
    await api.put(`${prefix}/student/phases/${phaseId}/attendance`).set('Authorization', studentToken).send({ attendance: 'ATTENDING', accommodation: true }).expect(200)
    const hold = await api.post(`${prefix}/student/phases/${phaseId}/bookings/hold`).set('Authorization', studentToken).send({ bedId, idempotencyKey: randomUUID() }).expect(201)
    const confirmed = await api.post(`${prefix}/student/phases/${phaseId}/bookings/confirm`).set('Authorization', studentToken).send({ bookingId: hold.body.bookingId, acknowledged: true }).expect(200)
    expect(confirmed.body.status).toBe('CONFIRMED')
    const booking = await db.studentBooking.findUniqueOrThrow({ where: { id: hold.body.bookingId }, select: { id: true, reference: true, bedId: true, status: true } })
    expect(booking.status).toBe('CONFIRMED')

    await runtimeApi.put('/api/immersion/admin/demo-clock').set('Authorization', adminToken).send({ now: phase.checkInOpen!.toISOString() }).expect(200)
    const readiness = (status: 'READY' | 'NOT_READY') => api.post(`${prefix}/staff/readiness`).set('Authorization', authorized).send({ counterId, phaseId, bedId, status, reason: `Synthetic operational test: ${status}.` })
    await readiness('NOT_READY').expect(200)
    const admissionKey = randomUUID()
    await api.post(`${prefix}/staff/check-in`).set('Authorization', authorized).send({ counterId, bookingReference: booking.reference, identityConfirmed: true, verificationMethod: 'MANUAL', idempotencyKey: admissionKey }).expect(409)
    expect(await db.physicalAdmission.count({ where: { bookingId: booking.id } })).toBe(0)
    await readiness('READY').expect(200)
    const competing = await Promise.all([
      api.post(`${prefix}/staff/check-in`).set('Authorization', authorized).send({ counterId, bookingReference: booking.reference, identityConfirmed: true, verificationMethod: 'MANUAL', idempotencyKey: admissionKey }),
      api.post(`${prefix}/staff/check-in`).set('Authorization', secondAuthorized).send({ counterId, bookingReference: booking.reference, identityConfirmed: true, verificationMethod: 'MANUAL', idempotencyKey: randomUUID() }),
    ])
    expect(competing.map(response => response.status)).toEqual([201, 201])
    const admission = await db.physicalAdmission.findUniqueOrThrow({ where: { bookingId: booking.id } })
    expect(admission).toMatchObject({ state: 'CHECKED_IN', counterId })
    expect(await db.physicalAdmission.count({ where: { bookingId: booking.id, state: 'CHECKED_IN' } })).toBe(1)

    const winnerAssignment = await db.counterStaffAssignment.findUniqueOrThrow({ where: { counterId_staffId: { counterId, staffId: admission.staffId } } })
    const winnerProfile = await db.staffProfile.findUniqueOrThrow({ where: { id: admission.staffId }, include: { user: { select: { email: true } } } })
    const winnerToken = winnerProfile.user.email === (await db.staffProfile.findUniqueOrThrow({ where: { id: assignedStaffId }, include: { user: { select: { email: true } } } })).user.email ? authorized : secondAuthorized
    const revokedKey = admission.idempotencyKey!
    await db.counterStaffAssignment.delete({ where: { counterId_staffId: { counterId, staffId: admission.staffId } } })
    await api.post(`${prefix}/staff/check-in`).set('Authorization', winnerToken).send({ counterId, bookingReference: booking.reference, identityConfirmed: true, verificationMethod: 'MANUAL', idempotencyKey: randomUUID() }).expect(403)
    await api.get(`${prefix}/staff/gate/operations/${revokedKey}?counterId=${counterId}`).set('Authorization', winnerToken).expect(403)
    const recovered = await api.get(`${prefix}/admin/gate/operations/${revokedKey}?counterId=${counterId}`).set('Authorization', adminToken).expect(200)
    expect(recovered.body).toMatchObject({ status: 'COMMITTED', operation: 'Physical admission', reference: booking.reference })
    expect(await db.auditLog.count({ where: { targetType: 'STAFF_OPERATION', targetId: revokedKey, action: 'STAFF_OPERATION_SUPERVISOR_RECONCILED' } })).toBe(1)
    await db.counterStaffAssignment.create({ data: {
      counterId: winnerAssignment.counterId, staffId: winnerAssignment.staffId, canVerify: winnerAssignment.canVerify,
      canCheckIn: winnerAssignment.canCheckIn, canIssueKeys: winnerAssignment.canIssueKeys, canConfirmReadiness: winnerAssignment.canConfirmReadiness,
    } })

    const room = await db.bed.findUniqueOrThrow({ where: { id: bedId }, select: { roomId: true, room: { select: { floor: { select: { hostelId: true } } } } } })
    const keyAsset = await db.keyAsset.create({ data: { code: `QA-${process.env.QA_TEST_RUN_ID}-INDIVIDUAL`, label: 'Synthetic individual key', hostelId: room.room.floor.hostelId, roomId: room.roomId } })
    const issueKey = randomUUID()
    const issued = await api.post(`${prefix}/staff/keys/issue`).set('Authorization', authorized).send({ counterId, bookingId: booking.id, keyAssetId: keyAsset.id, admissionId: admission.id, acknowledged: true, idempotencyKey: issueKey })
    expect(issued.status, JSON.stringify(issued.body)).toBe(201)
    expect(await db.keyCustody.count({ where: { idempotencyKey: issueKey, returnedAt: null } })).toBe(1)
    const returnKey = randomUUID()
    await api.post(`${prefix}/operations/staff/key-returns`).set('Authorization', authorized).send({ counterId, custodyId: issued.body.custody.id, condition: 'GOOD', returnedAt: phase.checkInOpen!.toISOString(), idempotencyKey: returnKey }).expect(201)
    expect(await db.keyCustody.count({ where: { id: issued.body.custody.id, returnedAt: { not: null } } })).toBe(1)

    const departure = new Date(phase.checkoutDeadline!.getTime() - 60_000)
    await runtimeApi.put('/api/immersion/admin/demo-clock').set('Authorization', adminToken).send({ now: departure.toISOString() }).expect(200)
    const checkoutKey = randomUUID()
    await api.post(`${prefix}/operations/staff/checkouts/confirm`).set('Authorization', authorized).send({ counterId, bookingId: booking.id, identityConfirmed: true, departureAt: departure.toISOString(), idempotencyKey: checkoutKey }).expect(201)
    expect(await db.checkoutRecord.count({ where: { idempotencyKey: checkoutKey } })).toBe(1)
    expect(await db.physicalAdmission.findUniqueOrThrow({ where: { bookingId: booking.id }, select: { state: true } })).toEqual({ state: 'CHECKED_OUT' })
  })
})
