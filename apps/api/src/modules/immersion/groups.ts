import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { parse, id } from '../inventory/validation.js'
import { effectiveWindow, studentAccess } from './service.js'
import { problem } from './model.js'
import { businessNow } from './business-clock.js'
import { category } from './release.js'
import { issueDigitalPass } from './arrival.js'
import { assertBedAccommodationCategory, requireAccommodationCategory } from './accommodation-eligibility.js'

const name = zText(80)
function zText(max: number) { return z.string().trim().min(1).max(max) }

const createInput = z.object({ name, targetSize: z.number().int().min(2).max(50).default(6) }).strict()
const invitationInput = z.object({ registrationNo: zText(40) }).strict()
const proposalInput = z.object({ assignments: z.array(z.object({ studentId: id, bedId: id }).strict()).min(2).max(50), startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }) }).strict()

function tokenHash(token: string) { return createHash('sha256').update(token).digest('hex') }
function settings(raw: Prisma.JsonValue | null) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { enabled: value.groups === true, maxSize: typeof value.maxGroupSize === 'number' ? value.maxGroupSize : 6,
    holdMinutes: typeof value.holdMinutes === 'number' ? value.holdMinutes : 5 }
}
async function groupFor(db: Db, groupId: string, studentId: string) {
  const group = await db.roommateGroup.findUnique({ where: { id: groupId }, include: { members: { where: { status: 'ACTIVE' }, include: { student: { select: { id: true, registrationNo: true, accommodationCategory: true, userId: true } } } } } })
  if (!group || !group.members.some(member => member.studentId === studentId)) throw problem('Roommate group not found.', 404)
  const groupCategory = requireAccommodationCategory(group.category)
  if (group.members.some(member => requireAccommodationCategory(member.student.accommodationCategory) !== groupCategory)) throw problem('This historical roommate group has inconsistent accommodation categories and requires administrator review.', 409)
  return group
}
async function permitted(db: Db, eventId: string, userId: string, now = businessNow()) {
  const access = await studentAccess(db, eventId, userId)
  if (access.student.verification !== 'VERIFIED' || access.student.academicStatus !== 'ACTIVE') throw problem('A verified, active student account is required.', 403)
  requireAccommodationCategory(access.student.accommodationCategory)
  const registration = await db.immersionRegistration.findUnique({ where: { eventId_studentId: { eventId, studentId: access.student.id } } })
  if (!registration || registration.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Confirm attendance and request accommodation before forming or joining a group.', 403)
  const policy = await db.bookingPolicy.findUnique({ where: { eventId }, select: { settings: true } })
  const cfg = settings(policy?.settings ?? null)
  if (!cfg.enabled) throw problem('Roommate groups are disabled for this immersion.', 403)
  return { ...access, cfg, registration, now }
}
async function refreshReadiness(db: Db, groupId: string) {
  const group = await db.roommateGroup.findUniqueOrThrow({ where: { id: groupId }, include: { members: { where: { status: 'ACTIVE' } } } })
  const status = group.status === 'FORMING' && group.members.length >= group.targetSize ? 'READY' : group.status === 'READY' && group.members.length < group.targetSize ? 'FORMING' : group.status
  if (status !== group.status) await db.roommateGroup.update({ where: { id: groupId }, data: { status, lastActivityAt: businessNow() } })
  return status
}

export async function createGroup(db: Db, eventId: string, userId: string, raw: unknown) {
  const input = parse(createInput, raw)
  const { student, cfg } = await permitted(db, eventId, userId)
  if (input.targetSize > cfg.maxSize) throw problem(`The maximum group size for this immersion is ${cfg.maxSize}.`, 400)
  if (await db.groupMembership.count({ where: { eventId, studentId: student.id, status: 'ACTIVE' } })) throw problem('You already belong to an active roommate group for this immersion.', 409)
  const group = await db.roommateGroup.create({ data: { eventId, name: input.name, targetSize: input.targetSize, leaderStudentId: student.id,
    category: category(student.accommodationCategory), members: { create: { studentId: student.id, consentAt: businessNow() } } }, include: { members: true } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_CREATED', targetType: 'ROOMMATE_GROUP', targetId: group.id } })
  return group
}

export async function currentGroup(db: PrismaClient, eventId: string, userId: string) {
  const { student } = await studentAccess(db, eventId, userId)
  if (student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('A verified, active student account is required.', 403)
  return db.groupMembership.findFirst({ where: { eventId, studentId: student.id, status: 'ACTIVE' }, include: { group: { include: {
    members: { where: { status: 'ACTIVE' }, select: { studentId: true, joinedAt: true, student: { select: { registrationNo: true, accommodationCategory: true, user: { select: { name: true } } } } } },
    preference: true, proposals: { orderBy: { version: 'desc' }, take: 1, include: { assignments: true, consents: true } },
  } } } })
}

export async function pendingInvitations(db: PrismaClient, eventId: string, userId: string) {
  const { student } = await studentAccess(db, eventId, userId)
  if (student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('A verified, active student account is required.', 403)
  return db.groupInvitation.findMany({
    where: { group: { eventId }, status: 'PENDING', expiresAt: { gt: businessNow() }, recipientStudentId: student.id },
    select: { id: true, type: true, expiresAt: true, createdAt: true,
      group: { select: { id: true, name: true, category: true, targetSize: true, event: { select: { name: true } } } },
      inviter: { select: { registrationNo: true, user: { select: { name: true } } } },
    }, orderBy: { createdAt: 'desc' },
  })
}

export async function inviteByRoll(db: Db, eventId: string, groupId: string, userId: string, raw: unknown) {
  const input = parse(invitationInput, raw)
  const { student, cfg } = await permitted(db, eventId, userId)
  const group = await groupFor(db, groupId, student.id)
  if (group.leaderStudentId !== student.id) throw problem('Only the group leader can invite members.', 403)
  if (group.status === 'BOOKED' || group.status === 'DISSOLVED' || group.status === 'ARCHIVED') throw problem('This group is not accepting members.', 409)
  if (group.members.length >= Math.min(group.targetSize, cfg.maxSize)) throw problem('The group has reached its configured size.', 409)
  const recipient = await db.studentProfile.findUnique({ where: { registrationNo: input.registrationNo }, select: { id: true, accommodationCategory: true, userId: true } })
  if (!recipient || recipient.id === student.id || category(recipient.accommodationCategory) !== group.category) return { sent: true }
  const prior = await db.groupInvitation.findFirst({ where: { groupId, recipientStudentId: recipient.id, status: 'PENDING', expiresAt: { gt: businessNow() } } })
  if (prior) return { sent: true }
  const token = randomBytes(32).toString('base64url')
  const invitation = await db.groupInvitation.create({ data: { groupId, inviterStudentId: student.id, recipientStudentId: recipient.id,
    type: 'ROLL_NUMBER', tokenHash: tokenHash(token), expiresAt: new Date(businessNow().getTime() + 48 * 60 * 60_000) } })
  await db.scheduledJob.create({ data: { eventId, key: 'group-invitation:' + invitation.id, runAt: invitation.expiresAt, payload: { kind: 'group-invitation-expire', invitationId: invitation.id } } })
  await db.notification.createMany({ data: [{ eventId, userId: recipient.userId, key: 'group-invite:' + invitation.id, title: 'Roommate group invitation', body: 'You have a roommate group invitation. Open your immersion dashboard to review.' }], skipDuplicates: true })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_INVITATION_SENT', targetType: 'ROOMMATE_GROUP', targetId: groupId } })
  return { sent: true }
}

export async function createJoinCode(db: Db, eventId: string, groupId: string, userId: string, type: 'CODE'|'LINK' = 'CODE') {
  const { student } = await permitted(db, eventId, userId)
  const group = await groupFor(db, groupId, student.id)
  if (group.leaderStudentId !== student.id) throw problem('Only the group leader can create an invitation code.', 403)
  if (group.members.length >= Math.min(group.targetSize, settings((await db.bookingPolicy.findUnique({ where: { eventId } }))?.settings ?? null).maxSize)) throw problem('The group has reached its configured size.', 409)
  const token = randomBytes(32).toString('base64url')
  const invitation = await db.groupInvitation.create({ data: { groupId, inviterStudentId: student.id, type, tokenHash: tokenHash(token), expiresAt: new Date(businessNow().getTime() + 24 * 60 * 60_000) } })
  await db.scheduledJob.create({ data: { eventId, key: 'group-invitation:' + invitation.id, runAt: invitation.expiresAt, payload: { kind: 'group-invitation-expire', invitationId: invitation.id } } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: type === 'LINK' ? 'ROOMMATE_GROUP_LINK_CREATED' : 'ROOMMATE_GROUP_CODE_CREATED', targetType: 'ROOMMATE_GROUP', targetId: groupId } })
  return { invitationId: invitation.id, code: token, expiresAt: invitation.expiresAt }
}

export async function setGroupPreferences(db: Db, eventId: string, groupId: string, userId: string, raw: unknown) {
  const input = parse(z.object({ preferredHostelId: id.nullable().optional(), sameRoom: z.boolean(), sameFloor: z.boolean(), allowSplit: z.boolean(), allowedCapacities: z.array(z.number().int().min(1).max(32)).max(10) }).strict(), raw)
  const { student } = await permitted(db, eventId, userId)
  const group = await groupFor(db, groupId, student.id)
  if (group.leaderStudentId !== student.id) throw problem('Only the group leader can edit group preferences.', 403)
  if (group.status === 'BOOKED' || group.status === 'DISSOLVED' || group.status === 'ARCHIVED') throw problem('Preferences cannot be changed in the current group state.', 409)
  if (input.preferredHostelId && !await db.hostel.findFirst({ where: { id: input.preferredHostelId, status: 'ACTIVE' }, select: { id: true } })) throw problem('Preferred hostel not found.', 404)
  const preference = await db.roommateGroupPreference.upsert({ where: { groupId }, create: { groupId, ...input, allowedCapacities: [...new Set(input.allowedCapacities)] }, update: { ...input, allowedCapacities: [...new Set(input.allowedCapacities)] } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_PREFERENCES_UPDATED', targetType: 'ROOMMATE_GROUP', targetId: groupId } })
  return preference
}

export async function answerInvitation(db: Db, eventId: string, userId: string, raw: unknown, accept: boolean) {
  const input = parse(z.object({ token: zText(180).optional(), invitationId: id.optional() }).strict().refine(value => Boolean(value.token) !== Boolean(value.invitationId), 'Provide one invitation code or invitation ID.'), raw)
  const { student } = await permitted(db, eventId, userId)
  const invitation = await db.groupInvitation.findFirst({
    where: { ...(input.token ? { tokenHash: tokenHash(input.token) } : { id: input.invitationId, recipientStudentId: student.id }),
      group: { eventId } },
    include: { group: { include: { members: { where: { status: 'ACTIVE' } } } } },
  })
  if (!invitation || invitation.group.eventId !== eventId || invitation.status !== 'PENDING') throw problem('Invitation is invalid or no longer active.', 404)
  if (!['FORMING','READY'].includes(invitation.group.status)) throw problem('This roommate group is no longer accepting members.', 409)
  const now = businessNow()
  if (invitation.expiresAt <= now) { await db.groupInvitation.update({ where: { id: invitation.id }, data: { status: 'EXPIRED' } }); throw problem('This invitation has expired.', 410) }
  if (invitation.recipientStudentId && invitation.recipientStudentId !== student.id) throw problem('Invitation is invalid or no longer active.', 404)
  if (!accept) {
    const declined = await db.groupInvitation.update({ where: { id: invitation.id }, data: { status: 'DECLINED', respondedAt: now } })
    await db.scheduledJob.updateMany({ where: { eventId, key: 'group-invitation:' + invitation.id, doneAt: null }, data: { doneAt: now } })
    await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_INVITATION_DECLINED', targetType: 'ROOMMATE_GROUP', targetId: invitation.groupId } })
    return declined
  }
  if (invitation.group.members.length >= invitation.group.targetSize) throw problem('This group is full.', 409)
  if (category(student.accommodationCategory) !== invitation.group.category) throw problem('This invitation is not available to your accommodation category.', 403)
  if (await db.groupMembership.count({ where: { eventId, studentId: student.id, status: 'ACTIVE' } })) throw problem('You already belong to an active roommate group.', 409)
  await db.groupMembership.create({ data: { eventId, groupId: invitation.groupId, studentId: student.id, consentAt: now } })
  await db.groupInvitation.update({ where: { id: invitation.id }, data: { status: 'ACCEPTED', recipientStudentId: student.id, respondedAt: now } })
  await db.scheduledJob.updateMany({ where: { eventId, key: 'group-invitation:' + invitation.id, doneAt: null }, data: { doneAt: now } })
  await db.roommateGroup.update({ where: { id: invitation.groupId }, data: { lastActivityAt: now } })
  const status = await refreshReadiness(db, invitation.groupId)
  if (status === 'READY') {
    const pending = await db.groupInvitation.findMany({ where: { groupId: invitation.groupId, status: 'PENDING' }, select: { id: true } })
    if (pending.length) {
      await db.groupInvitation.updateMany({ where: { id: { in: pending.map(item => item.id) }, status: 'PENDING' }, data: { status: 'CANCELLED', respondedAt: now } })
      await db.scheduledJob.updateMany({ where: { eventId, key: { in: pending.map(item => 'group-invitation:' + item.id) }, doneAt: null }, data: { doneAt: now } })
    }
  }
  await db.auditLog.create({ data: { immersionId: eventId, action: 'ROOMMATE_GROUP_JOINED', targetType: 'ROOMMATE_GROUP', targetId: invitation.groupId } })
  return { accepted: true, groupId: invitation.groupId, status }
}

export async function createProposal(db: Db, eventId: string, groupId: string, userId: string, raw: unknown) {
  const input = parse(proposalInput, raw)
  const { student } = await permitted(db, eventId, userId)
  const group = await groupFor(db, groupId, student.id)
  if (student.id !== group.leaderStudentId) throw problem('Only the group leader can propose bed assignments.', 403)
  if (!['READY','FORMING'].includes(group.status)) throw problem('This group cannot create a proposal in its current state.', 409)
  const startsAt = new Date(input.startsAt), endsAt = new Date(input.endsAt)
  if (startsAt >= endsAt) throw problem('The accommodation end must follow its start.', 400)
  const members = group.members.map(member => member.studentId).sort()
  if (input.assignments.length !== members.length || new Set(input.assignments.map(item => item.studentId)).size !== members.length || input.assignments.some(item => !members.includes(item.studentId)) || new Set(input.assignments.map(item => item.bedId)).size !== members.length) throw problem('Assign exactly one distinct bed to every active group member.', 400)
  for (const assignment of input.assignments) {
    const member = group.members.find(item => item.studentId === assignment.studentId)
    if (!member) throw problem('A group member assignment is missing.', 400)
    await assertBedAccommodationCategory(db, assignment.bedId, member.student.accommodationCategory)
  }
  const version = (await db.groupBookingProposal.aggregate({ where: { groupId }, _max: { version: true } }))._max.version ?? 0
  await db.groupBookingProposal.updateMany({ where: { groupId, status: { in: ['AWAITING_CONSENT','READY_FOR_HOLD'] } }, data: { status: 'CANCELLED' } })
  return db.groupBookingProposal.create({ data: { groupId, eventId, version: version + 1, createdByStudentId: student.id, startsAt, endsAt,
    assignments: { create: input.assignments.map(item => ({ studentId: item.studentId, bedId: item.bedId })) } }, include: { assignments: true } }).then(async proposal => {
      await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_PROPOSAL_CREATED', targetType: 'GROUP_BOOKING_PROPOSAL', targetId: proposal.id } })
      return proposal
    })
}

export async function groupRecommendations(db: Db, eventId: string, groupId: string, userId: string) {
  const { student } = await permitted(db, eventId, userId)
  const group = await groupFor(db as Db, groupId, student.id)
  const event = await db.immersionEvent.findUniqueOrThrow({ where: { id: eventId } })
  const start = event.accommodationStart ?? event.startsAt
  const end = event.accommodationEnd ?? event.endsAt
  const count = group.members.length
  const preference = await db.roommateGroupPreference.findUnique({ where: { groupId } })
  const capacityFilter = preference?.allowedCapacities.length ? Prisma.sql`AND r.capacity IN (${Prisma.join(preference.allowedCapacities)})` : Prisma.empty
  const rows = await db.$queryRaw<Array<{ roomId: string; roomNumber: string; capacity: number; floorId: string; floorLabel: string; blockName: string | null; hostelId: string; hostelName: string; beds: Array<{ bedId: string; label: string }> }>>`
    SELECT r.id AS "roomId", r.number AS "roomNumber", r.capacity, f.id AS "floorId", f.label AS "floorLabel", hb.name AS "blockName",
      h.id AS "hostelId", h.name AS "hostelName",
      json_agg(json_build_object('bedId', b.id, 'label', b.label) ORDER BY b.label) AS beds
    FROM "ImmersionBedAllocation" a
    JOIN "ImmersionAllocationOperational" op ON op.id=a.id
    JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
    JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
    WHERE a."eventId"=${eventId} AND a.active=true AND a.pool='GENERAL' AND a.category=${group.category} AND upper(trim(h.audience))=${group.category}
      AND a."startsAt" <= ${start.toISOString().slice(0,-1)}::timestamp AND a."endsAt" >= ${end.toISOString().slice(0,-1)}::timestamp AND NOT op.conflicted AND b.status='ACTIVE'
      AND NOT EXISTS (SELECT 1 FROM "StudentBooking" sb WHERE sb."bedId"=b.id AND sb."startsAt" < ${end.toISOString().slice(0,-1)}::timestamp AND sb."endsAt" > ${start.toISOString().slice(0,-1)}::timestamp
        AND (sb.status='CONFIRMED' OR (sb.status='HOLD' AND sb."holdExpiresAt" > ${businessNow()})))
      AND NOT EXISTS (SELECT 1 FROM "BedReservation" br WHERE br."bedId"=b.id AND br."cancelledAt" IS NULL AND br."startsAt" < ${end.toISOString().slice(0,-1)}::timestamp AND br."endsAt" > ${start.toISOString().slice(0,-1)}::timestamp)
      ${capacityFilter}
    GROUP BY r.id, r.number, r.capacity, f.id, f.label, f.level, hb.name, h.id, h.name
    HAVING count(b.id) > 0
    ORDER BY h.name, hb.name NULLS FIRST, f.level, r.number
    LIMIT 2000
  `
  const roomList = rows.map(row => ({ ...row, beds: row.beds.slice(0, row.capacity) }))
  const candidates: Array<{ id: string; rooms: typeof roomList; beds: Array<{ bedId: string; label: string }>; reason: string }> = []
  for (const room of roomList.filter(room => room.beds.length >= count)) {
    candidates.push({ id: room.roomId, rooms: [room], beds: room.beds.slice(0, count), reason: `One room has ${room.beds.length} currently eligible beds for ${count} members.` })
  }
  if (preference?.allowSplit && count > 1) {
    const clusters = new Map<string, typeof roomList>()
    for (const room of roomList) {
      const key = preference.sameFloor ? room.floorId : room.hostelId
      const cluster = clusters.get(key) ?? []
      cluster.push(room)
      clusters.set(key, cluster)
    }
    for (const cluster of clusters.values()) {
      cluster.sort((a,b) => b.beds.length - a.beds.length || a.hostelName.localeCompare(b.hostelName) || a.roomNumber.localeCompare(b.roomNumber))
      if (cluster.some(room => room.beds.length >= count)) continue
      const selected: typeof roomList = []
      let beds: Array<{ bedId: string; label: string }> = []
      for (const room of cluster) {
        if (beds.length >= count) break
        selected.push(room)
        beds = [...beds, ...room.beds.slice(0, count - beds.length)]
      }
      if (beds.length >= count && selected.length > 1) candidates.push({ id: 'split:' + selected.map(room => room.roomId).join(':'), rooms: selected, beds: beds.slice(0,count),
        reason: `${selected.length} rooms ${preference.sameFloor ? 'on the same floor' : 'in the same hostel'} have enough eligible beds; no room adjacency is assumed.` })
    }
  }
  candidates.sort((a,b) => a.rooms.length - b.rooms.length
    || Number(!!preference?.preferredHostelId && b.rooms.every(room => room.hostelId === preference.preferredHostelId)) - Number(!!preference?.preferredHostelId && a.rooms.every(room => room.hostelId === preference.preferredHostelId))
    || a.rooms[0].hostelName.localeCompare(b.rooms[0].hostelName) || a.rooms[0].roomNumber.localeCompare(b.rooms[0].roomNumber))
  return { interval: '[start, end)', startsAt: start, endsAt: end,
    members: group.members.map(member => ({ studentId: member.studentId, registrationNo: member.student.registrationNo })),
    recommendations: candidates.slice(0,100).map(candidate => ({ ...candidate, hostelName: candidate.rooms[0].hostelName, floorLabel: candidate.rooms[0].floorLabel })) }
}

export async function consentProposal(db: Db, eventId: string, proposalId: string, userId: string, decision: 'APPROVED'|'REJECTED') {
  const { student } = await permitted(db, eventId, userId)
  const proposal = await db.groupBookingProposal.findFirst({ where: { id: proposalId, eventId }, include: { group: { include: { members: { where: { status: 'ACTIVE' } } } }, assignments: true } })
  if (!proposal || !proposal.group.members.some(member => member.studentId === student.id)) throw problem('Proposal not found.', 404)
  if (proposal.status !== 'AWAITING_CONSENT' && proposal.status !== 'READY_FOR_HOLD') throw problem('This proposal is no longer accepting consent.', 409)
  await db.groupBookingConsent.upsert({ where: { proposalId_studentId: { proposalId, studentId: student.id } }, create: { proposalId, studentId: student.id, decision }, update: { decision, reason: null, decidedAt: businessNow() } })
  const all = await db.groupBookingConsent.findMany({ where: { proposalId }, select: { studentId: true, decision: true } })
  const ready = decision === 'APPROVED' && proposal.group.members.every(member => all.some(consent => consent.studentId === member.studentId && consent.decision === 'APPROVED'))
  const rejected = decision === 'REJECTED'
  await db.groupBookingProposal.update({ where: { id: proposalId }, data: { status: rejected ? 'REJECTED' : ready ? 'READY_FOR_HOLD' : 'AWAITING_CONSENT' } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_PROPOSAL_' + decision, targetType: 'GROUP_BOOKING_PROPOSAL', targetId: proposalId } })
  return { proposalId, decision, allApproved: ready }
}

async function validateMember(db: Db, eventId: string, studentId: string, now: Date) {
  const student = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, include: { eligibility: { where: { eventId } }, registrations: { where: { eventId } }, batch: true } })
  const event = await db.immersionEvent.findUniqueOrThrow({ where: { id: eventId } })
  const eligibility = student.eligibility[0]
  const registration = student.registrations[0]
  if (!eligibility || !['ELIGIBLE','MANUALLY_APPROVED'].includes(eligibility.state) || student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('A group member is no longer eligible to book.', 403)
  if (!registration || registration.attendance !== 'ATTENDING' || !registration.accommodation) throw problem('Every member must confirm attendance and request accommodation.', 403)
  const policy = await db.bookingPolicy.findUnique({ where: { eventId }, select: { settings: true } })
  const cfg = settings(policy?.settings ?? null)
  if (!cfg.enabled) throw problem('Roommate groups are disabled for this immersion.', 403)
  if (!event.bookingOpen || !event.bookingClose || now < event.bookingOpen || now >= event.bookingClose) throw problem('The booking window is closed.', 409)
  const window = await effectiveWindow(db, event, studentId, student.batchId, now)
  if (!window || now < window.startsAt || now >= window.endsAt || window.phase !== 'ACTIVE') throw problem('A member booking window is not currently open.', 403)
  return { student, event, cfg, window }
}

export async function placeGroupHold(db: Db, eventId: string, groupId: string, userId: string, now = businessNow()) {
  const leader = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!leader) throw problem('Student profile not found.', 404)
  const group = await groupFor(db, groupId, leader.id)
  if (group.leaderStudentId !== leader.id) throw problem('Only the group leader can start a group booking.', 403)
  const existing = await db.groupBookingProposal.findFirst({ where: { groupId, eventId, status: 'HOLD_ACTIVE' }, orderBy: { version: 'desc' } })
  if (existing) {
    const bookings = await db.studentBooking.findMany({ where: { groupId, proposalId: existing.id }, select: { id: true, status: true, bedId: true, studentId: true, holdExpiresAt: true } })
    if (bookings.length && bookings.every(booking => booking.status === 'HOLD' && booking.holdExpiresAt && booking.holdExpiresAt > now)) return { groupId, proposalId: existing.id, holdExpiresAt: bookings[0].holdExpiresAt, bookings }
    if (bookings.length && bookings.every(booking => booking.status === 'EXPIRED' || (booking.status === 'HOLD' && booking.holdExpiresAt && booking.holdExpiresAt <= now))) {
      const expiredIds = bookings.filter(booking => booking.status === 'HOLD').map(booking => booking.id)
      if (expiredIds.length) {
        await db.studentBooking.updateMany({ where: { id: { in: expiredIds }, status: 'HOLD' }, data: { status: 'EXPIRED' } })
        await db.studentBookingHistory.createMany({ data: expiredIds.map(bookingId => ({ bookingId, from: 'HOLD' as const, to: 'EXPIRED' as const, reason: 'Group hold expiration' })) })
      }
      await db.groupBookingProposal.update({ where: { id: existing.id }, data: { status: 'READY_FOR_HOLD' } })
      await db.roommateGroup.update({ where: { id: groupId }, data: { status: 'READY', lastActivityAt: now } })
    }
  }
  const proposal = await db.groupBookingProposal.findFirst({ where: { groupId, eventId, status: 'READY_FOR_HOLD' }, orderBy: { version: 'desc' }, include: { assignments: true, consents: true } })
  if (!proposal || group.members.some(member => !proposal.consents.some(consent => consent.studentId === member.studentId && consent.decision === 'APPROVED'))) throw problem('Every active member must approve the current proposal version.', 409)
  const groupSizeLimit = Math.min(group.targetSize, settings((await db.bookingPolicy.findUnique({ where: { eventId } }))?.settings ?? null).maxSize)
  if (group.members.length !== groupSizeLimit) throw problem('The group must meet its selected target size before booking.', 409)
  if (proposal.assignments.length !== group.members.length) throw problem('The proposal no longer matches the active group.', 409)
  const bookings: string[] = []
  let expiry = new Date(now.getTime() + 5 * 60_000)
  for (const member of group.members) {
    const { student, event, cfg, window } = await validateMember(db, eventId, member.studentId, now)
    const assignment = proposal.assignments.find(item => item.studentId === member.studentId)
    if (!assignment) throw problem('A member assignment is missing.', 409)
    const allocation = await db.immersionBedAllocation.findFirst({ where: { eventId, bedId: assignment.bedId, active: true, pool: 'GENERAL', category: category(student.accommodationCategory), startsAt: { lte: proposal.startsAt }, endsAt: { gte: proposal.endsAt }, bed: { status: 'ACTIVE' } } })
    if (!allocation) throw problem('A proposed bed is unavailable for a group member.', 409)
    await assertBedAccommodationCategory(db, assignment.bedId, student.accommodationCategory)
    const operational = await db.$queryRaw<Array<{ conflicted: boolean }>>`SELECT conflicted FROM "ImmersionAllocationOperational" WHERE id=${allocation.id}`
    if (!operational.length || operational[0].conflicted) throw problem('A proposed bed is restricted or under maintenance.', 409)
    const conflictingClaims = await db.studentBooking.count({ where: {
      studentId: student.id, status: { in: ['HOLD','CONFIRMED'] }, startsAt: { lt: proposal.endsAt }, endsAt: { gt: proposal.startsAt },
      OR: [{ status: 'CONFIRMED' }, { holdExpiresAt: { gt: now } }],
    } })
    if (conflictingClaims) throw problem('A group member already has a conflicting accommodation claim.', 409)
    const active = await db.studentBooking.count({ where: { eventId, studentId: student.id, status: { in: ['HOLD','CONFIRMED'] } } })
    if (active) throw problem('A group member already has an active accommodation booking.', 409)
    expiry = new Date(Math.min(expiry.getTime(), window.endsAt.getTime(), event.bookingClose!.getTime(), now.getTime() + cfg.holdMinutes * 60_000))
    const booking = await db.studentBooking.create({ data: { eventId, studentId: student.id, bedId: assignment.bedId, groupId, proposalId: proposal.id, startsAt: proposal.startsAt, endsAt: proposal.endsAt, holdExpiresAt: expiry, idempotencyKey: randomUUID() } })
    bookings.push(booking.id)
  }
  await db.studentBooking.updateMany({ where: { id: { in: bookings } }, data: { holdExpiresAt: expiry } })
  for (const bookingId of bookings) {
    await db.studentBookingHistory.create({ data: { bookingId, actorId: userId, to: 'HOLD', reason: `Group proposal v${proposal.version}` } })
    await db.scheduledJob.create({ data: { eventId, key: 'booking-hold:' + bookingId, runAt: expiry, payload: { kind: 'booking-hold-expire', bookingId } } })
  }
  await db.groupBookingProposal.update({ where: { id: proposal.id }, data: { status: 'HOLD_ACTIVE' } })
  await db.roommateGroup.update({ where: { id: groupId }, data: { status: 'BOOKING_IN_PROGRESS', lastActivityAt: now } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_HOLD_CREATED', targetType: 'ROOMMATE_GROUP', targetId: groupId } })
  return { groupId, proposalId: proposal.id, holdExpiresAt: expiry, bookings: await db.studentBooking.findMany({ where: { id: { in: bookings } }, select: { id: true, status: true, bedId: true, studentId: true, holdExpiresAt: true } }) }
}

export async function confirmGroup(db: Db, eventId: string, groupId: string, userId: string, acknowledged: boolean, now = businessNow()) {
  if (!acknowledged) throw problem('Acknowledge the accommodation instructions before confirming.', 400)
  const student = await db.studentProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!student) throw problem('Student profile not found.', 404)
  const group = await groupFor(db, groupId, student.id)
  if (group.leaderStudentId !== student.id) throw problem('Only the group leader can confirm the group booking.', 403)
  if (group.status === 'BOOKED') {
    const claims = await db.studentBooking.findMany({ where: { groupId, status: 'CONFIRMED' }, select: { id: true, reference: true, studentId: true, bedId: true, startsAt: true, endsAt: true } })
    if (claims.length) return { groupId, status: 'CONFIRMED', bookings: claims }
  }
  const proposal = await db.groupBookingProposal.findFirst({ where: { groupId, eventId, status: 'HOLD_ACTIVE' }, orderBy: { version: 'desc' }, include: { assignments: true, consents: true } })
  if (!proposal || group.members.some(member => !proposal.consents.some(consent => consent.studentId === member.studentId && consent.decision === 'APPROVED'))) throw problem('The current proposal is not fully approved.', 409)
  const claims = await db.studentBooking.findMany({ where: { groupId, proposalId: proposal.id, status: 'HOLD' }, orderBy: { studentId: 'asc' } })
  if (claims.length !== group.members.length || claims.some(claim => claim.status !== 'HOLD' || !claim.holdExpiresAt || claim.holdExpiresAt <= now)) throw problem('The group hold expired or no longer matches its members.', 409)
  for (const claim of claims) {
    const { student: member } = await validateMember(db, eventId, claim.studentId, now)
    const assigned = await db.proposedBedAssignment.findFirst({ where: { proposalId: proposal.id, studentId: claim.studentId, bedId: claim.bedId } })
    const allocation = await db.immersionBedAllocation.findFirst({ where: { eventId, bedId: claim.bedId, active: true, pool: 'GENERAL', category: category(member.accommodationCategory), startsAt: { lte: proposal.startsAt }, endsAt: { gte: proposal.endsAt }, bed: { status: 'ACTIVE' } } })
    if (!assigned || !allocation) throw problem('A group bed allocation changed after the hold was created.', 409)
    await assertBedAccommodationCategory(db, claim.bedId, member.accommodationCategory)
    const operational = await db.$queryRaw<Array<{ conflicted: boolean }>>`SELECT conflicted FROM "ImmersionAllocationOperational" WHERE "eventId"=${eventId} AND "bedId"=${claim.bedId}`
    if (!operational.length || operational[0].conflicted) throw problem('A bed is no longer operationally available.', 409)
  }
  const confirmed = []
  for (const claim of claims) {
    const reference = 'CS-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
    const row = await db.studentBooking.update({ where: { id: claim.id }, data: { status: 'CONFIRMED', holdExpiresAt: null, reference, rulesAcknowledgedAt: now } })
    confirmed.push(row)
    if (row.phaseId) {
      const memberProfile = await db.studentProfile.findUniqueOrThrow({ where: { id: row.studentId }, select: { userId: true } })
      await issueDigitalPass(db, memberProfile.userId, row.id)
    }
    await db.studentBookingHistory.create({ data: { bookingId: claim.id, actorId: userId, from: 'HOLD', to: 'CONFIRMED', reason: `Group proposal v${proposal.version}` } })
    await db.scheduledJob.updateMany({ where: { eventId, key: 'booking-hold:' + claim.id, doneAt: null }, data: { doneAt: now } })
    const profile = await db.studentProfile.findUniqueOrThrow({ where: { id: claim.studentId }, select: { userId: true } })
    await db.notification.createMany({ data: [{ eventId, userId: profile.userId, key: 'group-booking-confirmed:' + claim.id, title: 'Group accommodation confirmed', body: 'Your roommate group accommodation is confirmed.' }], skipDuplicates: true })
  }
  await db.groupBookingProposal.update({ where: { id: proposal.id }, data: { status: 'CONFIRMED' } })
  await db.roommateGroup.update({ where: { id: groupId }, data: { status: 'BOOKED', lastActivityAt: now } })
  await db.auditLog.create({ data: { actorId: userId, immersionId: eventId, action: 'ROOMMATE_GROUP_BOOKING_CONFIRMED', targetType: 'ROOMMATE_GROUP', targetId: groupId } })
  return { groupId, status: 'CONFIRMED', bookings: confirmed.map(({ id, reference, studentId, bedId, startsAt, endsAt }) => ({ id, reference, studentId, bedId, startsAt, endsAt })) }
}

