import type { Prisma } from '@prisma/client'
import type { RealtimeEventType } from '@campussync/shared'
import type { Db } from '../inventory/core.js'

export async function enqueueBookingEvent(tx: Db, bookingId: string, type: 'reservation.confirmed' | 'reservation.cancelled' | 'hold.created') {
  const booking = await tx.studentBooking.findUnique({
    where: { id: bookingId },
    select: {
      eventId: true,
      phaseId: true,
      student: { select: { userId: true, accommodationCategory: true, batch: { select: { programme: { select: { instituteId: true } } } } } },
      bed: { select: { room: { select: { floor: { select: { hostelId: true } } } } } },
    },
  })
  if (!booking) throw new Error('Cannot enqueue a realtime event for a missing booking.')
  await tx.realtimeOutbox.create({ data: {
    type: type satisfies RealtimeEventType,
    aggregateId: bookingId,
    eventId: booking.eventId,
    phaseId: booking.phaseId,
    hostelId: booking.bed.room.floor.hostelId,
    instituteId: booking.student.batch.programme.instituteId,
    userId: booking.student.userId,
    category: booking.student.accommodationCategory,
  } })
}

export type ClaimedOutboxEvent = {
  id: string; type: RealtimeEventType; eventId: string; phaseId: string | null; hostelId: string | null
  instituteId: string; userId: string | null; category: string | null; createdAt: Date; attempts: number
}

export async function claimOutboxBatch(tx: Prisma.TransactionClient, now: Date, limit = 40) {
  const rows = await tx.$queryRaw<ClaimedOutboxEvent[]>`
    SELECT "id", "type", "eventId", "phaseId", "hostelId", "instituteId", "userId", "category", "createdAt", "attempts"
    FROM "RealtimeOutbox"
    WHERE "publishedAt" IS NULL AND "availableAt" <= ${now}
      AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${now})
    ORDER BY "createdAt" ASC
    FOR UPDATE SKIP LOCKED
    LIMIT ${limit}
  `
  if (rows.length) await tx.realtimeOutbox.updateMany({
    where: { id: { in: rows.map(row => row.id) } },
    data: { lockedUntil: new Date(now.getTime() + 30_000), attempts: { increment: 1 } },
  })
  return rows
}
