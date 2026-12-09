import { createHash, randomBytes } from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import type { Db } from '../inventory/core.js'
import { problem } from './model.js'
import { businessNow } from './business-clock.js'
import { category } from './release.js'
import { phaseInventoryPreview } from './phase-inventory.js'
import { assertHostelAccommodationCategory, requireAccommodationCategory } from './accommodation-eligibility.js'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const tokenValue = () => randomBytes(32).toString('base64url')
const activeStates = ['ELIGIBLE', 'MANUALLY_APPROVED'] as const
const dateConflict = (start: Date, end: Date) => ({ startsAt: { lt: end }, endsAt: { gt: start } })

async function eligibleStudent(db: Db | PrismaClient, phaseId: string, userId: string) {
  const record = await db.phaseEligibility.findFirst({ where: { phaseId, student: { userId }, state: { in: [...activeStates] },
    phase: { status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED', 'COMPLETED'] }, event: { managed: true, releasedAt: { not: null }, status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED', 'COMPLETED'] } } },
  }, include: { phase: { include: { event: true } }, student: { include: { batch: { select: { programmeId: true } }, phaseRegistrations: { where: { phaseId } } } } } })
  if (!record || record.student.verification !== 'VERIFIED' || record.student.academicStatus !== 'ACTIVE') throw problem('Room invitation is unavailable or your verified phase eligibility does not match.', 404)
  const registration = record.student.phaseRegistrations[0]
  if (registration?.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before joining a room.', 403)
  return record
}

function invitationSettings(raw: Prisma.JsonValue | null) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { enabled: value.roommateInvitationsEnabled !== false, maxPending: typeof value.maxPendingInvitations === 'number' ? Math.min(20, Math.max(1, value.maxPendingInvitations)) : 5,
    minutes: typeof value.invitationExpirationMinutes === 'number' ? Math.min(10080, Math.max(5, value.invitationExpirationMinutes)) : 60,
    crossProgramme: value.crossProgrammeRoommates === true, crossBatch: value.crossBatchRoommates !== false }
}

export async function createRoomInvitation(db: Db, inviterUserId: string, bookingId: string, input: { type: 'LINK'|'CODE'|'ROLL_NUMBER'; registrationNo?: string }) {
  const now = businessNow()
  const inviter = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: inviterUserId }, status: 'CONFIRMED', cancelledAt: null, phaseId: { not: null } }, include: {
    student: { select: { id: true, accommodationCategory: true, batchId: true, batch: { select: { programmeId: true } } } },
    bed: { select: { roomId: true, room: { select: { floor: { select: { hostelId: true } } } } } }, phase: { select: { id: true, eventId: true, accommodationStart: true, accommodationEnd: true } },
  } })
  if (!inviter?.phase) throw problem('Only your own confirmed phase reservation can be shared.', 403)
  const inviterCategory = requireAccommodationCategory(inviter.student.accommodationCategory)
  await assertHostelAccommodationCategory(db, inviter.bed.room.floor.hostelId, inviterCategory)
  const settings = invitationSettings((await db.bookingPolicy.findUnique({ where: { eventId: inviter.eventId }, select: { settings: true } }))?.settings ?? null)
  if (!settings.enabled) throw problem('Roommate invitations are disabled for this immersion.', 403)
  const pending = await db.roomInvitation.count({ where: { inviterBookingId: inviter.id, status: 'PENDING', expiresAt: { gt: now } } })
  if (pending >= settings.maxPending) throw problem('You have reached the pending invitation limit for this room.', 429)
  let intendedStudentId: string | undefined
  if (input.type === 'ROLL_NUMBER') {
    if (!input.registrationNo) throw problem('Enter the exact roll number for the invitation.', 400)
    const recipient = await db.studentProfile.findUnique({ where: { registrationNo: input.registrationNo.trim() }, select: { id: true, userId: true, batchId: true, accommodationCategory: true, verification: true, academicStatus: true, batch: { select: { programmeId: true } }, phaseEligibility: { where: { phaseId: inviter.phase.id }, select: { state: true } }, phaseRegistrations: { where: { phaseId: inviter.phase.id }, select: { attendance: true, accommodation: true } } } })
    if (!recipient || recipient.id === inviter.student.id || category(recipient.accommodationCategory) !== inviterCategory || recipient.verification !== 'VERIFIED' || recipient.academicStatus !== 'ACTIVE'
      || !recipient.phaseEligibility.some(row => activeStates.includes(row.state as typeof activeStates[number]))
      || recipient.phaseRegistrations[0]?.attendance !== 'ATTENDING' || !recipient.phaseRegistrations[0]?.accommodation
      || (!settings.crossProgramme && recipient.batch.programmeId !== inviter.student.batch.programmeId)
      || (!settings.crossBatch && recipient.batchId !== inviter.student.batchId)) throw problem('No compatible eligible student was found for that roll number.', 400)
    intendedStudentId = recipient.id
  }
  const token = tokenValue()
  const expiresAt = new Date(now.getTime() + settings.minutes * 60_000)
  const invitation = await db.roomInvitation.create({ data: { eventId: inviter.eventId, phaseId: inviter.phase.id, roomId: inviter.bed.roomId,
    inviterStudentId: inviter.student.id, inviterBookingId: inviter.id, intendedStudentId, type: input.type, tokenHash: hash(token), expiresAt } })
  await db.auditLog.create({ data: { actorId: inviterUserId, immersionId: inviter.eventId, targetType: 'ROOM_INVITATION', targetId: invitation.id, action: 'ROOM_INVITATION_CREATED' } })
  return { id: invitation.id, token, expiresAt, type: invitation.type }
}

async function invitationFor(db: PrismaClient, token: string, userId: string, now = businessNow()) {
  const invitation = await db.roomInvitation.findUnique({
    where: { tokenHash: hash(token) },
    include: {
      phase: { include: { event: { select: { id: true, name: true, timezone: true, policy: { select: { settings: true } } } } } },
      room: { include: { floor: { include: { hostel: true, block: true } }, beds: { where: { status: 'ACTIVE' }, select: { id: true, label: true } } } },
      inviter: { select: { id: true, batchId: true, accommodationCategory: true, user: { select: { name: true } }, batch: { select: { programmeId: true } } } },
      intendedStudent: { select: { id: true, batch: { select: { programmeId: true } } } },
      acceptedBy: { select: { id: true } },
      inviterBooking: { select: { status: true, cancelledAt: true, startsAt: true, endsAt: true } },
    },
  })
  if (!invitation || invitation.expiresAt <= now || !['PENDING','ACCEPTED'].includes(invitation.status) || invitation.inviterBooking.status !== 'CONFIRMED' || invitation.inviterBooking.cancelledAt) throw problem('This room invitation is expired, revoked or no longer active.', 404)
  await assertHostelAccommodationCategory(db, invitation.room.floor.hostelId, invitation.inviter.accommodationCategory)
  const record = await eligibleStudent(db, invitation.phaseId, userId)
  requireAccommodationCategory(record.student.accommodationCategory)
  if (record.student.id === invitation.inviterStudentId || category(record.student.accommodationCategory) !== category(invitation.inviter.accommodationCategory)
    || (invitation.intendedStudentId && invitation.intendedStudentId !== record.student.id)
    || (invitation.acceptedByStudentId && invitation.acceptedByStudentId !== record.student.id)) throw problem('This invitation is not available to your account or accommodation category.', 403)
  const settings = invitationSettings(invitation.phase.event.policy?.settings ?? null)
  if (!settings.crossProgramme && record.student.batch.programmeId !== invitation.inviter.batch.programmeId) throw problem('Cross-programme roommate invitations are disabled.', 403)
  if (!settings.crossBatch && record.student.batchId !== invitation.inviter.batchId) throw problem('Cross-batch roommate invitations are disabled.', 403)
  const active = await db.studentBooking.count({ where: { eventId: invitation.eventId, studentId: record.student.id, status: { in: ['HOLD','CONFIRMED'] } } })
  if (active) throw problem('You already have an active reservation or hold for this immersion.', 409)
  const beds = await db.phaseBedAllocation.findMany({ where: { phaseId: invitation.phaseId, active: true, pool: 'GENERAL', category: category(record.student.accommodationCategory), bed: { roomId: invitation.roomId, status: 'ACTIVE', room: { floor: { hostel: { audience: { equals: record.student.accommodationCategory, mode: 'insensitive' } } } } } }, select: { bedId: true } })
  const candidateIds = beds.map(bed => bed.bedId)
  const operational = candidateIds.length ? await db.$queryRaw<Array<{ id: string; conflicted: boolean }>>`
    SELECT op.id,op.conflicted FROM "ImmersionAllocationOperational" op JOIN "PhaseBedAllocation" a ON a.id=op.id
    WHERE a."phaseId"=${invitation.phaseId} AND a."bedId" IN (${Prisma.join(candidateIds)})
  ` : []
  const conflicts = new Set(operational.filter(row => row.conflicted).map(row => row.id))
  const allocations = candidateIds.length ? await db.phaseBedAllocation.findMany({ where: { phaseId: invitation.phaseId, bedId: { in: candidateIds }, active: true, pool: 'GENERAL', category: category(record.student.accommodationCategory) }, select: { id: true, bedId: true } }) : []
  const nowBookings = candidateIds.length ? await db.studentBooking.findMany({ where: { bedId: { in: candidateIds }, ...dateConflict(invitation.phase.accommodationStart, invitation.phase.accommodationEnd), OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] }, select: { bedId: true } }) : []
  const unavailable = new Set(nowBookings.map(row => row.bedId))
  const available = allocations.filter(allocation => !conflicts.has(allocation.id) && !unavailable.has(allocation.bedId)).map(allocation => allocation.bedId)
  const sameFloorAlternatives = await db.phaseBedAllocation.findMany({ where: { phaseId: invitation.phaseId, active: true, pool: 'GENERAL', category: category(record.student.accommodationCategory), bed: { status: 'ACTIVE', room: { floorId: invitation.room.floorId, id: { not: invitation.roomId } } } }, select: { bedId: true, bed: { select: { label: true, room: { select: { id: true, number: true, capacity: true, floor: { select: { label: true, block: { select: { name: true } }, hostel: { select: { id: true, name: true } } } } } } } } } })
  const alternativePreview = sameFloorAlternatives.length ? await phaseInventoryPreview(db, invitation.phaseId, { beds: sameFloorAlternatives.map(item => ({ bedId: item.bedId, pool: 'GENERAL', category: category(record.student.accommodationCategory) })) }) : null
  const alternativeConflicts = new Set(alternativePreview?.beds.filter(item => !item.valid).map(item => item.bedId) ?? [])
  const alternativeBookings = sameFloorAlternatives.length ? await db.studentBooking.findMany({ where: { bedId: { in: sameFloorAlternatives.map(item => item.bedId) }, ...dateConflict(invitation.phase.accommodationStart, invitation.phase.accommodationEnd), OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] }, select: { bedId: true } }) : []
  const alternativeUnavailable = new Set(alternativeBookings.map(item => item.bedId))
  const validAlternatives = sameFloorAlternatives.filter(item => !alternativeConflicts.has(item.bedId) && !alternativeUnavailable.has(item.bedId))
  return { invitation, studentId: record.student.id, availableBedIds: available, sameFloorAlternatives: validAlternatives, now }
}

export async function previewRoomInvitation(db: PrismaClient, token: string, userId: string) {
  const { invitation, availableBedIds, sameFloorAlternatives } = await invitationFor(db, token, userId)
  return { invitation: { id: invitation.id, phaseId: invitation.phaseId, eventName: invitation.phase.event.name, phaseName: invitation.phase.name,
    startsAt: invitation.phase.accommodationStart, endsAt: invitation.phase.accommodationEnd, roomId: invitation.roomId, hostel: invitation.room.floor.hostel.name,
    block: invitation.room.floor.block?.name ?? null, floor: invitation.room.floor.label, roomNumber: invitation.room.number,
    roomCapacity: invitation.room.capacity, status: invitation.status, expiresAt: invitation.expiresAt },
    availableBeds: invitation.room.beds.filter(bed => availableBedIds.includes(bed.id)), sameFloorAlternatives: sameFloorAlternatives.map(row => ({ ...row.bed.room, bedId: row.bedId, bedLabel: row.bed.label })) }
}

export async function acceptRoomInvitation(db: Db, token: string, userId: string) {
  const { invitation, studentId } = await invitationFor(db as PrismaClient, token, userId)
  const result = await db.roomInvitation.updateMany({ where: { id: invitation.id, status: 'PENDING', acceptedByStudentId: null, expiresAt: { gt: businessNow() } }, data: { status: 'ACCEPTED', acceptedByStudentId: studentId, acceptedAt: businessNow() } })
  if (!result.count && invitation.acceptedByStudentId !== studentId) throw problem('Another eligible student has already accepted this invitation.', 409)
  await db.auditLog.create({ data: { actorId: userId, immersionId: invitation.eventId, targetType: 'ROOM_INVITATION', targetId: invitation.id, action: 'ROOM_INVITATION_ACCEPTED' } })
  return previewRoomInvitation(db as PrismaClient, token, userId)
}

export async function revokeRoomInvitation(db: Db, invitationId: string, userId: string) {
  const invitation = await db.roomInvitation.findFirst({ where: { id: invitationId, inviter: { userId } } })
  if (!invitation || !['PENDING','ACCEPTED'].includes(invitation.status)) throw problem('Active room invitation not found.', 404)
  await db.roomInvitation.update({ where: { id: invitation.id }, data: { status: 'REVOKED', revokedAt: businessNow() } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: invitation.eventId, targetType: 'ROOM_INVITATION', targetId: invitation.id, action: 'ROOM_INVITATION_REVOKED' } })
  return { id: invitation.id, status: 'REVOKED' }
}

export async function listRoomCoordination(db: PrismaClient, userId: string) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const now = businessNow()
  await db.roomInvitation.updateMany({ where: { OR: [{ inviterStudentId: student.id }, { intendedStudentId: student.id }, { acceptedByStudentId: student.id }], status: { in: ['PENDING','ACCEPTED'] }, expiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  const [bookings, sent, received] = await Promise.all([
    db.studentBooking.findMany({ where: { studentId: student.id, status: 'CONFIRMED', phaseId: { not: null } }, orderBy: { startsAt: 'asc' }, select: { id: true, reference: true, startsAt: true, endsAt: true, phaseId: true, bed: { select: { label: true, room: { select: { id: true, number: true, capacity: true, floor: { select: { label: true, hostel: { select: { name: true } }, block: { select: { name: true } } } } } } } } } }),
    db.roomInvitation.findMany({
      where: { inviterStudentId: student.id, status: { in: ['PENDING','ACCEPTED','EXPIRED'] } }, orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, status: true, expiresAt: true, intendedStudent: { select: { user: { select: { name: true } } } }, acceptedBy: { select: { user: { select: { name: true } } } }, room: { select: { number: true, floor: { select: { hostel: { select: { name: true } } } } } } },
    }),
    db.roomInvitation.findMany({
      where: { OR: [{ intendedStudentId: student.id }, { acceptedByStudentId: student.id }], status: { in: ['PENDING','ACCEPTED','EXPIRED'] } }, orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, status: true, expiresAt: true, phaseId: true, room: { select: { number: true, floor: { select: { hostel: { select: { name: true } } } } } }, inviter: { select: { user: { select: { name: true } } } } },
    }),
  ])
  const roomIds = [...new Set(bookings.map(item => item.bed.room.id))]
  const phaseIds = [...new Set(bookings.flatMap(item => item.phaseId ? [item.phaseId] : []))]
  const occupancy = roomIds.length && phaseIds.length ? await db.$queryRaw<Array<{ roomId: string; phaseId: string; occupied: number }>>`
    SELECT b."roomId", sb."phaseId", count(DISTINCT sb."bedId")::int AS occupied
    FROM "StudentBooking" sb JOIN "Bed" b ON b.id=sb."bedId"
    WHERE b."roomId" IN (${Prisma.join(roomIds)}) AND sb."phaseId" IN (${Prisma.join(phaseIds)})
      AND (sb.status='CONFIRMED' OR (sb.status='HOLD' AND sb."holdExpiresAt">${now}))
    GROUP BY b."roomId", sb."phaseId"
  ` : []
  const counts = new Map(occupancy.map(item => [item.phaseId + ':' + item.roomId, item.occupied]))
  return { bookings: bookings.map(item => { const occupied = counts.get(item.phaseId + ':' + item.bed.room.id) ?? 0; return { ...item, confirmedOccupancy: occupied, remainingBeds: Math.max(0, item.bed.room.capacity - occupied) } }), sent, received }
}
