import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { inventoryWrite } from '../apps/api/src/modules/inventory/core.js'
import { cancelBooking, confirmPhaseBooking, createPhaseBookingHold, phaseAvailability } from '../apps/api/src/modules/immersion/booking.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety.js'

assertQaEnvironment()
const db = new PrismaClient()
const phaseId = 'demo-dec-2026-phase-1'
let connected = false

describe('PostgreSQL realtime booking outbox', () => {
  beforeAll(async () => { await db.$connect(); await assertQaDatabaseIdentity(db); connected = true }, 10_000)
  afterAll(async () => { if (connected) await db.$disconnect() })

  it('does not persist a confirmation event when the authoritative booking transaction rolls back', async () => {
    const eligibility = await db.phaseEligibility.findFirst({
      where: { phaseId, state: { in: ['ELIGIBLE', 'MANUALLY_APPROVED'] }, student: { verification: 'VERIFIED', academicStatus: 'ACTIVE', user: { isDemo: true } } },
      select: { student: { select: { id: true, userId: true } } },
    })
    expect(eligibility).toBeTruthy()
    const { id: studentId, userId } = eligibility!.student
    const phase = await db.immersionPhase.findUniqueOrThrow({ where: { id: phaseId }, select: { bookingOpen: true, bookingClose: true } })
    expect(phase.bookingOpen).toBeTruthy()
    expect(phase.bookingClose).toBeTruthy()
    const testNow = new Date(phase.bookingOpen!.getTime() + 60_000)
    expect(testNow.getTime()).toBeLessThan(phase.bookingClose!.getTime())
    const availability = await phaseAvailability(db, phaseId, userId, { page: 1, limit: 100 })
    const availableBed = availability.items.find(item => item.status === 'AVAILABLE')
    expect(availableBed).toBeTruthy()

    const hold = await inventoryWrite(db, tx => createPhaseBookingHold(tx, phaseId, userId, {
      bedId: availableBed!.bedId,
      idempotencyKey: randomUUID(),
    }, testNow))
    let cancelled = false
    try {
      const before = await db.realtimeOutbox.count({ where: { type: 'reservation.confirmed', aggregateId: hold.bookingId } })
      expect(before).toBe(0)
      await expect(inventoryWrite(db, async tx => {
        await confirmPhaseBooking(tx, phaseId, userId, { bookingId: hold.bookingId, acknowledged: true }, testNow)
        throw new Error('intentional integration-test rollback')
      })).rejects.toThrow('intentional integration-test rollback')

      const [booking, confirmationEvents] = await Promise.all([
        db.studentBooking.findUniqueOrThrow({ where: { id: hold.bookingId }, select: { status: true } }),
        db.realtimeOutbox.count({ where: { type: 'reservation.confirmed', aggregateId: hold.bookingId } }),
      ])
      expect(booking.status).toBe('HOLD')
      expect(confirmationEvents).toBe(0)
    } finally {
      await inventoryWrite(db, async tx => {
        await cancelBooking(tx, availability.phase.eventId, userId, hold.bookingId)
      })
      cancelled = true
    }
    expect(cancelled).toBe(true)
    expect(studentId).toBeTruthy()
  }, 30_000)
})
