import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { ApiError } from '../../middleware/errors.js'
import type { Db } from '../inventory/core.js'
import { id, parse } from '../inventory/validation.js'
import { effectiveWindow, studentAccess } from './service.js'
import { problem, terminal } from './model.js'
import { category } from './release.js'
import { issueDigitalPass, revokeBookingPasses } from './arrival.js'
import { phaseInventoryPreview } from './phase-inventory.js'
import { assertBedAccommodationCategory, requireAccommodationCategory } from './accommodation-eligibility.js'
import { businessNow } from './business-clock.js'
import { offerNextPhaseWaitlist, resolveWaitlistOffer, validateWaitlistPreference } from './waitlist.js'
import { enqueueBookingEvent } from '../realtime/outbox.js'
import { studentBedAvailability } from './availability-state.js'

const bookingInput = z.object({ bedId: id, idempotencyKey: z.string().uuid() }).strict()
const phaseHoldInput = z.object({ bedId: id, idempotencyKey: z.string().uuid() }).strict()
const phaseConfirmInput = z.object({ bookingId: id, acknowledged: z.literal(true) }).strict()
const idInput = id
export const bookingConfirmationInput = z.object({ acknowledged: z.literal(true) }).strict()
const bookingSelect = { id: true, reference: true, eventId: true, status: true, bedId: true, startsAt: true, endsAt: true,
  holdExpiresAt: true, createdAt: true, updatedAt: true, cancelledAt: true } as const

function policySettings(raw: Prisma.JsonValue | null) {
  const settings = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { mode: settings.mode === 'BATCH_PRIORITY' || settings.mode === 'PREFERENCE' ? settings.mode : 'FIRST_COME',
    individual: settings.individual !== false, maxActive: typeof settings.maxActive === 'number' ? settings.maxActive : 1,
    holdMinutes: typeof settings.holdMinutes === 'number' ? settings.holdMinutes : 5, waitlist: settings.waitlist === true,
    roomCapacities: Array.isArray(settings.roomCapacities) ? settings.roomCapacities.filter((n): n is number => typeof n === 'number') : [],
    hostelIds: Array.isArray(settings.hostelIds) ? settings.hostelIds.filter((n): n is string => typeof n === 'string') : [] }
}

export async function bookingContext(db: Db, eventId: string, userId: string, now = businessNow()) {
  const access = await studentAccess(db, eventId, userId)
  const { event, student } = access
  if (student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('Your student account must be verified and active before booking.', 403)
  requireAccommodationCategory(student.accommodationCategory)
  const registration = await db.immersionRegistration.findUnique({ where: { eventId_studentId: { eventId, studentId: student.id } } })
  const policy = await db.bookingPolicy.findUnique({ where: { eventId } })
  const settings = policySettings(policy?.settings ?? null)
  const window = await effectiveWindow(db, event, student.id, student.batchId, now)
  if (!registration || registration.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before booking.', 403)
  if (!event.bookingOpen || !event.bookingClose || now < event.bookingOpen || now >= event.bookingClose || terminal.includes(event.status as never)) throw problem('The immersion booking period is closed.', 409)
  if (!window || now < window.startsAt || now >= window.endsAt || window.phase !== 'ACTIVE') throw problem('Your booking window is not currently open.', 403)
  if (!settings.individual) throw problem('Individual booking is disabled for this immersion.', 403)
  if (settings.mode !== 'FIRST_COME') throw problem('This immersion uses a booking mode that is not yet supported for student self-service.', 409)
  return { ...access, registration, settings, window }
}

export async function availableBeds(db: PrismaClient, eventId: string, userId: string) {
  const { event, student } = await studentAccess(db, eventId, userId)
  if (student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('Your student account must be verified and active before booking.', 403)
  const registration = await db.immersionRegistration.findUnique({ where: { eventId_studentId: { eventId, studentId: student.id } }, select: { attendance: true, accommodation: true } })
  if (!registration || registration.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before viewing bookable beds.', 403)
  const now = businessNow()
  const window = await effectiveWindow(db, event, student.id, student.batchId, now)
  if (!window || window.phase !== 'ACTIVE' || now < window.startsAt || now >= window.endsAt) throw problem('Your effective booking window is not currently open.', 403)
  const policy = await db.bookingPolicy.findUnique({ where: { eventId }, select: { settings: true } })
  const settings = policySettings(policy?.settings ?? null)
  const code = category(student.accommodationCategory)
  requireAccommodationCategory(code)
  const items = await db.$queryRaw<Array<{ bedId: string; bedLabel: string; roomId: string; roomNumber: string; roomCapacity: number; floorLabel: string; blockName: string | null; hostelId: string; hostelName: string }>>`
    SELECT a."bedId", b.label AS "bedLabel", r.id AS "roomId", r.number AS "roomNumber", r.capacity AS "roomCapacity",
      f.label AS "floorLabel", hb.name AS "blockName", h.id AS "hostelId", h.name AS "hostelName"
    FROM "ImmersionAllocationOperational" op JOIN "ImmersionBedAllocation" a ON a.id=op.id
    JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
    JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
    WHERE a."eventId"=${eventId} AND a.category=${code} AND upper(trim(h.audience))=${code} AND a.pool='GENERAL' AND NOT op.conflicted
      AND b.status='ACTIVE' AND (${settings.hostelIds.length ? Prisma.sql`h.id IN (${Prisma.join(settings.hostelIds)})` : Prisma.sql`true`})
      AND (${settings.roomCapacities.length ? Prisma.sql`r.capacity IN (${Prisma.join(settings.roomCapacities)})` : Prisma.sql`true`})
      AND NOT EXISTS (SELECT 1 FROM "StudentBooking" sb WHERE sb."bedId"=a."bedId" AND sb."startsAt" < a."endsAt" AND sb."endsAt" > a."startsAt" AND sb.status IN ('HOLD','CONFIRMED')
        AND (sb.status='CONFIRMED' OR sb."holdExpiresAt" > ${now}))
    ORDER BY h.name, hb.name NULLS FIRST, f.level, r.number, b.label LIMIT 500
  `
  const bookingSupported = settings.individual && settings.mode === 'FIRST_COME'
  return { items: bookingSupported ? items : [], waitlistEnabled: settings.waitlist && bookingSupported,
    bookingSupported, unsupportedReason: !settings.individual ? 'Individual booking is disabled.' : settings.mode !== 'FIRST_COME' ? 'This booking mode is not yet supported for student self-service.' : null }
}

async function phaseBookingAccess(db: Db | PrismaClient, phaseId: string, userId: string) {
  const eligibility = await db.phaseEligibility.findFirst({ where: {
    phaseId, student: { userId }, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] },
    phase: { status: { notIn: ['DRAFT','CANCELLED','ARCHIVED','COMPLETED'] }, event: { managed: true, status: { notIn: ['DRAFT','CANCELLED','ARCHIVED','COMPLETED'] } } },
  }, include: { phase: { include: { event: true } }, student: true } })
  if (!eligibility) throw problem('Published eligible phase not found.', 404)
  if (eligibility.student.verification !== 'VERIFIED' || eligibility.student.academicStatus !== 'ACTIVE') throw problem('Your student account must be verified and active before booking.', 403)
  requireAccommodationCategory(eligibility.student.accommodationCategory)
  const registration = await db.phaseRegistration.findUnique({ where: { phaseId_studentId: { phaseId, studentId: eligibility.studentId } } })
  return { phase: eligibility.phase, student: eligibility.student, registration }
}

function phaseWindowOpen(phase: { bookingOpen: Date | null; bookingClose: Date | null; status: string; event: { status: string } }, now: Date) {
  return !!phase.bookingOpen && !!phase.bookingClose && now >= phase.bookingOpen && now < phase.bookingClose
    && !['DRAFT','CANCELLED','ARCHIVED','COMPLETED'].includes(phase.status)
    && !['DRAFT','CANCELLED','ARCHIVED','COMPLETED'].includes(phase.event.status)
}

export async function phaseAvailability(db: PrismaClient, phaseId: string, userId: string, options: { hostelId?: string; floorId?: string; roomId?: string; page: number; limit: number }) {
  const { phase, student, registration } = await phaseBookingAccess(db, phaseId, userId)
  const audience = category(student.accommodationCategory)
  const [policy, waitlistEntry, hostelRows] = await Promise.all([db.bookingPolicy.findUnique({ where: { eventId: phase.eventId }, select: { settings: true } }),
    db.bookingWaitlistEntry.findUnique({ where: { eventId_studentId: { eventId: phase.eventId, studentId: student.id } }, select: { status: true, phaseId: true, removedAt: true } }), db.$queryRaw<Array<{ id: string; name: string; code: string; description: string; location: string; coverImage: string | null; facilities: string[]; releasedBeds: number }>>`
    SELECT h.id, h.name, h.code, h.description, h.location, h."coverImage", h.facilities, count(*)::int AS "releasedBeds"
    FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
    JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
    WHERE a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a.category=${audience} AND upper(trim(h.audience))=${audience}
    GROUP BY h.id,h.name,h.code,h.description,h.location,h."coverImage",h.facilities ORDER BY h.name
  `])
  const settings = policySettings(policy?.settings ?? null)
  if (options.hostelId && !hostelRows.some(hostel => hostel.id === options.hostelId)) throw problem('That hostel is not released for your phase and accommodation category.', 404)
  const hostelId = options.hostelId
  const floors = hostelId ? await db.$queryRaw<Array<{ id: string; label: string; level: number; blockName: string | null; releasedBeds: number }>>`
    SELECT f.id,f.label,f.level,hb.name AS "blockName",count(*)::int AS "releasedBeds"
    FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
    JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
    WHERE a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a.category=${audience} AND upper(trim(h.audience))=${audience} AND h.id=${hostelId}
    GROUP BY f.id,f.label,f.level,hb.name ORDER BY hb.name NULLS FIRST,f.level
  ` : []
  if (options.floorId && !floors.some(floor => floor.id === options.floorId)) throw problem('That floor is not released for your selected hostel and accommodation category.', 404)
  const floorId = options.floorId
  if (options.roomId) {
    const roomExists = await db.room.findFirst({ where: { id: options.roomId, floor: { hostel: { audience: { equals: audience, mode: 'insensitive' } } }, beds: { some: { phaseAllocations: { some: { phaseId, active: true, pool: 'GENERAL', category: audience } } } } }, select: { id: true } })
    if (!roomExists) throw problem('That room is not released for your phase and accommodation category.', 404)
  }
  const conditions = Prisma.sql`a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a.category=${audience}
    ${hostelId ? Prisma.sql`AND h.id=${hostelId}` : Prisma.empty}
    ${floorId ? Prisma.sql`AND f.id=${floorId}` : Prisma.empty}
    ${options.roomId ? Prisma.sql`AND r.id=${options.roomId}` : Prisma.empty}`
  const [items,total,allAllocatedBeds] = await Promise.all([
    db.$queryRaw<Array<{ bedId: string; bedLabel: string; bedStatus: string; roomId: string; roomNumber: string; roomCapacity: number; floorId: string; floorLabel: string; floorLevel: number; blockName: string | null; hostelId: string; hostelName: string }>>`
      SELECT a."bedId",b.label AS "bedLabel",b.status::text AS "bedStatus",r.id AS "roomId",r.number AS "roomNumber",r.capacity AS "roomCapacity",
        f.id AS "floorId",f.label AS "floorLabel",f.level AS "floorLevel",hb.name AS "blockName",h.id AS "hostelId",h.name AS "hostelName"
      FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId"
      JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
      WHERE ${conditions} ORDER BY hb.name NULLS FIRST,r.number,b.label LIMIT ${options.limit} OFFSET ${(options.page-1)*options.limit}
    `,
    db.$queryRaw<Array<{ total: number }>>`SELECT count(*)::int AS total FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId" WHERE ${conditions}`,
    db.$queryRaw<Array<{ bedId: string; roomId: string; hostelId: string }>>`
      SELECT a."bedId",r.id AS "roomId",h.id AS "hostelId"
      FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
      JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
    WHERE a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a.category=${audience} AND upper(trim(h.audience))=${audience}
    `,
  ])
  const now = businessNow()
  const validity = new Map<string, { valid: boolean; conflict: string | null }>()
  for (let offset = 0; offset < allAllocatedBeds.length; offset += 3000) {
    const chunk = allAllocatedBeds.slice(offset, offset + 3000)
    const preview = await phaseInventoryPreview(db, phaseId, { beds: chunk.map(item => ({ bedId: item.bedId, pool: 'GENERAL', category: audience })) })
    for (const bed of preview.beds) validity.set(bed.bedId, { valid: bed.valid, conflict: bed.conflict })
  }
  const bookings = allAllocatedBeds.length ? await db.studentBooking.findMany({ where: { bedId: { in: allAllocatedBeds.map(item => item.bedId) }, startsAt: { lt: phase.accommodationEnd }, endsAt: { gt: phase.accommodationStart }, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] }, select: { bedId: true, status: true } }) : []
  const claimed = new Map<string, 'HELD' | 'BOOKED'>(bookings.map(item => [item.bedId, item.status === 'HOLD' ? 'HELD' : 'BOOKED']))
  const availableByHostel = new Map<string, { beds: number; rooms: Set<string> }>()
  for (const bed of allAllocatedBeds) {
    if (!validity.get(bed.bedId)?.valid || claimed.has(bed.bedId)) continue
    const summary = availableByHostel.get(bed.hostelId) ?? { beds: 0, rooms: new Set<string>() }
    summary.beds++
    summary.rooms.add(bed.roomId)
    availableByHostel.set(bed.hostelId, summary)
  }
  const hostels = hostelRows.map(hostel => ({ ...hostel, availableBeds: availableByHostel.get(hostel.id)?.beds ?? 0, availableRooms: availableByHostel.get(hostel.id)?.rooms.size ?? 0 }))
  const windowOpen = phaseWindowOpen(phase, now)
  return { phase: { id: phase.id, eventId: phase.eventId, name: phase.name, number: phase.number, startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd,
    bookingOpen: phase.bookingOpen, bookingClose: phase.bookingClose, instructions: phase.instructions, timezone: phase.event.timezone },
    attendanceConfirmed: registration?.attendance === 'ATTENDING', accommodationRequested: registration?.accommodation ?? false,
    bookingOpenNow: windowOpen, waitlistEnabled: settings.waitlist,
    waitlistEntry: waitlistEntry && !waitlistEntry.removedAt && waitlistEntry.phaseId === phaseId ? { status: waitlistEntry.status, phaseId: waitlistEntry.phaseId } : null,
    hostels, floors, selectedHostelId: hostelId ?? null, selectedFloorId: floorId ?? null, page: options.page, limit: options.limit, total: total[0]?.total ?? 0,
    items: items.map(item => ({ ...item, ...studentBedAvailability({ claim: claimed.get(item.bedId),
      operational: item.bedStatus === 'ACTIVE', conflict: validity.get(item.bedId)?.conflict ?? null }) })) }
}

export async function createPhaseBookingHold(db: Db, phaseId: string, userId: string, raw: unknown, now = businessNow()) {
  const input = phaseHoldInput.parse(raw)
  const { phase, student, registration } = await phaseBookingAccess(db, phaseId, userId)
  if (registration?.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before selecting beds.', 403)
  if (!phaseWindowOpen(phase, now)) throw problem('The Phase ' + phase.number + ' booking window is not open yet.', 409)
  const settings = policySettings((await db.bookingPolicy.findUnique({ where: { eventId: phase.eventId }, select: { settings: true } }))?.settings ?? null)
  if (!settings.individual) throw problem('Individual booking is disabled for this immersion.', 403)
  const bedIds = [input.bedId]
  const rows = await db.$queryRaw<Array<{ bedId: string; roomId: string; category: string }>>`
    SELECT a."bedId",b."roomId",a.category FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId"
    WHERE a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a."bedId"=${input.bedId}
  `
  if (!rows.length || rows[0].category !== category(student.accommodationCategory)) throw problem('This bed is not released for your accommodation category.', 404)
  await assertBedAccommodationCategory(db, input.bedId, student.accommodationCategory)
  await expireStaleBedHolds(db, phase.eventId, input.bedId, now)
  const check = await phaseInventoryPreview(db, phaseId, { beds: [{ bedId: input.bedId, pool: 'GENERAL', category: rows[0].category }] })
  if (!check.beds[0]?.valid) throw problem('This bed is restricted, occupied or no longer operational.', 409)
  const repeated = await db.studentBooking.findFirst({ where: { eventId: phase.eventId, studentId: student.id, idempotencyKey: input.idempotencyKey } })
  if (repeated) return { status: repeated.status, bookingId: repeated.id, bedId: repeated.bedId, holdExpiresAt: repeated.holdExpiresAt }
  await db.studentBooking.updateMany({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  if (await db.studentBooking.count({ where: { eventId: phase.eventId, studentId: student.id, status: { in: ['HOLD','CONFIRMED'] } } })) throw problem('You already have an active booking or hold for this immersion.', 409)
  for (const bedId of bedIds) await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bedId}, 5183))`
  if (await db.studentBooking.count({ where: { bedId: input.bedId, startsAt: { lt: phase.accommodationEnd }, endsAt: { gt: phase.accommodationStart }, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] } })) throw problem('This bed was just claimed. Choose another bed.', 409)
  const expiry = new Date(Math.min(now.getTime() + settings.holdMinutes * 60_000, phase.bookingClose!.getTime()))
  if (expiry <= now) throw problem('There is not enough time remaining to start a booking hold.')
  const booking = await db.studentBooking.create({ data: { eventId: phase.eventId, phaseId, studentId: student.id, bedId: input.bedId,
    startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd, holdExpiresAt: expiry, idempotencyKey: input.idempotencyKey } })
  await db.studentBookingHistory.create({ data: { bookingId: booking.id, actorId: userId, to: 'HOLD', reason: 'Individual phase bed hold' } })
  await db.scheduledJob.create({ data: { eventId: phase.eventId, key: 'booking-hold:' + booking.id, runAt: expiry, payload: { kind: 'booking-hold-expire', bookingId: booking.id } } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: phase.eventId, targetType: 'STUDENT_BOOKING', targetId: booking.id, action: 'PHASE_BOOKING_HOLD_CREATED', detail: { bookingId: booking.id, bedId: input.bedId } } })
  await enqueueBookingEvent(db, booking.id, 'hold.created')
  return { status: 'HOLD', bookingId: booking.id, bedId: booking.bedId, holdExpiresAt: expiry }
}

export async function confirmPhaseBooking(db: Db, phaseId: string, userId: string, raw: unknown, now = businessNow()) {
  const input = phaseConfirmInput.parse(raw)
  const { phase, student, registration } = await phaseBookingAccess(db, phaseId, userId)
  if (registration?.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before confirming beds.', 403)
  if (!phaseWindowOpen(phase, now)) throw problem('The Phase ' + phase.number + ' booking window is closed.', 409)
  const booking = await db.studentBooking.findFirst({ where: { id: input.bookingId, phaseId, eventId: phase.eventId, studentId: student.id } })
  if (!booking) throw problem('The phase booking hold was not found.', 404)
  if (booking.status === 'CONFIRMED') return { status: 'CONFIRMED', bookingId: booking.id, reference: booking.reference }
  if (booking.status !== 'HOLD' || !booking.holdExpiresAt || booking.holdExpiresAt <= now) throw problem('The booking hold expired. Select an available bed again.', 409)
  await assertBedAccommodationCategory(db, booking.bedId, student.accommodationCategory)
  const check = await phaseInventoryPreview(db, phaseId, { beds: [{ bedId: booking.bedId, pool: 'GENERAL', category: category(student.accommodationCategory) }] }, { ignoreBookingIds: [booking.id] })
  if (!check.beds[0]?.valid) throw problem('The selected bed is no longer operationally available.', 409)
  const reference = 'CS-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
  const confirmed = await db.studentBooking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', holdExpiresAt: null, reference, rulesAcknowledgedAt: now } })
  await issueDigitalPass(db, userId, booking.id)
  await db.studentBookingHistory.create({ data: { bookingId: booking.id, actorId: userId, from: 'HOLD', to: 'CONFIRMED', reason: 'Student confirmed own individual reservation' } })
  await db.scheduledJob.updateMany({ where: { eventId: phase.eventId, key: 'booking-hold:' + booking.id, doneAt: null }, data: { doneAt: now } })
  await db.notification.createMany({ data: [{ eventId: phase.eventId, userId, key: 'phase-booking-confirmed:' + booking.id, title: 'Accommodation booking confirmed', body: `Your ${phase.name} room and bed are confirmed.` }], skipDuplicates: true })
  await db.auditLog.create({ data: { actorId: userId, immersionId: phase.eventId, targetType: 'STUDENT_BOOKING', targetId: booking.id, action: 'PHASE_BOOKING_CONFIRMED' } })
  await db.roomInvitation.updateMany({ where: { acceptedByStudentId: student.id, phaseId, status: 'ACCEPTED' }, data: { status: 'BOOKED' } })
  await enqueueBookingEvent(db, booking.id, 'reservation.confirmed')
  return { status: 'CONFIRMED', bookingId: confirmed.id, reference: confirmed.reference }
}

export async function createHold(db: Db, eventId: string, userId: string, raw: unknown, now = businessNow()) {
  const input = parse(bookingInput, raw)
  const { student, event, settings, window } = await bookingContext(db, eventId, userId, now)
  const repeated = await db.studentBooking.findUnique({ where: { eventId_studentId_idempotencyKey: { eventId, studentId: student.id, idempotencyKey: input.idempotencyKey } } })
  if (repeated) return db.studentBooking.findUniqueOrThrow({ where: { id: repeated.id }, select: bookingSelect })
  await db.studentBooking.updateMany({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  const active = await db.studentBooking.count({ where: { eventId, studentId: student.id, status: { in: ['HOLD','CONFIRMED'] } } })
  const activeHolds = await db.studentBooking.count({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { gt: now } } })
  if (activeHolds) throw problem('You already have an active bed hold. Resume or cancel it before selecting another bed.')
  if (active >= settings.maxActive) throw problem('You have reached the active booking limit for this immersion.', 409)
  const allocation = await db.immersionBedAllocation.findFirst({ where: { eventId, bedId: input.bedId, active: true, pool: 'GENERAL', category: category(student.accommodationCategory), bed: { status: 'ACTIVE' } } })
  if (!allocation || allocation.startsAt >= allocation.endsAt) throw problem('This bed is not released for your accommodation category.', 404)
  await assertBedAccommodationCategory(db, input.bedId, student.accommodationCategory)
  const operational = await db.$queryRaw<Array<{ conflicted: boolean }>>`SELECT conflicted FROM "ImmersionAllocationOperational" WHERE id=${allocation.id}`
  if (!operational.length || operational[0].conflicted) throw problem('This bed is currently restricted or under maintenance.')
  await expireStaleBedHolds(db, eventId, input.bedId, now)
  const overlap = await db.studentBooking.count({ where: { bedId: input.bedId, status: { in: ['HOLD','CONFIRMED'] }, startsAt: { lt: allocation.endsAt }, endsAt: { gt: allocation.startsAt } } })
  if (overlap) throw problem('This bed was just claimed. Choose another bed.')
  const studentOverlap = await db.studentBooking.count({ where: { studentId: student.id, status: { in: ['HOLD','CONFIRMED'] }, startsAt: { lt: allocation.endsAt }, endsAt: { gt: allocation.startsAt }, OR: [{ status: 'CONFIRMED' }, { holdExpiresAt: { gt: now } }] } })
  if (studentOverlap) throw problem('You already have an active accommodation booking during these dates.', 409)
  const expiry = new Date(Math.min(now.getTime() + settings.holdMinutes * 60_000, window.endsAt.getTime(), event.bookingClose!.getTime()))
  if (expiry <= now) throw problem('There is not enough time remaining to start a booking hold.')
  try {
    const record = await db.studentBooking.create({ data: { eventId, studentId: student.id, bedId: input.bedId, startsAt: allocation.startsAt,
      endsAt: allocation.endsAt, holdExpiresAt: expiry, idempotencyKey: input.idempotencyKey } })
    await db.studentBookingHistory.create({ data: { bookingId: record.id, actorId: userId, to: 'HOLD' } })
    await db.scheduledJob.create({ data: { eventId, key: 'booking-hold:' + record.id, runAt: expiry, payload: { kind: 'booking-hold-expire', bookingId: record.id } } })
    await enqueueBookingEvent(db, record.id, 'hold.created')
    return db.studentBooking.findUniqueOrThrow({ where: { id: record.id }, select: bookingSelect })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const prior = await db.studentBooking.findUnique({ where: { eventId_studentId_idempotencyKey: { eventId, studentId: student.id, idempotencyKey: input.idempotencyKey } } })
      if (prior) return prior
    }
    throw error
  }
}

async function expireStaleBedHolds(db: Db, eventId: string, bedId: string, now: Date) {
  const stale = await db.studentBooking.findMany({ where: { eventId, bedId, status: 'HOLD', holdExpiresAt: { lte: now } }, select: { id: true } })
  if (!stale.length) return
  const ids = stale.map(item => item.id)
  await db.studentBooking.updateMany({ where: { id: { in: ids }, status: 'HOLD', holdExpiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  await db.studentBookingHistory.createMany({ data: stale.map(item => ({ bookingId: item.id, from: 'HOLD' as const, to: 'EXPIRED' as const, reason: 'Hold expiration before new bed claim' })) })
  await db.scheduledJob.updateMany({ where: { eventId, key: { in: ids.map(id => 'booking-hold:' + id) }, doneAt: null }, data: { doneAt: now } })
}

export async function confirmHold(db: Db, eventId: string, userId: string, bookingId: string, acknowledged: boolean, now = businessNow()) {
  if (!acknowledged) throw problem('Acknowledge the published accommodation instructions before confirming.', 400)
  const { student, settings } = await bookingContext(db, eventId, userId, now)
  await db.studentBooking.updateMany({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  const booking = await db.studentBooking.findFirst({ where: { id: bookingId, eventId, studentId: student.id } })
  if (!booking) throw problem('Booking hold not found.', 404)
  await assertBedAccommodationCategory(db, booking.bedId, student.accommodationCategory)
  if (booking.status === 'CONFIRMED') return db.studentBooking.findUniqueOrThrow({ where: { id: booking.id }, select: bookingSelect })
  if (booking.status !== 'HOLD' || !booking.holdExpiresAt || booking.holdExpiresAt <= now) throw problem('This booking hold has expired. Choose a bed again.')
  const another = await db.studentBooking.count({ where: { eventId, studentId: student.id, status: 'CONFIRMED', id: { not: booking.id } } })
  if (another >= settings.maxActive) throw problem('You have reached the active booking limit for this immersion.')
  const operational = await db.$queryRaw<Array<{ conflicted: boolean }>>`SELECT conflicted FROM "ImmersionAllocationOperational" WHERE "eventId"=${eventId} AND "bedId"=${booking.bedId}`
  if (!operational.length || operational[0].conflicted) throw problem('The bed is no longer operationally available.')
  const reference = 'CS-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
  const confirmed = await db.studentBooking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', holdExpiresAt: null, reference, rulesAcknowledgedAt: now } })
  if (confirmed.phaseId) await issueDigitalPass(db, userId, confirmed.id)
  await db.studentBookingHistory.create({ data: { bookingId: booking.id, actorId: userId, from: 'HOLD', to: 'CONFIRMED' } })
  await db.scheduledJob.updateMany({ where: { eventId, key: 'booking-hold:' + booking.id, doneAt: null }, data: { doneAt: now } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, targetType: 'STUDENT_BOOKING', targetId: booking.id, action: 'STUDENT_BOOKING_CONFIRMED' } })
  await db.notification.createMany({ data: [{ eventId, userId, key: 'booking-confirmed:' + booking.id, title: 'Accommodation booking confirmed', body: 'Your bed reservation is confirmed.' }], skipDuplicates: true })
  await enqueueBookingEvent(db, booking.id, 'reservation.confirmed')
  return db.studentBooking.findUniqueOrThrow({ where: { id: confirmed.id }, select: bookingSelect })
}

export async function cancelBooking(db: Db, eventId: string, userId: string, bookingId: string, now = businessNow()) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const booking = await db.studentBooking.findFirst({ where: { id: bookingId, eventId, studentId: student.id } })
  if (!booking) throw problem('Booking not found.', 404)
  if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') return db.studentBooking.findUniqueOrThrow({ where: { id: booking.id }, select: bookingSelect })
  const event = await db.immersionEvent.findUniqueOrThrow({ where: { id: eventId } })
  const cancellationClosesAt = booking.phaseId
    ? (await db.immersionPhase.findUnique({ where: { id: booking.phaseId }, select: { bookingClose: true } }))?.bookingClose
    : event.bookingClose
  if (booking.status === 'CONFIRMED' && (!cancellationClosesAt || now >= cancellationClosesAt)) throw problem('Cancellation is closed for this immersion phase.')
  const cancelled = await db.studentBooking.update({ where: { id: booking.id }, data: { status: 'CANCELLED', cancelledAt: now } })
  await revokeBookingPasses(db, booking.id, 'Reservation cancelled by the student.', now)
  await db.studentBookingHistory.create({ data: { bookingId: booking.id, actorId: userId, from: booking.status, to: 'CANCELLED' } })
  await db.scheduledJob.updateMany({ where: { eventId, key: 'booking-hold:' + booking.id, doneAt: null }, data: { doneAt: now } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, targetType: 'STUDENT_BOOKING', targetId: booking.id, action: 'STUDENT_BOOKING_CANCELLED' } })
  await db.notification.createMany({ data: [{ eventId, userId, key: 'booking-cancelled:' + booking.id, title: 'Accommodation booking cancelled', body: 'Your bed reservation was cancelled.' }], skipDuplicates: true })
  await enqueueBookingEvent(db, booking.id, 'reservation.cancelled')
  await db.roomInvitation.updateMany({ where: { inviterBookingId: booking.id, status: { in: ['PENDING','ACCEPTED'] } }, data: { status: 'REVOKED', revokedAt: now } })
    if (booking.phaseId) {
      await db.roomInvitation.updateMany({ where: { acceptedByStudentId: student.id, phaseId: booking.phaseId, status: { in: ['PENDING','ACCEPTED'] } }, data: { status: 'REVOKED', revokedAt: now } })
      const offer = await db.waitlistOffer.findUnique({ where: { bookingId: booking.id }, select: { id: true, status: true } })
      if (offer?.status === 'PENDING') await resolveWaitlistOffer(db, offer.id, 'CANCELLED', now, userId)
      const changeRequests = await db.roomChangeRequest.findMany({ where: { bookingId: booking.id, status: { in: ['SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','CONFLICT_REVIEW'] } }, select: { id: true, status: true } })
      for (const request of changeRequests) {
        await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'CANCELLED', decisionReason: 'Original reservation was cancelled.' } })
        await db.roomChangeHistory.create({ data: { requestId: request.id, actorId: userId, from: request.status, to: 'CANCELLED', reason: 'Original reservation was cancelled.' } })
      }
      const swaps = await db.roomSwapRequest.findMany({ where: { status: { in: ['CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','CONFLICT_REVIEW'] }, OR: [{ initiatorBookingId: booking.id }, { recipientBookingId: booking.id }] }, select: { id: true, status: true } })
      for (const request of swaps) {
        await db.roomSwapRequest.update({ where: { id: request.id }, data: { status: 'CANCELLED', decisionReason: 'A participant reservation was cancelled.' } })
        await db.roomSwapHistory.create({ data: { requestId: request.id, actorId: userId, from: request.status, to: 'CANCELLED', reason: 'A participant reservation was cancelled.' } })
      }
      await offerNextPhaseWaitlist(db, booking.phaseId, now)
    }
  return db.studentBooking.findUniqueOrThrow({ where: { id: cancelled.id }, select: bookingSelect })
}

export async function joinWaitlist(db: Db, eventId: string, userId: string, now = businessNow()) {
  const { student, settings } = await bookingContext(db, eventId, userId, now)
  if (!settings.waitlist) throw problem('The waitlist is not enabled for this immersion.', 403)
  return db.bookingWaitlistEntry.upsert({ where: { eventId_studentId: { eventId, studentId: student.id } }, create: { eventId, studentId: student.id, category: category(student.accommodationCategory) }, update: { category: category(student.accommodationCategory), removedAt: null },
    select: { id: true, category: true, createdAt: true, removedAt: true } })
}

export async function joinPhaseWaitlist(db: Db, phaseId: string, userId: string, preferences?: { hostelId?: string; blockId?: string; floorId?: string; roomId?: string; roomCapacities?: number[]; allowAlternatives: boolean }, now = businessNow()) {
  const { phase, student, registration } = await phaseBookingAccess(db, phaseId, userId)
  if (registration?.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before joining the waitlist.', 403)
  if (!phaseWindowOpen(phase, now)) throw problem('The phase booking window is not open.', 409)
  const settings = policySettings((await db.bookingPolicy.findUnique({ where: { eventId: phase.eventId }, select: { settings: true } }))?.settings ?? null)
  if (!settings.waitlist) throw problem('The waitlist is not enabled for this immersion.', 403)
    if (preferences) await validateWaitlistPreference(db, phaseId, category(student.accommodationCategory), preferences)
  if (await db.studentBooking.count({ where: { phaseId, studentId: student.id, status: { in: ['HOLD','CONFIRMED'] } } })) throw problem('Cancel your active phase reservation before joining the waitlist.', 409)
    const existing = await db.bookingWaitlistEntry.findUnique({ where: { eventId_studentId: { eventId: phase.eventId, studentId: student.id } } })
    if (existing && !existing.removedAt && existing.status === 'OFFER_PENDING') throw problem('Respond to your active waitlist offer before changing your queue entry.', 409)
    const newQueuePosition = !!existing && (existing.removedAt != null || ['CANCELLED','CLOSED','INELIGIBLE','ALLOCATED'].includes(existing.status))
    const saved = await db.bookingWaitlistEntry.upsert({ where: { eventId_studentId: { eventId: phase.eventId, studentId: student.id } },
      create: { eventId: phase.eventId, phaseId, studentId: student.id, category: category(student.accommodationCategory), status: 'WAITING', preferences: preferences ? preferences as Prisma.InputJsonValue : Prisma.JsonNull },
      update: { phaseId, category: category(student.accommodationCategory), removedAt: null, status: 'WAITING', ...(newQueuePosition ? { createdAt: now } : {}), preferences: preferences ? preferences as Prisma.InputJsonValue : Prisma.JsonNull },
      select: { id: true, phaseId: true, category: true, createdAt: true, updatedAt: true, removedAt: true, status: true } })
    await db.waitlistEntryHistory.create({ data: { entryId: saved.id, actorId: userId, from: existing?.status ?? null, to: 'WAITING', reason: 'Student joined or re-entered the phase waitlist.' } })
    await db.notification.createMany({ data: [{ eventId: phase.eventId, userId, key: 'waitlist-joined:' + saved.id + ':' + saved.updatedAt.toISOString(),
      title: 'Accommodation waitlist updated', body: `You are on the ${phase.name} waitlist. Joining the waitlist does not guarantee a reservation.` }], skipDuplicates: true })
    await offerNextPhaseWaitlist(db, phaseId, now)
    return db.bookingWaitlistEntry.findUniqueOrThrow({ where: { id: saved.id }, select: { id: true, phaseId: true, category: true, createdAt: true, updatedAt: true, removedAt: true, status: true } })
}

export async function leavePhaseWaitlist(db: Db, phaseId: string, userId: string) {
  const { phase, student } = await phaseBookingAccess(db, phaseId, userId)
    const entry = await db.bookingWaitlistEntry.findFirst({ where: { eventId: phase.eventId, studentId: student.id, phaseId, removedAt: null } })
    if (!entry) return { count: 0 }
    if (entry.status === 'OFFER_PENDING') throw problem('Respond to the active offer before leaving the waitlist.', 409)
    const now = businessNow()
    const updated = await db.bookingWaitlistEntry.update({ where: { id: entry.id }, data: { removedAt: now, status: 'CANCELLED' } })
    await db.waitlistEntryHistory.create({ data: { entryId: entry.id, actorId: userId, from: entry.status, to: 'CANCELLED', reason: 'Student withdrew from the phase waitlist.' } })
    return { count: 1, status: updated.status }
}

export async function leaveWaitlist(db: Db, eventId: string, userId: string) {
  const { student } = await studentAccess(db, eventId, userId)
  return db.bookingWaitlistEntry.updateMany({ where: { eventId, studentId: student.id, removedAt: null }, data: { removedAt: businessNow() } })
}

export async function studentBookings(db: PrismaClient, eventId: string, userId: string) {
  const { student } = await studentAccess(db, eventId, userId)
  await db.studentBooking.updateMany({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { lte: businessNow() } }, data: { status: 'EXPIRED' } })
  return db.studentBooking.findMany({ where: { eventId, studentId: student.id }, select: {
    id: true, reference: true, status: true, startsAt: true, endsAt: true, holdExpiresAt: true, createdAt: true,
    bed: { select: { label: true, room: { select: { number: true, floor: { select: {
      label: true, hostel: { select: { name: true } }, block: { select: { name: true } },
    } } } } } },
    event: { select: { id: true, name: true, timezone: true, instructions: true } },
  }, orderBy: { createdAt: 'desc' } })
}

export async function allStudentBookings(db: PrismaClient, userId: string) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  await db.studentBooking.updateMany({ where: { studentId: student.id, status: 'HOLD', holdExpiresAt: { lte: businessNow() } }, data: { status: 'EXPIRED' } })
  return db.studentBooking.findMany({ where: { studentId: student.id }, select: {
    id: true, bedId: true, reference: true, status: true, startsAt: true, endsAt: true, holdExpiresAt: true, createdAt: true, cancelledAt: true,
    phase: { select: { id: true, name: true } },
    admission: { select: { checkedInAt: true, checkout: { select: { departureAt: true } } } },
    bed: { select: { label: true, room: { select: { number: true, floor: { select: {
      label: true, hostel: { select: { id: true, name: true } }, block: { select: { name: true } },
    } } } } } },
    event: { select: { id: true, name: true, timezone: true, instructions: true } },
  }, orderBy: { createdAt: 'desc' } })
}

export const bookingIdSchema = idInput
export function mapBookingConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2004') throw new ApiError(409, 'BOOKING_CONFLICT', 'That bed was claimed by another request. Refresh availability and choose another bed.')
  if (error instanceof Error && error.message.includes('StudentBooking_no_overlapping_')) throw new ApiError(409, 'BOOKING_CONFLICT', 'A conflicting bed claim was committed by another request. Refresh availability and try again.')
  throw error
}

