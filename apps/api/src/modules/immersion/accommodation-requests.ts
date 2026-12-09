import { createHash, randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { problem, text } from './model.js'
import { category } from './release.js'
import { phaseInventoryPreview } from './phase-inventory.js'
import { assertBedAccommodationCategory } from './accommodation-eligibility.js'
import { businessNow } from './business-clock.js'
import { issueDigitalPass, revokeBookingPasses } from './arrival.js'
import { offerNextPhaseWaitlist } from './waitlist.js'

const activeChangeStatuses = ['SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','CONFLICT_REVIEW'] as const
const activeSwapStatuses = ['CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','CONFLICT_REVIEW'] as const
const bookingDetails = { phase: { include: { event: { select: { name: true, timezone: true } } } }, student: { select: { id: true, userId: true, registrationNo: true, accommodationCategory: true, verification: true, academicStatus: true, user: { select: { name: true } }, phaseEligibility: { select: { phaseId: true, state: true } } } }, bed: { select: { id: true, label: true, room: { select: { id: true, number: true, capacity: true, floor: { select: { id: true, label: true, block: { select: { name: true } }, hostel: { select: { id: true, name: true } } } } } } } }, admission: { select: { checkedInAt: true, checkout: { select: { departureAt: true } } } } } as const

const activeAdmission = (booking: { admission: { checkedInAt: Date | null; checkout: { departureAt: Date } | null } | null }) => !!booking.admission?.checkedInAt && !booking.admission.checkout?.departureAt

async function requireEditableBooking(db: Db, userId: string, bookingId: string) {
  const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId }, status: 'CONFIRMED', phaseId: { not: null } }, include: bookingDetails })
  if (!booking || !booking.phase) throw problem('An active confirmed phase reservation is required.', 404)
  if (activeAdmission(booking)) throw problem('Room changes after check-in require an authorized physical relocation workflow. Contact hostel staff; this self-service change is not available.', 409)
  if (booking.phase.status === 'CANCELLED' || booking.phase.status === 'ARCHIVED' || booking.phase.status === 'COMPLETED') throw problem('This phase no longer accepts accommodation changes.', 409)
  if (booking.student.verification !== 'VERIFIED' || booking.student.academicStatus !== 'ACTIVE'
    || !booking.student.phaseEligibility.some(row => row.phaseId === booking.phaseId && ['ELIGIBLE','MANUALLY_APPROVED'].includes(row.state))) {
    throw problem('The reservation no longer passes the student eligibility checks.', 403)
  }
  return booking
}

async function conflictingChangeOrSwap(db: Db, bookingId: string, exceptSwapId?: string) {
  const [changes, swaps] = await Promise.all([
    db.roomChangeRequest.count({ where: { bookingId, status: { in: [...activeChangeStatuses] } } }),
    db.roomSwapRequest.count({ where: { ...(exceptSwapId ? { id: { not: exceptSwapId } } : {}), status: { in: [...activeSwapStatuses] }, OR: [{ initiatorBookingId: bookingId }, { recipientBookingId: bookingId }] } }),
  ])
  return changes > 0 || swaps > 0
}

export const roomChangeCreateInput = z.object({
  bookingId: text(80), reasonCategory: z.enum(['STAY_WITH_FRIENDS','ROOM_FACILITIES','ACCESSIBILITY_ASSISTANCE','PERSONAL_PREFERENCE','MAINTENANCE','OTHER']),
  explanation: z.string().trim().max(800).optional(), preferences: z.object({ hostelId: text(80).optional(), roomId: text(80).optional(), bedId: text(80).optional(), roomCapacities: z.array(z.number().int().min(1).max(32)).max(32).optional(), allowAlternatives: z.boolean().default(true) }).strict().optional(),
}).strict()

export async function createRoomChangeRequest(db: Db, userId: string, raw: unknown) {
  const input = roomChangeCreateInput.parse(raw)
  const booking = await requireEditableBooking(db, userId, input.bookingId)
  await assertBedAccommodationCategory(db, booking.bedId, booking.student.accommodationCategory)
  if (await conflictingChangeOrSwap(db, booking.id)) throw problem('There is already an active accommodation change request for this reservation.', 409)
  const pref = input.preferences
  if (pref?.roomId || pref?.bedId || pref?.hostelId) {
    const exists = await db.phaseBedAllocation.count({ where: { phaseId: booking.phaseId!, active: true, pool: 'GENERAL', category: category(booking.student.accommodationCategory),
      ...(pref.bedId ? { bedId: pref.bedId } : {}), bed: { room: { ...(pref.roomId ? { id: pref.roomId } : {}), floor: { ...(pref.hostelId ? { hostelId: pref.hostelId } : {}) } } } } })
    if (!exists) throw problem('The requested alternative is not released for your phase and accommodation category.', 400)
  }
  const request = await db.roomChangeRequest.create({ data: { studentId: booking.studentId, bookingId: booking.id, phaseId: booking.phaseId!, reasonCategory: input.reasonCategory,
    explanation: input.explanation || null, preferences: pref as Prisma.InputJsonValue | undefined, status: 'SUBMITTED' } })
  await db.roomChangeHistory.create({ data: { requestId: request.id, actorId: userId, to: 'SUBMITTED', reason: input.reasonCategory } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: booking.eventId, targetType: 'ROOM_CHANGE_REQUEST', targetId: request.id, action: 'ROOM_CHANGE_SUBMITTED' } })
  await db.notification.createMany({ data: [{ eventId: booking.eventId, userId, key: 'room-change-submitted:' + request.id, title: 'Room change request submitted', body: 'Your request is in the accommodation review queue.' }], skipDuplicates: true })
  return request
}

export async function listMyAccommodationRequests(db: Db, userId: string) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const [waitlist, changes, swaps, offers] = await Promise.all([
    db.bookingWaitlistEntry.findMany({ where: { studentId: student.id }, orderBy: [{ createdAt: 'desc' }], include: { phase: true, offers: { orderBy: { createdAt: 'desc' }, take: 10, include: { bed: { select: { label: true, room: { select: { number: true, floor: { select: { label: true, hostel: { select: { name: true } } } } } } } } } }, history: { orderBy: { createdAt: 'asc' } } } }),
    db.roomChangeRequest.findMany({ where: { studentId: student.id }, orderBy: [{ createdAt: 'desc' }], include: { phase: { select: { name: true } }, booking: { include: bookingDetails }, history: { orderBy: { createdAt: 'asc' } } } }),
    db.roomSwapRequest.findMany({ where: { OR: [{ initiatorStudentId: student.id }, { recipientStudentId: student.id }] }, orderBy: [{ createdAt: 'desc' }], include: { phase: { select: { name: true } }, initiatorBooking: { include: bookingDetails }, recipientBooking: { include: bookingDetails }, history: { orderBy: { createdAt: 'asc' } } } }),
    db.waitlistOffer.findMany({ where: { entry: { studentId: student.id } }, orderBy: [{ createdAt: 'desc' }], take: 20, include: { entry: { select: { status: true } }, booking: { include: bookingDetails } } }),
  ])
  return { currentStudentId: student.id, waitlist, offers, roomChanges: changes, roomSwaps: swaps }
}

export async function proposeRoomChange(db: Db, requestId: string, bedId: string, adminId: string, reason: string) {
  if (reason.trim().length < 3) throw problem('Add a reason for the proposed alternative.', 400)
  const request = await db.roomChangeRequest.findUnique({ where: { id: requestId }, include: { booking: { include: bookingDetails } } })
  if (!request || !['SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED'].includes(request.status)) throw problem('This room change request cannot accept a proposal.', 409)
  const booking = await requireEditableBooking(db, request.booking.student.userId, request.bookingId)
  if (booking.status !== 'CONFIRMED' || activeAdmission(booking)) throw problem('The original reservation is no longer eligible for a self-service change.', 409)
  const released = await db.phaseBedAllocation.findFirst({ where: { phaseId: request.phaseId, bedId, active: true, pool: 'GENERAL', category: category(booking.student.accommodationCategory) } })
  if (!released || bedId === booking.bedId) throw problem('Choose a different bed released for this phase and accommodation category.', 400)
  await assertBedAccommodationCategory(db, bedId, booking.student.accommodationCategory)
  const preview = await phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId, pool: 'GENERAL', category: released.category }] }, { ignoreBookingIds: [booking.id] })
  if (!preview.beds[0]?.valid) throw problem('That alternative is currently unavailable or restricted.', 409)
  const updated = await db.roomChangeRequest.update({ where: { id: requestId }, data: { status: 'ALTERNATIVE_PROPOSED', proposedBedId: bedId, proposedAt: new Date(), studentAcceptedAt: null, reviewedById: adminId, decisionReason: reason } })
  await db.roomChangeHistory.create({ data: { requestId, actorId: adminId, from: request.status, to: 'ALTERNATIVE_PROPOSED', reason, detail: { proposedBedId: bedId } } })
  await db.notification.createMany({ data: [{ eventId: booking.eventId, userId: booking.student.userId, key: 'room-change-proposed:' + requestId + ':' + Date.now(), title: 'Alternative accommodation proposed', body: 'Review the proposed room in My Stay. Your existing reservation remains unchanged until the change completes.' }], skipDuplicates: true })
  return updated
}

export async function decideRoomChange(db: Db, requestId: string, adminId: string, status: 'UNDER_REVIEW'|'MORE_INFO_REQUIRED'|'APPROVED'|'REJECTED', reason: string) {
  if (reason.trim().length < 3) throw problem('Provide a review reason.', 400)
  const request = await db.roomChangeRequest.findUnique({ where: { id: requestId }, include: { booking: { include: bookingDetails } } })
  if (!request || !['SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED'].includes(request.status)) throw problem('This request is no longer available for review.', 409)
  if (status === 'APPROVED' && (!request.studentAcceptedAt || !request.proposedBedId)) throw problem('A student must accept a specific available alternative before administrator approval.', 409)
  if (request.booking.status !== 'CONFIRMED' || activeAdmission(request.booking)) throw problem('The reservation changed or is checked in. Route the student to the operational relocation workflow.', 409)
  const updated = await db.roomChangeRequest.update({ where: { id: requestId }, data: { status, reviewedById: adminId, decisionReason: reason } })
  await db.roomChangeHistory.create({ data: { requestId, actorId: adminId, from: request.status, to: status, reason } })
  await db.auditLog.create({ data: { actorId: adminId, immersionId: request.booking.eventId, targetType: 'ROOM_CHANGE_REQUEST', targetId: requestId, action: 'ROOM_CHANGE_' + status, detail: { reason } } })
  await db.notification.createMany({ data: [{ eventId: request.booking.eventId, userId: request.booking.student.userId, key: 'room-change-review:' + requestId + ':' + status,
    title: status === 'MORE_INFO_REQUIRED' ? 'More information requested' : status === 'REJECTED' ? 'Room change request declined' : 'Room change under review', body: reason }], skipDuplicates: true })
  return updated
}

export async function respondToRoomChange(db: Db, userId: string, requestId: string, accept: boolean) {
  const request = await db.roomChangeRequest.findFirst({ where: { id: requestId, student: { userId }, status: 'ALTERNATIVE_PROPOSED' }, include: { booking: { include: bookingDetails } } })
  if (!request || !request.proposedBedId) throw problem('A proposed alternative was not found for this account.', 404)
  if (!accept) {
    const saved = await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'REJECTED', studentAcceptedAt: null, decisionReason: 'Student declined the proposed alternative.' } })
    await db.roomChangeHistory.create({ data: { requestId, actorId: userId, from: request.status, to: 'REJECTED', reason: 'Student declined the proposal.' } })
    await db.notification.createMany({ data: [{ eventId: request.booking.eventId, userId: request.booking.student.userId, key: 'room-change-proposal-declined:' + requestId,
      title: 'Room change proposal declined', body: 'The proposed alternative was declined. Your original reservation remains unchanged.' }], skipDuplicates: true })
    await db.auditLog.create({ data: { actorId: userId, immersionId: request.booking.eventId, targetType: 'ROOM_CHANGE_REQUEST', targetId: requestId, action: 'ROOM_CHANGE_PROPOSAL_DECLINED' } })
    return saved
  }
  const preview = await phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: request.proposedBedId, pool: 'GENERAL', category: category(request.booking.student.accommodationCategory) }] }, { ignoreBookingIds: [request.bookingId] })
  if (!preview.beds[0]?.valid) throw problem('The proposed bed is no longer available. Your current accommodation remains unchanged.', 409)
  const saved = await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'UNDER_REVIEW', studentAcceptedAt: new Date() } })
  await db.roomChangeHistory.create({ data: { requestId, actorId: userId, from: request.status, to: 'UNDER_REVIEW', reason: 'Student accepted the exact proposed bed; awaiting administrator approval.' } })
  await db.notification.createMany({ data: [{ eventId: request.booking.eventId, userId: request.booking.student.userId, key: 'room-change-student-accepted:' + requestId,
    title: 'Room change acceptance recorded', body: 'Your acceptance is recorded. The administrator must approve and execute the change; your current reservation remains in place.' }], skipDuplicates: true })
  await db.auditLog.create({ data: { actorId: userId, immersionId: request.booking.eventId, targetType: 'ROOM_CHANGE_REQUEST', targetId: requestId, action: 'ROOM_CHANGE_ALTERNATIVE_ACCEPTED', detail: { proposedBedId: request.proposedBedId } } })
  return saved
}

export async function executeRoomChange(db: Db, requestId: string, adminId: string, reason: string) {
  const request = await db.roomChangeRequest.findUnique({ where: { id: requestId }, include: { booking: { include: bookingDetails } } })
  if (!request || request.status !== 'APPROVED' || !request.proposedBedId || !request.studentAcceptedAt) throw problem('Student acceptance and administrator approval are required before execution.', 409)
  const booking = request.booking
  const [otherChanges, otherSwaps] = await Promise.all([
    db.roomChangeRequest.count({ where: { id: { not: request.id }, bookingId: booking.id, status: { in: [...activeChangeStatuses] } } }),
    db.roomSwapRequest.count({ where: { status: { in: [...activeSwapStatuses] }, OR: [{ initiatorBookingId: booking.id }, { recipientBookingId: booking.id }] } }),
  ])
  if (booking.status !== 'CONFIRMED' || activeAdmission(booking) || otherChanges || otherSwaps) throw problem('The reservation has changed or is involved in another operation.', 409)
  const destination = await db.phaseBedAllocation.findFirst({ where: { phaseId: request.phaseId, bedId: request.proposedBedId, active: true, pool: 'GENERAL', category: category(booking.student.accommodationCategory) } })
  if (!destination) throw problem('The proposed bed is no longer released for this student.', 409)
  for (const id of [booking.bedId, request.proposedBedId].sort()) await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5183))`
  const availability = await phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: request.proposedBedId, pool: 'GENERAL', category: destination.category }] }, { ignoreBookingIds: [booking.id] })
  if (!availability.beds[0]?.valid) {
    await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'CONFLICT_REVIEW', decisionReason: 'Replacement inventory changed before execution.' } })
    await db.roomChangeHistory.create({ data: { requestId, actorId: adminId, from: 'APPROVED', to: 'CONFLICT_REVIEW', reason: 'Revalidation failed. Original reservation preserved.' } })
    return { conflict: true as const }
  }
  await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'EXECUTING', reviewedById: adminId, decisionReason: reason } })
  await db.roomChangeHistory.create({ data: { requestId, actorId: adminId, from: 'APPROVED', to: 'EXECUTING', reason } })
  await revokeBookingPasses(db, booking.id, 'Reservation room changed after an approved student request.')
  const updatedBooking = await db.studentBooking.update({ where: { id: booking.id }, data: { bedId: request.proposedBedId } })
  const pass = await issueDigitalPass(db, booking.student.userId, updatedBooking.id)
  await db.roomChangeRequest.update({ where: { id: request.id }, data: { status: 'COMPLETED', decisionReason: reason } })
  await db.roomChangeHistory.create({ data: { requestId, actorId: adminId, from: 'EXECUTING', to: 'COMPLETED', reason, detail: { oldBedId: booking.bedId, newBedId: request.proposedBedId, passVersion: pass.version } } })
  await db.auditLog.create({ data: { actorId: adminId, immersionId: booking.eventId, targetType: 'ROOM_CHANGE_REQUEST', targetId: request.id, action: 'ROOM_CHANGE_COMPLETED', detail: { bookingId: booking.id, oldBedId: booking.bedId, newBedId: request.proposedBedId } } })
  await db.notification.createMany({ data: [{ eventId: booking.eventId, userId: booking.student.userId, key: 'room-change-completed:' + request.id,
    title: 'Room change completed', body: 'Your reservation and digital pass now show the approved accommodation.' }], skipDuplicates: true })
  await offerNextPhaseWaitlist(db, request.phaseId)
  return { conflict: false as const, requestId, bookingId: booking.id, passVersion: pass.version }
}

const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex')
const opaqueToken = () => randomBytes(32).toString('base64url')

async function ensureSwapCandidate(db: Db, bookingId: string, phaseId: string) {
  const booking = await db.studentBooking.findUnique({ where: { id: bookingId }, include: bookingDetails })
  if (!booking || booking.status !== 'CONFIRMED' || booking.phaseId !== phaseId || !booking.phase || activeAdmission(booking)) throw problem('A confirmed, not-yet-checked-in reservation in the same phase is required.', 409)
  if (booking.student.verification !== 'VERIFIED' || booking.student.academicStatus !== 'ACTIVE'
    || !booking.student.phaseEligibility.some(row => row.phaseId === phaseId && ['ELIGIBLE','MANUALLY_APPROVED'].includes(row.state))) throw problem('The reservation no longer passes phase eligibility checks.', 403)
  await assertBedAccommodationCategory(db, booking.bedId, booking.student.accommodationCategory)
  return booking
}

export async function createRoomSwap(db: Db, userId: string, bookingId: string) {
  const booking = await requireEditableBooking(db, userId, bookingId)
  if (await conflictingChangeOrSwap(db, booking.id)) throw problem('This reservation is already in an active accommodation change operation.', 409)
  const policyRaw = await db.bookingPolicy.findUnique({ where: { eventId: booking.eventId }, select: { settings: true } })
  const config = policyRaw?.settings && typeof policyRaw.settings === 'object' && !Array.isArray(policyRaw.settings) ? policyRaw.settings as Record<string, unknown> : {}
  const expiryMinutes = typeof config.swapInvitationMinutes === 'number' && Number.isInteger(config.swapInvitationMinutes) ? Math.max(5, Math.min(10080, config.swapInvitationMinutes)) : 1440
  const token = opaqueToken()
  const expiresAt = new Date(Date.now() + expiryMinutes * 60_000)
  const request = await db.roomSwapRequest.create({ data: { phaseId: booking.phaseId!, initiatorStudentId: booking.studentId, initiatorBookingId: booking.id,
    tokenHash: hashToken(token), status: 'AWAITING_RECIPIENT_CONSENT', expiresAt } })
  await db.roomSwapHistory.create({ data: { requestId: request.id, actorId: userId, to: 'AWAITING_RECIPIENT_CONSENT', reason: 'Secure room swap invitation created.' } })
  await db.scheduledJob.create({ data: { eventId: booking.eventId, key: 'room-swap:' + request.id, runAt: expiresAt, payload: { kind: 'room-swap-expire', requestId: request.id } } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: booking.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_INVITATION_CREATED' } })
  return { id: request.id, token, expiresAt }
}

export async function expireRoomSwap(db: Db, requestId: string, now = businessNow()) {
  const request = await db.roomSwapRequest.findUnique({ where: { id: requestId }, include: { initiatorBooking: { select: { eventId: true, student: { select: { userId: true } } } }, recipientStudent: { select: { userId: true } } } })
  if (!request || request.expiresAt > now || !activeSwapStatuses.includes(request.status as typeof activeSwapStatuses[number])) return null
  const updated = await db.roomSwapRequest.updateMany({ where: { id: request.id, status: request.status, expiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
  if (!updated.count) return null
  await db.roomSwapHistory.create({ data: { requestId: request.id, from: request.status, to: 'EXPIRED', reason: 'Invitation expired before execution.' } })
  await db.auditLog.create({ data: { actorId: null, immersionId: request.initiatorBooking.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_EXPIRED' } })
  await db.scheduledJob.updateMany({ where: { eventId: request.initiatorBooking.eventId, key: 'room-swap:' + request.id, doneAt: null }, data: { doneAt: now } })
  const users = [request.initiatorBooking.student.userId, request.recipientStudent?.userId].filter((userId): userId is string => !!userId)
  await db.notification.createMany({ data: users.map(userId => ({ eventId: request.initiatorBooking.eventId, userId, key: 'room-swap-expired:' + request.id + ':' + userId,
    title: 'Room swap expired', body: 'The pending room swap expired. Your existing reservation remains unchanged.' })), skipDuplicates: true })
  return { status: 'EXPIRED' as const }
}

async function swapPreview(db: Db, requestId: string, recipientBooking: Awaited<ReturnType<typeof ensureSwapCandidate>>) {
  const request = await db.roomSwapRequest.findUnique({ where: { id: requestId }, include: { initiatorBooking: { include: bookingDetails }, phase: { select: { id: true, name: true, accommodationStart: true, accommodationEnd: true } } } })
  if (!request) throw problem('Swap invitation not found.', 404)
  const initiator = request.initiatorBooking
  if (initiator.studentId === recipientBooking.studentId) throw problem('You cannot exchange a reservation with yourself.', 409)
  if (initiator.phaseId !== recipientBooking.phaseId || initiator.startsAt.getTime() !== recipientBooking.startsAt.getTime() || initiator.endsAt.getTime() !== recipientBooking.endsAt.getTime()
    || category(initiator.student.accommodationCategory) !== category(recipientBooking.student.accommodationCategory)) throw problem('These reservations have incompatible phases, dates, or accommodation categories.', 409)
  if (await conflictingChangeOrSwap(db, recipientBooking.id, requestId)) throw problem('The invited reservation is already in another active accommodation change.', 409)
  const [a, b] = await Promise.all([
    phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: initiator.bedId, pool: 'GENERAL', category: category(recipientBooking.student.accommodationCategory) }] }, { ignoreBookingIds: [initiator.id, recipientBooking.id] }),
    phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: recipientBooking.bedId, pool: 'GENERAL', category: category(initiator.student.accommodationCategory) }] }, { ignoreBookingIds: [initiator.id, recipientBooking.id] }),
  ])
  if (!a.beds[0]?.valid || !b.beds[0]?.valid) throw problem('Both destinations must remain released, eligible, and operational.', 409)
  return { request, initiator, recipientBooking }
}

export async function previewRoomSwapInvitation(db: Db, userId: string, rawToken: string) {
  const request = await db.roomSwapRequest.findUnique({ where: { tokenHash: hashToken(rawToken) } })
  const now = businessNow()
  if (!request || request.status !== 'AWAITING_RECIPIENT_CONSENT' || request.expiresAt <= now || request.recipientStudentId) throw problem('This swap invitation is invalid, expired, or already used.', 404)
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const recipient = await db.studentBooking.findFirst({ where: { studentId: student.id, phaseId: request.phaseId, status: 'CONFIRMED' }, select: { id: true } })
  if (!recipient) throw problem('A confirmed reservation in this exact phase is required to review a swap.', 409)
  const booking = await ensureSwapCandidate(db, recipient.id, request.phaseId)
  const preview = await swapPreview(db, request.id, booking)
  return { id: request.id, expiresAt: request.expiresAt, phase: preview.request.phase.name, initiator: { name: preview.initiator.student.user.name, accommodation: preview.initiator.bed }, recipient: { accommodation: booking.bed }, requiresAdministratorApproval: true }
}

export async function respondToRoomSwapInvitation(db: Db, userId: string, rawToken: string, accept: boolean) {
  const tokenHash = hashToken(rawToken)
  const request = await db.roomSwapRequest.findUnique({ where: { tokenHash }, include: { phase: { select: { eventId: true } } } })
  if (!request || request.status !== 'AWAITING_RECIPIENT_CONSENT' || request.expiresAt <= businessNow() || request.recipientStudentId) throw problem('This swap invitation is invalid, expired, or already used.', 404)
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  if (student.id === request.initiatorStudentId) throw problem('The initiating student cannot accept their own swap invitation.', 409)
  if (!accept) {
    await db.roomSwapRequest.update({ where: { id: request.id }, data: { status: 'DECLINED', recipientStudentId: student.id } })
    await db.roomSwapHistory.create({ data: { requestId: request.id, actorId: userId, from: request.status, to: 'DECLINED', reason: 'Recipient declined the invitation.' } })
    const initiator = await db.studentProfile.findUnique({ where: { id: request.initiatorStudentId }, select: { userId: true } })
    if (initiator) await db.notification.createMany({ data: [{ eventId: request.phase.eventId, userId: initiator.userId, key: 'room-swap-declined:' + request.id, title: 'Room swap invitation declined', body: 'The invited student declined the swap. Your reservation remains unchanged.' }], skipDuplicates: true })
    await db.auditLog.create({ data: { actorId: userId, immersionId: request.phase.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_DECLINED' } })
    return { status: 'DECLINED' }
  }
  const rawBooking = await db.studentBooking.findFirst({ where: { studentId: student.id, phaseId: request.phaseId, status: 'CONFIRMED' }, select: { id: true } })
  if (!rawBooking) throw problem('A confirmed reservation in this exact phase is required to accept a swap.', 409)
  const booking = await ensureSwapCandidate(db, rawBooking.id, request.phaseId)
  const compatible = await swapPreview(db, request.id, booking)
  const updated = await db.roomSwapRequest.update({ where: { id: request.id }, data: { recipientStudentId: student.id, recipientBookingId: booking.id, recipientConsentAt: businessNow(), status: 'AWAITING_INITIATOR_CONSENT' } })
  await db.roomSwapHistory.create({ data: { requestId: request.id, actorId: userId, from: request.status, to: updated.status, reason: 'Recipient consented after reviewing this exact exchange.', detail: { recipientBookingId: booking.id } } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: compatible.initiator.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_RECIPIENT_CONSENTED', detail: { recipientBookingId: booking.id } } })
  await db.notification.createMany({ data: [{ eventId: compatible.initiator.eventId, userId: compatible.initiator.student.userId, key: 'room-swap-recipient-consented:' + request.id,
    title: 'Room swap consent received', body: 'The other student accepted the invitation. Review and explicitly consent to the exact exchange in My Stay.' }], skipDuplicates: true })
  return { status: updated.status }
}

export async function respondToRoomSwap(db: Db, userId: string, requestId: string, consent: boolean) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const request = await db.roomSwapRequest.findFirst({ where: { id: requestId, initiatorStudentId: student.id, status: 'AWAITING_INITIATOR_CONSENT', recipientBookingId: { not: null } }, include: { phase: { select: { eventId: true } } } })
  if (!request) throw problem('A swap awaiting your consent was not found.', 404)
  if (!consent) {
    const saved = await db.roomSwapRequest.update({ where: { id: request.id }, data: { status: 'CANCELLED' } })
    await db.roomSwapHistory.create({ data: { requestId, actorId: userId, from: request.status, to: 'CANCELLED', reason: 'Initiator withdrew before administrator approval.' } })
    if (request.recipientStudentId) {
      const recipient = await db.studentProfile.findUnique({ where: { id: request.recipientStudentId }, select: { userId: true } })
      if (recipient) await db.notification.createMany({ data: [{ eventId: request.phase.eventId, userId: recipient.userId, key: 'room-swap-withdrawn:' + request.id, title: 'Room swap invitation withdrawn', body: 'The initiating student withdrew the request. No reservations were changed.' }], skipDuplicates: true })
    }
    await db.auditLog.create({ data: { actorId: userId, immersionId: request.phase.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_INITIATOR_WITHDREW' } })
    return { status: saved.status }
  }
  if (!request.recipientBookingId || !request.recipientStudentId) throw problem('The recipient reservation has not been accepted.', 409)
  const [initiatorBooking, recipientBooking] = await Promise.all([ensureSwapCandidate(db, request.initiatorBookingId, request.phaseId), ensureSwapCandidate(db, request.recipientBookingId, request.phaseId)])
  await swapPreview(db, request.id, recipientBooking)
  const saved = await db.roomSwapRequest.update({ where: { id: request.id }, data: { status: 'UNDER_REVIEW', initiatorConsentAt: businessNow() } })
  await db.roomSwapHistory.create({ data: { requestId, actorId: userId, from: request.status, to: 'UNDER_REVIEW', reason: 'Initiator consented to the exact exchange after reviewing both allocations.', detail: { initiatorBookingId: initiatorBooking.id, recipientBookingId: recipientBooking.id } } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: initiatorBooking.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: request.id, action: 'ROOM_SWAP_INITIATOR_CONSENTED', detail: { initiatorBookingId: initiatorBooking.id, recipientBookingId: recipientBooking.id } } })
  await db.notification.createMany({ data: [{ eventId: initiatorBooking.eventId, userId: recipientBooking.student.userId, key: 'room-swap-awaiting-review:' + request.id,
    title: 'Room swap sent for review', body: 'Both students consented. The swap now requires administrator review and online execution.' }], skipDuplicates: true })
  return { status: saved.status }
}

export async function listAdminAccommodationRequests(db: Db, query: { phaseId?: string; requestId?: string; type?: 'waitlist'|'changes'|'swaps'; status?: string; hostelId?: string; category?: string; q?: string }) {
  const phaseFilter = query.phaseId ? { phaseId: query.phaseId } : {}
  const search = query.q ? { OR: [{ student: { registrationNo: { contains: query.q, mode: 'insensitive' as const } } }, { student: { user: { name: { contains: query.q, mode: 'insensitive' as const } } } }] } : {}
  const [waitlist, changes, swaps] = await Promise.all([
    query.type && query.type !== 'waitlist' ? [] : db.bookingWaitlistEntry.findMany({ where: { ...phaseFilter, ...(query.requestId ? { id: query.requestId } : {}), ...(query.status ? { status: query.status as never } : {}), ...(query.category ? { category: query.category } : {}), ...(query.hostelId ? { preferences: { path: ['hostelId'], equals: query.hostelId } } : {}), ...search }, orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }], take: 500,
      include: { phase: { select: { name: true, event: { select: { name: true } } } }, student: { select: { id: true, registrationNo: true, user: { select: { name: true } } } }, offers: { orderBy: { createdAt: 'desc' }, take: 5 } } }),
    query.type && query.type !== 'changes' ? [] : db.roomChangeRequest.findMany({ where: { ...phaseFilter, ...(query.requestId ? { id: query.requestId } : {}), ...(query.status ? { status: query.status as never } : {}), ...(query.hostelId ? { booking: { bed: { room: { floor: { hostelId: query.hostelId } } } } } : {}), ...(query.category ? { student: { accommodationCategory: query.category } } : {}), ...search }, orderBy: [{ createdAt: 'asc' }], take: 500,
      include: { phase: { select: { name: true, event: { select: { name: true } } } }, booking: { include: bookingDetails }, student: { select: { registrationNo: true, user: { select: { name: true } } } }, history: { orderBy: { createdAt: 'asc' } } } }),
    query.type && query.type !== 'swaps' ? [] : db.roomSwapRequest.findMany({ where: { ...phaseFilter, ...(query.requestId ? { id: query.requestId } : {}), ...(query.status ? { status: query.status as never } : {}), ...(query.category ? { initiatorStudent: { accommodationCategory: query.category } } : {}), ...(query.q ? { OR: [
      { initiatorStudent: { registrationNo: { contains: query.q, mode: 'insensitive' } } }, { initiatorStudent: { user: { name: { contains: query.q, mode: 'insensitive' } } } },
      { recipientStudent: { registrationNo: { contains: query.q, mode: 'insensitive' } } }, { recipientStudent: { user: { name: { contains: query.q, mode: 'insensitive' } } } },
    ] } : {}) }, orderBy: [{ createdAt: 'asc' }], take: 500,
      include: { phase: { select: { name: true, event: { select: { name: true } } } }, initiatorStudent: { select: { registrationNo: true, user: { select: { name: true } } } }, recipientStudent: { select: { registrationNo: true, user: { select: { name: true } } } }, initiatorBooking: { include: bookingDetails }, recipientBooking: { include: bookingDetails }, history: { orderBy: { createdAt: 'asc' } } } }),
  ])
  return { waitlist, roomChanges: changes, roomSwaps: swaps }
}

export async function decideRoomSwap(db: Db, requestId: string, adminId: string, approve: boolean, reason: string) {
  if (reason.trim().length < 3) throw problem('Provide a review reason.', 400)
  const request = await db.roomSwapRequest.findUnique({ where: { id: requestId }, include: { phase: { select: { eventId: true } }, initiatorStudent: { select: { userId: true } }, recipientStudent: { select: { userId: true } } } })
  if (!request || request.status !== 'UNDER_REVIEW' || !request.initiatorConsentAt || !request.recipientConsentAt || !request.recipientBookingId || !request.recipientStudentId || !request.recipientStudent) throw problem('Both students must consent before administration can review the swap.', 409)
  if (!approve) {
    const rejected = await db.roomSwapRequest.update({ where: { id: requestId }, data: { status: 'REJECTED', reviewedById: adminId, decisionReason: reason } })
    await db.roomSwapHistory.create({ data: { requestId, actorId: adminId, from: request.status, to: 'REJECTED', reason } })
    await db.auditLog.create({ data: { actorId: adminId, immersionId: request.phase.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: requestId, action: 'ROOM_SWAP_REJECTED', detail: { reason } } })
    await db.notification.createMany({ data: [request.initiatorStudent.userId, request.recipientStudent.userId].map(userId => ({ eventId: request.phase.eventId, userId, key: 'room-swap-rejected:' + requestId + ':' + userId, title: 'Room swap not approved', body: reason })), skipDuplicates: true })
    return { status: rejected.status }
  }
  if (request.expiresAt <= businessNow()) throw problem('The swap invitation expired before approval.', 409)
  const [a, b] = await Promise.all([ensureSwapCandidate(db, request.initiatorBookingId, request.phaseId), ensureSwapCandidate(db, request.recipientBookingId, request.phaseId)])
  await swapPreview(db, request.id, b)
  const [changes, swaps] = await Promise.all([
    db.roomChangeRequest.count({ where: { bookingId: { in: [a.id, b.id] }, status: { in: [...activeChangeStatuses] } } }),
    db.roomSwapRequest.count({ where: { id: { not: requestId }, status: { in: [...activeSwapStatuses] }, OR: [{ initiatorBookingId: { in: [a.id, b.id] } }, { recipientBookingId: { in: [a.id, b.id] } }] } }),
  ])
  if (changes || swaps) throw problem('A conflicting room change or swap now involves one of these reservations.', 409)
  for (const id of [a.bedId, b.bedId].sort()) await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5183))`
  const validation = await Promise.all([
    phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: a.bedId, pool: 'GENERAL', category: category(b.student.accommodationCategory) }] }, { ignoreBookingIds: [a.id, b.id] }),
    phaseInventoryPreview(db, request.phaseId, { beds: [{ bedId: b.bedId, pool: 'GENERAL', category: category(a.student.accommodationCategory) }] }, { ignoreBookingIds: [a.id, b.id] }),
  ])
  if (validation.some(result => !result.beds[0]?.valid)) throw problem('A destination is no longer eligible or operational. Both current bookings remain unchanged.', 409)
  await db.$executeRaw`SET CONSTRAINTS "StudentBooking_no_overlapping_active_bed_claims" DEFERRED`
  await db.roomSwapRequest.update({ where: { id: requestId }, data: { status: 'APPROVED', reviewedById: adminId, decisionReason: reason } })
  await db.roomSwapHistory.create({ data: { requestId, actorId: adminId, from: 'UNDER_REVIEW', to: 'APPROVED', reason } })
  await db.roomSwapRequest.update({ where: { id: requestId }, data: { status: 'AWAITING_EXECUTION' } })
  await db.roomSwapHistory.create({ data: { requestId, actorId: adminId, from: 'APPROVED', to: 'AWAITING_EXECUTION', reason: 'Atomic exchange is executing in this transaction.' } })
  // A single PostgreSQL statement swaps the two foreign keys. The deferrable exclusion check validates the final state at commit.
  await db.$executeRaw`UPDATE "StudentBooking" SET "bedId"=CASE WHEN id=${a.id} THEN ${b.bedId} WHEN id=${b.id} THEN ${a.bedId} END, "updatedAt"=CURRENT_TIMESTAMP WHERE id IN (${a.id},${b.id})`
  await revokeBookingPasses(db, a.id, 'Reservation changed in an approved room swap.')
  await revokeBookingPasses(db, b.id, 'Reservation changed in an approved room swap.')
  const [passA, passB] = await Promise.all([issueDigitalPass(db, a.student.userId, a.id), issueDigitalPass(db, b.student.userId, b.id)])
  await db.roomSwapRequest.update({ where: { id: requestId }, data: { status: 'COMPLETED' } })
  await db.roomSwapHistory.create({ data: { requestId, actorId: adminId, from: 'AWAITING_EXECUTION', to: 'COMPLETED', reason,
    detail: { bookingIds: [a.id, b.id], passVersions: [passA.version, passB.version], exchangedBedIds: [a.bedId, b.bedId] } } })
  await db.auditLog.create({ data: { actorId: adminId, immersionId: a.eventId, targetType: 'ROOM_SWAP_REQUEST', targetId: requestId,
    action: 'ROOM_SWAP_COMPLETED', detail: { bookingIds: [a.id, b.id], bedIds: [a.bedId, b.bedId] } } })
  await db.notification.createMany({ data: [
    { eventId: a.eventId, userId: a.student.userId, key: 'room-swap-completed:' + requestId, title: 'Room swap completed', body: 'Your reservation and digital pass now show the exchanged accommodation.' },
    { eventId: b.eventId, userId: b.student.userId, key: 'room-swap-completed:' + requestId, title: 'Room swap completed', body: 'Your reservation and digital pass now show the exchanged accommodation.' },
  ], skipDuplicates: true })
  return { status: 'COMPLETED', requestId, bookingIds: [a.id, b.id], passVersions: [passA.version, passB.version] }
}
