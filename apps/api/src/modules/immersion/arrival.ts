import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { states } from '../inventory/core.js'
import { problem } from './model.js'
import { businessNow } from './business-clock.js'
import { assertBedAccommodationCategory, normalizeAccommodationCategory } from './accommodation-eligibility.js'

export const passTokenHash = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex')
export const digitalPassToken = (passId: string, version: number) => {
  const secret = process.env.ACCESS_TOKEN_SECRET
  if (!secret || secret.length < 32) throw new Error('Digital pass signing is not configured.')
  const signature = createHmac('sha256', secret).update(`campussync.digital-pass.v1:${passId}:${version}`).digest('base64url')
  return `${passId}.${version}.${signature}`
}
const bookingInclude = {
  student: { include: { user: { select: { name: true } }, batch: { include: { programme: true } }, semester: true } },
  event: true,
  phase: true,
  bed: { include: { room: { include: { floor: { include: { block: true, hostel: true } } } } } },
} as const
type PassBooking = Prisma.StudentBookingGetPayload<{ include: typeof bookingInclude }>

export const passIdSchema = z.string().trim().min(1).max(80)
export const issuePassInput = z.object({ bookingId: passIdSchema, reissue: z.literal(true).optional() }).strict()
export const reserveSlotInput = z.object({ bookingId: passIdSchema, slotId: passIdSchema }).strict()
export const delayInput = z.object({ arrival: z.string().datetime({ offset: true }), message: z.string().trim().max(600).default(''), assistanceRequested: z.boolean().default(false) }).strict()
export const counterInput = z.object({ code: z.string().trim().min(1).max(40), name: z.string().trim().min(1).max(100), hostelId: passIdSchema.nullable().optional(),
  phaseId: passIdSchema.nullable().optional(), location: z.string().trim().max(240).nullable().optional(), status: z.enum(['ACTIVE','PAUSED','CLOSED','TEMPORARILY_UNAVAILABLE']).default('ACTIVE'),
  opensAt: z.string().max(8).nullable().optional(), closesAt: z.string().max(8).nullable().optional(), capacityPerHour: z.number().int().min(1).max(500).default(12), instructions: z.string().trim().max(1500).default('') }).strict()
export const slotInput = z.object({ phaseId: passIdSchema, hostelId: passIdSchema.nullable().optional(), counterId: passIdSchema.nullable().optional(),
  startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }), capacity: z.number().int().min(1).max(1000),
  category: z.string().trim().max(80).nullable().optional(), notes: z.string().trim().max(1000).nullable().optional() }).strict().superRefine((value, ctx) => {
  if (new Date(value.startsAt) >= new Date(value.endsAt)) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Slot end must follow its start.' })
})
export const readinessInput = z.object({ counterId: passIdSchema, phaseId: passIdSchema, bedId: passIdSchema.optional(), roomId: passIdSchema.optional(), status: z.enum(['READY','NOT_READY','BLOCKED']), reason: z.string().trim().min(3).max(500) }).strict()
  .refine(value => (!!value.bedId !== !!value.roomId), { message: 'Choose exactly one room or bed.' })
export const keyIssueInput = z.object({ bookingId: passIdSchema, keyAssetId: passIdSchema, admissionId: passIdSchema, acknowledged: z.literal(true), idempotencyKey: z.string().uuid(), notes: z.string().trim().max(500).default('') }).strict()
export const checkInInput = z.object({ counterId: passIdSchema, token: z.string().min(30).max(100).optional(), bookingReference: z.string().trim().min(8).max(32).optional(),
  identityConfirmed: z.literal(true), verificationMethod: z.enum(['QR','MANUAL']), idempotencyKey: z.string().uuid() }).strict().refine(value => value.token || value.bookingReference,
  { message: 'Provide a pass QR token or booking reference.' })

export async function issueDigitalPass(db: Db, studentUserId: string, bookingId: string, options: { reissue?: boolean } = {}) {
  const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: studentUserId } }, include: bookingInclude })
  if (!booking || booking.status !== 'CONFIRMED' || booking.cancelledAt) throw problem('A confirmed reservation is required before issuing a pass.', 404)
  await assertBedAccommodationCategory(db, booking.bedId, booking.student.accommodationCategory)
  if (!booking.phase || ['CANCELLED','ARCHIVED','COMPLETED'].includes(booking.phase.status)) throw problem('This reservation is not linked to an active phase and cannot receive a digital pass.', 409)
  if (booking.phase.accommodationStart.getTime() !== booking.startsAt.getTime() || booking.phase.accommodationEnd.getTime() !== booking.endsAt.getTime()) {
    throw problem('Reservation dates no longer match the assigned phase. Contact the immersion office.', 409)
  }
  const now = businessNow()
  if (now >= booking.endsAt) throw problem('This accommodation period has ended.', 409)
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bookingId}, 6119047))::text AS locked`
  const current = await db.digitalAllotmentPass.findFirst({ where: { bookingId, status: { in: ['ISSUED','ACTIVE'] } }, orderBy: { version: 'desc' } })
  if (current && !options.reissue) {
    const token = digitalPassToken(current.id, current.version)
    if (passTokenHash(token) === current.tokenHash && (!current.expiresAt || current.expiresAt > businessNow())) {
      return digitalPassResponse(booking, current, token)
    }
    // Old opaque tokens were stored only as hashes and cannot be reconstructed. Keep the
    // still-valid pass active; only an explicit student reissue may replace it.
    return digitalPassResponse(booking, current, null)
  }
  if (current) await db.digitalAllotmentPass.updateMany({
    where: { bookingId, status: { in: ['ISSUED','ACTIVE'] } },
    data: { status: 'SUPERSEDED', reason: options.reissue ? 'Explicitly reissued by the student' : 'Replaced by a newly issued pass' },
  })
  const currentVersion = await db.digitalAllotmentPass.aggregate({ where: { bookingId }, _max: { version: true } })
  const version = (currentVersion._max.version ?? 0) + 1
  const id = randomUUID()
  const token = digitalPassToken(id, version)
  const pass = await db.digitalAllotmentPass.create({ data: { id, bookingId, version, tokenHash: passTokenHash(token), status: 'ACTIVE', expiresAt: booking.endsAt } })
  const response = await digitalPassResponse(booking, pass, token)
  await db.auditLog.create({ data: { actorId: studentUserId, immersionId: booking.eventId, targetType: 'DIGITAL_PASS', targetId: pass.id,
    action: 'DIGITAL_PASS_ISSUED', detail: { bookingId, version, reissued: !!options.reissue } } })
  return response
}

async function digitalPassResponse(booking: PassBooking, pass: { id: string; version: number; status: string; issuedAt: Date; expiresAt: Date | null }, token: string | null) {
  const { student, event, phase, bed } = booking
  if (!phase) throw problem('This reservation is not linked to a phase and cannot produce a digital pass.', 409)
  const { room } = bed
  const { floor } = room
  let qrDataUrl: string | null = null
  let qrSvg: string | null = null
  if (token) {
    const payload = JSON.stringify({ v: 1, t: token })
    qrDataUrl = await QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width: 320 })
    qrSvg = await QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, width: 320, color: { dark: '#14234B', light: '#FFFFFF' } })
  }
  const passData = {
    id: pass.id, instituteId: floor.hostel.instituteId, reference: booking.reference, version: pass.version, status: pass.status, issuedAt: pass.issuedAt.toISOString(), expiresAt: pass.expiresAt?.toISOString() ?? null,
    student: { name: student.user.name, rollNumber: student.registrationNo, programme: student.batch.programme.name,
      specialization: student.specializationCode, semester: student.semester?.name ?? null },
    immersion: { name: event.name, timezone: event.timezone }, phase: { name: phase.name, number: phase.number,
      startsAt: phase.accommodationStart.toISOString(), endsAt: phase.accommodationEnd.toISOString() },
    accommodation: { hostel: floor.hostel.name, block: floor.block?.name ?? null, floor: floor.label, room: room.number, bed: bed.label },
    instructions: phase.instructions || event.instructions,
    qrDataUrl,
    qrSvg,
    requiresReissue: !token,
  }
  return passData
}

export async function passMetadata(db: Db | PrismaClient, studentUserId: string, bookingId: string) {
  const pass = await db.digitalAllotmentPass.findFirst({ where: { bookingId, booking: { student: { userId: studentUserId } } },
    orderBy: { version: 'desc' }, include: { booking: { include: bookingInclude } } })
  if (!pass) return null
  const { booking, ...metadata } = pass
  const token = digitalPassToken(pass.id, pass.version)
  const recoverable = pass.status === 'ACTIVE' && booking.status === 'CONFIRMED' && !booking.cancelledAt
    && (!pass.expiresAt || pass.expiresAt > businessNow()) && passTokenHash(token) === pass.tokenHash && !!booking.phase
  if (!recoverable) return { ...metadata, instituteId: booking.bed.room.floor.hostel.instituteId, qrDataUrl: null, qrSvg: null, requiresReissue: pass.status === 'ACTIVE' }
  return digitalPassResponse(booking, pass, token)
}

export async function revokeBookingPasses(db: Db, bookingId: string, reason: string, now = businessNow()) {
  return db.digitalAllotmentPass.updateMany({ where: { bookingId, status: { in: ['ISSUED','ACTIVE'] } }, data: { status: 'REVOKED', revokedAt: now, reason } })
}

export async function verifyPassToken(db: Db | PrismaClient, rawToken: string, now = businessNow()) {
  if (!/^[A-Za-z0-9_-]{1,40}\.\d{1,8}\.[A-Za-z0-9_-]{43}$/.test(rawToken) && !/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) throw problem('Pass QR is not recognized.', 404)
  const pass = await db.digitalAllotmentPass.findUnique({ where: { tokenHash: passTokenHash(rawToken) }, include: { booking: { include: bookingInclude } } })
  if (!pass || pass.status !== 'ACTIVE' || (pass.expiresAt && pass.expiresAt <= now)) throw problem('This pass is invalid, expired or has been replaced.', 409)
  const booking = pass.booking
  if (booking.status !== 'CONFIRMED' || booking.cancelledAt || !booking.phase || ['CANCELLED','ARCHIVED','COMPLETED'].includes(booking.phase.status)) throw problem('The reservation is no longer valid.', 409)
  const studentCategory = normalizeAccommodationCategory(booking.student.accommodationCategory)
  const hostelCategory = normalizeAccommodationCategory(booking.bed.room.floor.hostel.audience)
  if (!studentCategory || !hostelCategory || studentCategory !== hostelCategory) throw problem('Assistance required: this pass is linked to an unclassified or incompatible hostel assignment. Admission was not confirmed; contact accommodation administration.', 409)
  return { pass, booking }
}

export async function authorizedCounter(db: Db | PrismaClient, userId: string, counterId: string, permission: 'canVerify'|'canCheckIn'|'canIssueKeys'|'canConfirmReadiness') {
  const staff = await db.staffProfile.findUnique({ where: { userId }, select: { id: true, hostelId: true } })
  if (!staff) throw problem('Staff profile not found.', 403)
  const assignment = await db.counterStaffAssignment.findUnique({ where: { counterId_staffId: { counterId, staffId: staff.id } }, include: { counter: true } })
  if (!assignment || assignment.counter.status !== 'ACTIVE' || !assignment[permission]) throw problem('You are not authorized to operate this counter.', 403)
  if (assignment.counter.hostelId && staff.hostelId !== assignment.counter.hostelId) throw problem('This counter is outside your assigned hostel.', 403)
  return { staff, assignment }
}

export async function createPdf(pass: Awaited<ReturnType<typeof issueDigitalPass>>) {
  if (!pass.qrDataUrl) throw problem('This older pass cannot be rendered. Explicitly reissue the pass before downloading a new PDF.', 409)
  const qr = Buffer.from(pass.qrDataUrl.slice(pass.qrDataUrl.indexOf(',') + 1), 'base64')
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({ size: 'A5', margin: 28, info: { Title: 'CampusSync Hostel Allotment Pass', Author: 'CampusSync prototype' } })
    const chunks: Buffer[] = []
    document.on('data', chunk => chunks.push(Buffer.from(chunk)))
    document.on('end', () => resolve(Buffer.concat(chunks)))
    document.on('error', reject)
    const blue = '#1D4ED8'
    document.fontSize(10).fillColor(blue).text('CAMPUSSYNC · HOSTEL ALLOTMENT PASS')
    document.moveDown(0.4).fontSize(19).fillColor('#0F172A').text(pass.immersion.name)
    document.fontSize(12).fillColor('#334155').text(`${pass.phase.name} · ${new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:pass.immersion.timezone}).format(new Date(pass.phase.startsAt))} – ${new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:pass.immersion.timezone}).format(new Date(pass.phase.endsAt))}`)
    document.moveDown().fontSize(11).fillColor('#0F172A').text(pass.student.name, { continued: true }).fontSize(9).fillColor('#64748B').text(`   Roll ${pass.student.rollNumber}`)
    document.moveDown(0.4).fontSize(10).fillColor('#334155').text(`${pass.student.programme}${pass.student.specialization ? ' · '+pass.student.specialization : ''}${pass.student.semester ? ' · '+pass.student.semester : ''}`)
    document.moveDown().fontSize(12).fillColor('#0F172A').text(`${pass.accommodation.hostel}${pass.accommodation.block ? ' · '+pass.accommodation.block : ''} · ${pass.accommodation.floor}`)
    document.fontSize(11).text(`Room ${pass.accommodation.room} · Bed ${pass.accommodation.bed}`)
    document.moveDown(0.3).fontSize(9).fillColor('#475569').text(`Reservation reference: ${pass.reference ?? '—'}   Pass version: ${pass.version}`)
    document.moveDown(0.5).fontSize(9).text(pass.instructions.slice(0,700))
    document.image(qr, 260, 170, { width: 132 })
    document.fontSize(8).fillColor('#64748B').text('Staff must verify the current reservation and the student’s identity. Possession of this QR alone does not authorize entry.', 28, 470, { width: 365 })
    document.end()
  })
}

export async function reserveArrivalSlot(db: Db, userId: string, raw: unknown) {
  const input = reserveSlotInput.parse(raw)
  const booking = await db.studentBooking.findFirst({ where: { id: input.bookingId, student: { userId }, status: 'CONFIRMED' }, include: { student: { select: { accommodationCategory: true } }, phase: true, bed: { include: { room: { include: { floor: true } } } } } })
  if (!booking?.phase || !booking.phaseId) throw problem('A confirmed phase reservation is required.', 404)
  await assertBedAccommodationCategory(db, booking.bedId, booking.student.accommodationCategory)
  if (booking.phase.arrivalSchedulingDeadline && businessNow() >= booking.phase.arrivalSchedulingDeadline) throw problem('The arrival slot selection deadline has passed. Request assistance to make an exception.',409)
  const slot = await db.arrivalSlot.findFirst({ where: { id: input.slotId, phaseId: booking.phaseId, status: 'ACTIVE',
    AND: [{ OR: [{ hostelId: booking.bed.room.floor.hostelId }, { hostelId: null }] }, { OR: [{ category: null }, { category: booking.student.accommodationCategory }] }],
    startsAt: { gte: booking.phase.accommodationStart }, endsAt: { lte: booking.phase.accommodationEnd } } })
  if (!slot || (slot.counterId && (await db.checkInCounter.findUnique({ where: { id: slot.counterId }, select: { status: true } }))?.status !== 'ACTIVE')) throw problem('That arrival slot is unavailable for your reservation.', 409)
  await db.$executeRaw`SELECT id FROM "ArrivalSlot" WHERE id=${slot.id} FOR UPDATE`
  const current = await db.arrivalSlotReservation.findFirst({ where: { bookingId: booking.id, cancelledAt: null } })
  const occupied = await db.arrivalSlotReservation.count({ where: { slotId: slot.id, cancelledAt: null, bookingId: { not: booking.id } } })
  if (occupied >= slot.capacity) throw problem('That arrival slot is full. Choose another time.', 409)
  if (current?.slotId === slot.id) return current
  if (current) await db.arrivalSlotReservation.update({ where: { id: current.id }, data: { cancelledAt: businessNow() } })
  const reservation = await db.arrivalSlotReservation.create({ data: { bookingId: booking.id, slotId: slot.id } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: booking.eventId, targetType: 'ARRIVAL_SLOT_RESERVATION', targetId: reservation.id,
    action: current ? 'ARRIVAL_SLOT_RESCHEDULED' : 'ARRIVAL_SLOT_RESERVED', detail: { slotId: slot.id } } })
  return reservation
}

export async function reportArrivalDelay(db: Db, userId: string, bookingId: string, raw: unknown) {
  const input = delayInput.parse(raw)
  const reservation = await db.arrivalSlotReservation.findFirst({ where: { bookingId, cancelledAt: null, booking: { student: { userId }, status: 'CONFIRMED' } }, include: { booking: true } })
  if (!reservation) throw problem('An active arrival slot is required to report a delay.', 404)
  const estimated = new Date(input.arrival)
  if (estimated < businessNow() || estimated > reservation.booking.endsAt) throw problem('Estimated arrival must be in the future and within the accommodation period.',400)
  const result = await db.arrivalDelay.upsert({ where: { slotReservationId: reservation.id },
    create: { slotReservationId: reservation.id, estimatedArrival: new Date(input.arrival), message: input.message, assistanceRequested: input.assistanceRequested },
    update: { estimatedArrival: new Date(input.arrival), message: input.message, assistanceRequested: input.assistanceRequested, reviewedAt: null, reviewedById: null } })
  if (input.assistanceRequested) {
    const booking = await db.studentBooking.findUniqueOrThrow({ where: { id: reservation.bookingId }, select: { studentId: true, phaseId: true, bed: { select: { room: { select: { floor: { select: { hostelId: true } } } } } } } })
    const existingCase = await db.assistanceCase.findFirst({ where: { bookingId: reservation.bookingId, category: 'ARRIVAL_DELAY', status: { in: ['OPEN','IN_PROGRESS','ESCALATED'] } } })
    if (!existingCase) await db.assistanceCase.create({ data: { caseNumber: 'CS-' + randomBytes(6).toString('hex').toUpperCase(), studentId: booking.studentId,
      bookingId: reservation.bookingId, phaseId: booking.phaseId, hostelId: booking.bed.room.floor.hostelId,
      category: 'ARRIVAL_DELAY', priority: 2, summary: 'Student requested late arrival assistance.', notes: input.message } })
  }
  return result
}

export async function phaseCounters(db: PrismaClient, phaseId: string) {
  return db.checkInCounter.findMany({ where: { phaseId, status: 'ACTIVE' }, orderBy: [{ hostelId: 'asc' }, { name: 'asc' }] })
}

export async function checkInReservation(db: Db, staffUserId: string, raw: unknown, now = businessNow()) {
  const input = checkInInput.parse(raw)
  const { staff, assignment } = await authorizedCounter(db, staffUserId, input.counterId, 'canCheckIn')
  const counter = assignment.counter
  let pass: Awaited<ReturnType<typeof verifyPassToken>>['pass'] | null = null
  let booking: Awaited<ReturnType<typeof verifyPassToken>>['booking'] | null = null
  if (input.token) {
    const verification = await verifyPassToken(db, input.token, now)
    pass = verification.pass
    booking = verification.booking
  }
  if (!booking && input.bookingReference) {
    booking = await db.studentBooking.findFirst({ where: { reference: input.bookingReference }, include: bookingInclude })
  }
  if (!booking || booking.status !== 'CONFIRMED' || booking.cancelledAt || !booking.phaseId || !booking.phase) throw problem('No current confirmed phase reservation matches this pass or reference.', 404)
  if (!counter.phaseId || counter.phaseId !== booking.phaseId) throw problem('This counter is not assigned to the reservation’s phase.', 403)
  const bed = booking.bed
  const hostel = bed.room.floor.hostel
  const studentCategory = normalizeAccommodationCategory(booking.student.accommodationCategory)
  const hostelCategory = normalizeAccommodationCategory(hostel.audience)
  if (!studentCategory || !hostelCategory || studentCategory !== hostelCategory) throw problem('Assistance required: this reservation has an unclassified or incompatible hostel assignment. Physical admission was not changed; route this case to accommodation administration.', 409)
  if (counter.hostelId && counter.hostelId !== hostel.id) throw problem('This reservation belongs to another hostel.', 403)
  if (staff.hostelId && staff.hostelId !== hostel.id) throw problem('This reservation is outside your assigned hostel.', 403)
  if (booking.startsAt > now || booking.endsAt <= now) throw problem('The accommodation period is not active. Future passes cannot authorize early admission.', 409)
  const phase = booking.phase
  if (!phase.checkInOpen || !phase.checkInClose || now < phase.checkInOpen || now >= phase.checkInClose) throw problem('Check-in is outside the configured phase window.', 409)
  if (phase.status === 'CANCELLED' || phase.status === 'ARCHIVED' || phase.status === 'COMPLETED') throw problem('This phase is closed to check-in.', 409)
  const eligibility = await db.phaseEligibility.findUnique({ where: { phaseId_studentId: { phaseId: phase.id, studentId: booking.studentId } }, select: { state: true } })
  if (!eligibility || !['ELIGIBLE','MANUALLY_APPROVED'].includes(eligibility.state)) throw problem('The student is not currently eligible for this phase.', 403)
  const inventoryState = (await states(db, 'BED', [booking.bedId])).get(booking.bedId)
  if (inventoryState !== 'ACTIVE') throw problem('The assigned bed is not operational.', 409)
  const bedReadiness = await db.roomReadiness.findFirst({ where: { phaseId: phase.id, bedId: booking.bedId }, orderBy: { confirmedAt: 'desc' } })
  const readiness = bedReadiness ?? await db.roomReadiness.findFirst({ where: { phaseId: phase.id, roomId: bed.roomId }, orderBy: { confirmedAt: 'desc' } })
  if (!readiness || readiness.status !== 'READY') throw problem('The assigned bed or room has no current authorized ready approval. Request hostel assistance.', 409)
  const maintenance = await db.$queryRaw<Array<{ restricted: boolean }>>`
    SELECT EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."cancelledAt" IS NULL
      AND m."startsAt" < (${booking.endsAt.toISOString()}::timestamptz AT TIME ZONE 'UTC')
      AND (m."endsAt" IS NULL OR m."endsAt" > (${booking.startsAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'))
      AND ((m.kind='HOSTEL' AND m."targetId"=${hostel.id})
        OR (m.kind='BLOCK' AND m."targetId"=${bed.room.floor.blockId ?? ''})
        OR (m.kind='FLOOR' AND m."targetId"=${bed.room.floorId})
        OR (m.kind='ROOM' AND m."targetId"=${bed.roomId}) OR (m.kind='BED' AND m."targetId"=${bed.id}))) AS restricted
  `
  if (maintenance[0]?.restricted) throw problem('A maintenance restriction prevents admission to this bed.', 409)
  const prior = await db.physicalAdmission.findUnique({ where: { bookingId: booking.id } })
  if (prior?.state === 'CHECKED_IN') return prior
  const replay = await db.physicalAdmission.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
  if (replay) {
    if (replay.bookingId !== booking.id) throw problem('This check-in request key has already been used for another reservation.', 409)
    return replay
  }
  if (input.verificationMethod === 'QR' && !pass) throw problem('A current pass is required for QR verification.', 400)
  const arrival = await db.physicalAdmission.create({ data: { bookingId: booking.id, bedId: booking.bedId, passId: pass?.id ?? null,
    counterId: counter.id, staffId: staff.id, state: 'CHECKED_IN', verificationMethod: input.verificationMethod,
    verificationOutcome: 'VERIFIED', verifiedAt: now, checkedInAt: now, actualArrival: now, idempotencyKey: input.idempotencyKey,
    notes: input.verificationMethod === 'MANUAL' ? 'Identity checked by authorized staff against the synthetic institute profile.' : null } })
  await db.auditLog.create({ data: { actorId: staffUserId, immersionId: booking.eventId, targetType: 'PHYSICAL_ADMISSION', targetId: arrival.id,
    action: 'STUDENT_CHECKED_IN', detail: { phaseId: booking.phaseId, hostelId: hostel.id, counterId: counter.id, verificationMethod: input.verificationMethod } } })
  await db.notification.createMany({ data: [{ eventId: booking.eventId, userId: booking.student.userId, key: 'checked-in:' + booking.id,
    title: 'Hostel check-in complete', body: `You have checked in at ${hostel.name}.` }], skipDuplicates: true })
  return arrival
}
