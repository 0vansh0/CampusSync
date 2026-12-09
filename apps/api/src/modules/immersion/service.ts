import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { id, parse } from '../inventory/validation.js'
import type { Db } from '../inventory/core.js'
import { approval, auditEvent, draftSchema, eligibleStates, eventById, hash, instant, lifecycle, policySchema, problem, terminal, text, type Event, type Life } from './model.js'
import { academicContext, assertProtectedRelease, category, prepareRelease } from './release.js'
import { businessNow } from './business-clock.js'
import { offerNextPhaseWaitlist, resolveWaitlistOffer } from './waitlist.js'
import { expireRoomSwap } from './accommodation-requests.js'

export async function saveDraft(db: Db, actor: string, raw: unknown, event?: Event) {
  const config = parse(draftSchema, raw)
  const programme = await academicContext(db, config)
  const timezone = config.timezone ?? programme.institute.timezone
  if (event && event.status !== 'DRAFT') {
    if (terminal.some(status => status === event.status) || ['CHECK_IN_OPEN','IN_PROGRESS'].includes(event.status)) throw problem('This immersion can no longer stage release changes.')
    if (event.programmeId !== config.programmeId) throw problem('The programme cannot change after publication.')
    return db.immersionEvent.update({ where: { id: event.id }, data: { draft: config } })
  }
  const now = new Date()
  const data = {
    name: config.name, programmeId: config.programmeId, timezone, draft: config,
    academicSessionId: config.sessionId ?? null, semesterId: config.semesterId ?? null,
    location: config.location ?? 'Campus location to be confirmed',
    description: config.description ?? '',
  }
  if (event) return db.immersionEvent.update({ where: { id: event.id }, data })
  const record = await db.immersionEvent.create({ data: { ...data, managed: true, isDemo: programme.institute.isDemo, createdById: actor, startsAt: now, endsAt: now } })
  await auditEvent(db, actor, record.id, 'IMMERSION_DRAFT_CREATED')
  return record
}

export async function releasePreview(db: Db, event: Event) {
  const draft = parse(draftSchema, event.draft)
  const plan = await prepareRelease(db, event, draft)
  const bedCount = plan.beds.length
  return { token: plan.token, counts: plan.counts, beds: plan.beds.slice(0, 100), bedCount,
    conflictCount: plan.conflicts.length, conflicts: plan.conflicts.slice(0, 150), errors: plan.errors, warnings: plan.warnings,
    pending: plan.candidates.filter(candidate => candidate.state === 'PENDING_VERIFICATION').length }
}

export async function notify(db: Db, eventId: string, key: string, title: string, body: string, batchId?: string | null, students?: string[]) {
  await db.$executeRaw`
    INSERT INTO "Notification" (id,"eventId","userId",key,title,body)
    SELECT md5(${eventId} || ':' || s."userId" || ':' || ${key}),${eventId},s."userId",${key},${title},${body}
    FROM "ImmersionEligibility" e JOIN "StudentProfile" s ON s.id=e."studentId"
    WHERE e."eventId"=${eventId} AND e.state IN ('ELIGIBLE','MANUALLY_APPROVED')
      AND (${batchId ?? null}::text IS NULL OR s."batchId"=${batchId ?? null})
      ${students?.length ? Prisma.sql`AND s.id IN (${Prisma.join(students)})` : Prisma.empty}
    ON CONFLICT ("eventId","userId",key) DO NOTHING
  `
}

async function queue(db: Db, event: Event) {
  await db.scheduledJob.deleteMany({ where: { eventId: event.id, doneAt: null, key: { not: { startsWith: 'announcement:' } } } })
  const entries = [
    ['booking-open', event.bookingOpen], ['booking-close', event.bookingClose], ['check-in', event.checkInOpen],
    ['arrival', event.startsAt], ['departure', event.endsAt], ['registration-deadline', event.registrationDeadline],
  ] as const
  await db.scheduledJob.createMany({ skipDuplicates: true, data: entries.flatMap(([key, runAt]) => runAt ? [{
    eventId: event.id, key: key + ':' + runAt.toISOString(), runAt, payload: { kind: key },
  }] : []) })
}

export async function publish(db: Db, event: Event, actor: string, raw: unknown) {
  const input = parse(approval, raw)
  const signature = hash(input)
  const previous = await db.immersionCommand.findUnique({ where: { eventId_actorId_key: { eventId: event.id, actorId: actor, key: input.key } } })
  if (previous) {
    if (previous.hash !== signature) throw problem('This confirmation key was already used for another request.')
    return previous.result
  }
  if (!['DRAFT','PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED'].includes(event.status)) throw problem('Inventory may only be released before check-in.')
  if (event.releasedAt && !input.reason) throw problem('Enter a reason to confirm changes to published inventory.', 400)
  const draft = parse(draftSchema, event.draft)
  const plan = await prepareRelease(db, event, draft)
  if (plan.errors.length) throw problem(plan.errors.join(' '))
  if (plan.token !== input.token) throw problem('Inventory or eligibility changed. Run the preview again.')
  await assertProtectedRelease(db, event, plan)
  if (event.releasedAt) {
    const protectedBookings = await db.studentBooking.findMany({ where: { eventId: event.id, OR: [
      { status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: businessNow() } },
    ] }, select: { bedId: true, startsAt: true, endsAt: true } })
    const nextBedSet = new Map(plan.beds.map(bed => [bed.id, bed]))
    if (protectedBookings.some(booking => {
      const nextBed = nextBedSet.get(booking.bedId)
      return !nextBed || nextBed.pool !== 'GENERAL' || +booking.startsAt !== +plan.schedule.accommodationStart || +booking.endsAt !== +plan.schedule.accommodationEnd
    })) throw problem('Resolve active student holds or reservations before changing their released beds or accommodation dates.')
    const existingWindows = await db.bookingWindow.count({ where: { eventId: event.id, OR: [{ startsAt: { lt: plan.schedule.bookingOpen } }, { endsAt: { gt: plan.schedule.bookingClose } }] } })
    if (existingWindows) throw problem('The updated schedule would invalidate an existing booking window.')
    const invalidRegistration = await db.immersionRegistration.count({ where: { eventId: event.id, OR: [{ arrival: { lt: plan.schedule.accommodationStart } }, { departure: { gt: plan.schedule.accommodationEnd } }] } })
    if (invalidRegistration) throw problem('The updated accommodation dates would invalidate a registered campus stay.')
    const registered = await db.immersionRegistration.findMany({ where: { eventId: event.id, attendance: 'ATTENDING' }, select: { studentId: true, accommodation: true, student: { select: { accommodationCategory: true } } } })
    const demand = new Map<string, number>()
    const eligibles = new Set(plan.candidates.filter(candidate => eligibleStates.some(state => state === candidate.state)).map(candidate => candidate.id))
    for (const row of registered) {
      if (!eligibles.has(row.studentId)) throw problem('The updated eligibility would remove an attending student.')
      if (row.accommodation) {
        const key = category(row.student.accommodationCategory)
        demand.set(key, (demand.get(key) ?? 0) + 1)
      }
    }
    if ([...demand].some(([key, value]) => (plan.counts.find(row => row.category === key)?.bookable ?? 0) < value)) {
      throw problem('The updated release would leave confirmed accommodation requests unsupported.')
    }
  }

  const selected = new Set(plan.beds.map(bed => bed.id))
  if (event.releasedAt) {
    const old = await db.immersionBedAllocation.findMany({ where: { eventId: event.id, active: true }, select: { id: true, bedId: true } })
    const removed = old.filter(row => !selected.has(row.bedId)).map(row => row.id)
    for (let offset = 0; offset < removed.length; offset += 1000) await db.immersionBedAllocation.updateMany({ where: { id: { in: removed.slice(offset, offset + 1000) } }, data: { active: false } })
  }
  for (let offset = 0; offset < plan.beds.length; offset += 1000) {
    const rows = plan.beds.slice(offset, offset + 1000).map(bed => Prisma.sql`(
      md5(${event.id} || ':' || ${bed.id}), ${event.id}, ${bed.id}, ${plan.schedule.accommodationStart.toISOString().slice(0, -1)}::timestamp, ${plan.schedule.accommodationEnd.toISOString().slice(0, -1)}::timestamp,
      ${bed.category}, ${bed.pool}::"InventoryPool", true, now() AT TIME ZONE 'UTC')`)
    await db.$executeRaw`INSERT INTO "ImmersionBedAllocation" (id,"eventId","bedId","startsAt","endsAt",category,pool,active,"updatedAt")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("eventId","bedId") DO UPDATE SET "startsAt"=excluded."startsAt","endsAt"=excluded."endsAt",
        category=excluded.category,pool=excluded.pool,active=true,"updatedAt"=excluded."updatedAt"`
  }
  await db.immersionBatch.deleteMany({ where: { eventId: event.id } })
  if (draft.batchIds?.length) await db.immersionBatch.createMany({ data: [...new Set(draft.batchIds)].map(batchId => ({ eventId: event.id, batchId })) })
  await db.immersionEligibility.updateMany({ where: { eventId: event.id, manual: false }, data: { state: 'INELIGIBLE', reason: 'Outside the current published academic rules' } })
  for (let offset = 0; offset < plan.candidates.length; offset += 1000) {
    const rows = plan.candidates.slice(offset, offset + 1000).filter(candidate => !candidate.manual).map(candidate => Prisma.sql`(
      ${event.id}, ${candidate.id}, ${candidate.state}::"EligibilityStatus", ${candidate.state === 'ELIGIBLE' ? 'Matches verified academic eligibility' : candidate.state === 'PENDING_VERIFICATION' ? 'Verification required' : 'Academic or verification status is ineligible'}, now() AT TIME ZONE 'UTC')`)
    if (rows.length) await db.$executeRaw`INSERT INTO "ImmersionEligibility" ("eventId","studentId",state,reason,"updatedAt")
      VALUES ${Prisma.join(rows)} ON CONFLICT ("eventId","studentId") DO UPDATE SET state=excluded.state,reason=excluded.reason,"updatedAt"=excluded."updatedAt"
      WHERE NOT "ImmersionEligibility".manual`
  }
  const booking = policySchema.parse(draft.policy ?? {})
  await db.bookingPolicy.upsert({ where: { eventId: event.id }, create: { eventId: event.id, mode: booking.mode, settings: booking }, update: { mode: booking.mode, settings: booking } })
  const { arrival, departure, ...schedule } = plan.schedule
  const record = await db.immersionEvent.update({ where: { id: event.id }, data: {
    ...schedule, startsAt: arrival, endsAt: departure, name: draft.name, description: draft.description ?? '',
    instructions: draft.instructions ?? '', emergencyContact: draft.emergencyContact ?? '',
    timezone: draft.timezone ?? plan.programme.institute.timezone, location: draft.location ?? event.location,
    academicSessionId: draft.sessionId, semesterId: draft.semesterId, expectedAttendance: draft.expectedAttendance ?? 0,
    status: event.status === 'DRAFT' ? 'PUBLISHED' : event.status, releasedAt: event.releasedAt ?? new Date(),
  } })
  await queue(db, record)
  await auditEvent(db, actor, event.id, event.releasedAt ? 'IMMERSION_RELEASE_REVISED' : 'IMMERSION_PUBLISHED', input.reason)
  if (!event.releasedAt) {
    await notify(db, event.id, 'published', 'Campus immersion published', record.name)
    if (record.registrationDeadline && record.registrationDeadline > new Date()) {
      await notify(db, event.id, 'registration-open', 'Campus attendance registration open', record.name)
    }
  } else {
    await notify(db, event.id, 'release:' + input.key, 'Accommodation options updated', record.name)
    if (+record.bookingOpen! !== +event.bookingOpen! || +record.bookingClose! !== +event.bookingClose!) {
      await notify(db, event.id, 'booking:' + input.key, 'Booking schedule updated', record.name)
    }
  }
  const result = { id: event.id, status: record.status, released: plan.beds.length }
  await db.immersionCommand.create({ data: { eventId: event.id, actorId: actor, key: input.key, hash: signature, result } })
  return result
}

const next: Partial<Record<Life, Life>> = {
  PUBLISHED: 'BOOKING_OPEN', BOOKING_OPEN: 'BOOKING_CLOSED', BOOKING_CLOSED: 'CHECK_IN_OPEN',
  CHECK_IN_OPEN: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED',
}
export const lifecycleInput = z.object({ status: z.enum(lifecycle), reason: text(500) }).strict()

export async function transition(db: Db, event: Event, to: Life, actor: string | null, reason: string) {
  if (event.status === to) return event
  const allowed = next[event.status] === to || (to === 'CANCELLED' && !terminal.some(status => event.status === status) && event.status !== 'DRAFT')
    || (to === 'ARCHIVED' && ['DRAFT','COMPLETED','CANCELLED'].includes(event.status))
  if (!allowed) throw problem('That lifecycle transition is not permitted.')
  if (to === 'CANCELLED') {
    const studentClaims = await db.studentBooking.count({ where: { eventId: event.id, OR: [
      { status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: new Date() } },
    ] } })
    if (studentClaims) throw problem('Cancel or resolve active student bookings before cancelling this immersion.')
    const protectedBeds = await db.immersionBedAllocation.count({ where: { eventId: event.id, active: true, bed: { protections: { some: { releasedAt: null } } } } })
    if (protectedBeds) throw problem('Resolve the protected released beds before cancelling.')
    await db.immersionBedAllocation.updateMany({ where: { eventId: event.id, active: true }, data: { active: false } })
    await notify(db, event.id, 'cancelled', 'Campus immersion cancelled', event.name)
  }
  const result = await db.immersionEvent.update({ where: { id: event.id }, data: { status: to } })
  await auditEvent(db, actor, event.id, 'IMMERSION_' + to, reason)
  return result
}

function automaticTarget(event: Event, now: Date) {
  if (!event.releasedAt || terminal.some(status => status === event.status)) return null
  return event.endsAt <= now ? 'COMPLETED' : event.startsAt <= now ? 'IN_PROGRESS' : event.checkInOpen && event.checkInOpen <= now
    ? 'CHECK_IN_OPEN' : event.bookingClose && event.bookingClose <= now ? 'BOOKING_CLOSED'
    : event.bookingOpen && event.bookingOpen <= now ? 'BOOKING_OPEN' : 'PUBLISHED'
}

export async function dispatchJobs(db: Db, now = businessNow()) {
  const jobs = await db.scheduledJob.findMany({ where: { doneAt: null, runAt: { lte: now } }, take: 100, orderBy: [{ runAt: 'asc' }, { id: 'asc' }] })
  for (const job of jobs) {
    let event = await eventById(db, job.eventId)
    const payload = job.payload as { kind: string; announcementId?: string; bookingId?: string; invitationId?: string; offerId?: string; requestId?: string }
    if (payload.kind === 'waitlist-offer-expire' && payload.offerId) await resolveWaitlistOffer(db, payload.offerId, 'EXPIRED', now)
    if (payload.kind === 'waitlist-offer-reminder' && payload.offerId) {
      const offer = await db.waitlistOffer.findFirst({ where: { id: payload.offerId, status: 'PENDING' }, select: { id: true, expiresAt: true, entry: { select: { student: { select: { userId: true } } } }, phase: { select: { eventId: true, name: true } } } })
      if (offer && offer.expiresAt > now) await db.notification.createMany({ data: [{ eventId: offer.phase.eventId, userId: offer.entry.student.userId,
        key: 'waitlist-offer-reminder:' + offer.id, title: 'Waitlist offer expires soon', body: `Your ${offer.phase.name} offer expires at ${offer.expiresAt.toISOString()}. Review it before then.` }], skipDuplicates: true })
    }
    if (payload.kind === 'room-swap-expire' && payload.requestId) await expireRoomSwap(db, payload.requestId, now)
    if (payload.kind === 'group-invitation-expire' && payload.invitationId) {
      await db.groupInvitation.updateMany({ where: { id: payload.invitationId, status: 'PENDING', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
    }
    if (payload.kind === 'booking-hold-expire' && payload.bookingId) {
      const booking = await db.studentBooking.findUnique({ where: { id: payload.bookingId }, select: { groupId: true, proposalId: true, phaseId: true } })
      if (booking?.groupId && booking.proposalId) {
        const expiredRows = await db.studentBooking.findMany({ where: { groupId: booking.groupId, proposalId: booking.proposalId, status: 'HOLD', holdExpiresAt: { lte: now } }, select: { id: true } })
        if (expiredRows.length) {
          await db.studentBooking.updateMany({ where: { id: { in: expiredRows.map(row => row.id) }, status: 'HOLD' }, data: { status: 'EXPIRED' } })
          await db.studentBookingHistory.createMany({ data: expiredRows.map(row => ({ bookingId: row.id, from: 'HOLD' as const, to: 'EXPIRED' as const, reason: 'Group hold expiration' })) })
          await db.scheduledJob.updateMany({ where: { eventId: job.eventId, key: { in: expiredRows.map(row => 'booking-hold:' + row.id) }, doneAt: null }, data: { doneAt: now } })
        }
        const remaining = await db.studentBooking.count({ where: { groupId: booking.groupId, proposalId: booking.proposalId, status: 'HOLD', holdExpiresAt: { gt: now } } })
        if (!remaining) {
          await db.groupBookingProposal.updateMany({ where: { id: booking.proposalId, status: 'HOLD_ACTIVE' }, data: { status: 'READY_FOR_HOLD' } })
          await db.roommateGroup.updateMany({ where: { id: booking.groupId, status: 'BOOKING_IN_PROGRESS' }, data: { status: 'READY', lastActivityAt: now } })
        }
      } else {
        const expired = await db.studentBooking.updateMany({ where: { id: payload.bookingId, status: 'HOLD', holdExpiresAt: { lte: now } }, data: { status: 'EXPIRED' } })
        if (expired.count) {
          await db.studentBookingHistory.create({ data: { bookingId: payload.bookingId, from: 'HOLD', to: 'EXPIRED', reason: 'Hold expiration' } })
          if (booking?.phaseId) await offerNextPhaseWaitlist(db, booking.phaseId, now)
        }
      }
    }
    const target = automaticTarget(event, now)
    while (target && next[event.status] && lifecycle.indexOf(event.status) < lifecycle.indexOf(target)) {
      event = await transition(db, event, next[event.status]!, null, 'Scheduled transition')
    }
    if (event.releasedAt && !['CANCELLED','ARCHIVED'].includes(event.status)) {
      if (payload.kind === 'registration-deadline') await notify(db, event.id, job.key, 'Campus registration deadline reached', event.name)
      if (payload.kind === 'booking-open' && event.bookingOpen && event.bookingClose && event.bookingClose > now) {
        await notify(db, event.id, job.key, 'Booking window begins', 'The accommodation booking window is open. Sign in to review your eligibility and current availability.')
      }
      if (payload.kind === 'announcement' && payload.announcementId) {
        const ann = await db.announcement.findUnique({ where: { id: payload.announcementId } })
        if (ann?.status === 'SCHEDULED' && ann.publishAt && ann.publishAt <= now) {
          await db.announcement.update({ where: { id: ann.id }, data: { status: 'PUBLISHED' } })
          await notify(db, event.id, 'announcement:' + ann.id, ann.title, ann.body, ann.batchId)
          await auditEvent(db, null, event.id, 'IMMERSION_ANNOUNCEMENT_PUBLISHED', ann.title)
        }
      }
    }
    await db.scheduledJob.update({ where: { id: job.id }, data: { doneAt: now } })
  }
  return jobs.length
}

export async function studentAccess(db: Db, eventId: string, userId: string) {
  const eligibility = await db.immersionEligibility.findFirst({
    where: { eventId, student: { userId }, state: { in: [...eligibleStates] }, event: { managed: true, releasedAt: { not: null }, status: { not: 'DRAFT' } } },
    include: { event: true, student: { select: { id: true, batchId: true, accommodationCategory: true, verification: true, academicStatus: true, userId: true } } },
  })
  if (!eligibility) throw problem('Immersion not found.', 404)
  return eligibility
}

export const registerInput = z.object({
  attendance: z.enum(['ATTENDING','NOT_ATTENDING','UNDECIDED']),
  accommodation: z.boolean(), arrival: instant.nullable().optional(), departure: instant.nullable().optional(),
  request: z.string().trim().max(500).nullable().optional(),
}).strict()

export async function register(db: Db, event: Event, studentId: string, raw: unknown, override?: { actor: string; reason: string }) {
  if (!event.releasedAt || ['DRAFT','CANCELLED','ARCHIVED'].includes(event.status) || (!override && (!event.registrationDeadline || businessNow() >= event.registrationDeadline || event.status === 'COMPLETED'))) {
    throw problem('Registration is closed.')
  }
  const record = await db.immersionEligibility.findUnique({ where: { eventId_studentId: { eventId: event.id, studentId } }, select: { state: true } })
  if (!record || !eligibleStates.some(value => value === record.state)) throw problem('Student is not eligible.', 404)
  const input = parse(registerInput, raw)
  const arrival = input.arrival ? new Date(input.arrival) : null
  const departure = input.departure ? new Date(input.departure) : null
  if ((arrival && departure && arrival >= departure) || (arrival && event.accommodationStart && arrival < event.accommodationStart)
    || (departure && event.accommodationEnd && departure > event.accommodationEnd)
    || (arrival && event.accommodationEnd && arrival >= event.accommodationEnd)
    || (departure && event.accommodationStart && departure <= event.accommodationStart)) throw problem('Enter arrival and departure within the immersion stay.', 400)
  if (input.attendance !== 'ATTENDING' && (input.accommodation || arrival || departure || input.request)) throw problem('Accommodation and travel details require an attending response.', 400)
  const data = { attendance: input.attendance, accommodation: input.accommodation, arrival, departure, request: input.request ?? null }
  if (override) await auditEvent(db, override.actor, event.id, 'IMMERSION_ATTENDANCE_OVERRIDDEN', override.reason)
  return db.immersionRegistration.upsert({ where: { eventId_studentId: { eventId: event.id, studentId } }, create: { eventId: event.id, studentId, ...data }, update: data })
}

const windowSchema = z.object({ batchId: id.optional(), studentId: id.optional(), studentIds: z.array(id).min(1).max(150).optional(),
  groupKey: text(80).optional(), reason: text(500).optional(), startsAt: instant, endsAt: instant,
}).strict().refine(value => Number(!!value.batchId) + Number(!!value.studentId) + Number(!!value.studentIds) <= 1
  && !!value.groupKey === !!value.studentIds && (!value.studentId || !!value.reason), 'Use one target and provide a reason for a student exception')

export async function createWindow(db: Db, actor: string, event: Event, raw: unknown) {
  const data = parse(windowSchema, raw)
  const start = new Date(data.startsAt)
  const end = new Date(data.endsAt)
  if (!event.bookingOpen || !event.bookingClose || start < event.bookingOpen || end > event.bookingClose || start >= end || terminal.some(status => status === event.status)) {
    throw problem('Windows must fall inside the immersion booking period.', 400)
  }
  if (data.batchId) {
    const batch = await db.batch.findFirst({ where: { id: data.batchId, programmeId: event.programmeId, archivedAt: null } })
    const assigned = await db.immersionBatch.count({ where: { eventId: event.id } })
    const selected = batch && await db.immersionBatch.findUnique({ where: { eventId_batchId: { eventId: event.id, batchId: batch.id } } })
    if (!batch || (assigned && !selected)) throw problem('Choose an eligible batch.', 400)
  }
  const students = [...new Set(data.studentIds ?? (data.studentId ? [data.studentId] : []))]
  if (students.length && students.length !== await db.immersionEligibility.count({ where: { eventId: event.id, studentId: { in: students }, state: { in: [...eligibleStates] } } })) {
    throw problem('Choose eligible students for the window.', 400)
  }
  const where = { eventId: event.id, batchId: data.batchId ?? null, studentId: students.length ? { in: students } : null,
    groupKey: data.groupKey ? { not: null } : null, startsAt: { lt: end }, endsAt: { gt: start } }
  if (await db.bookingWindow.count({ where })) throw problem('This window overlaps another rule at the same priority.')
  const result = await db.bookingWindow.createMany({ data: (students.length ? students : [null]).map(studentId => ({
    eventId: event.id, studentId, batchId: data.batchId, groupKey: data.groupKey, reason: data.reason, startsAt: start, endsAt: end,
  })) })
  await auditEvent(db, actor, event.id, 'IMMERSION_BOOKING_WINDOW_CREATED', data.reason)
  await notify(db, event.id, 'window:' + crypto.randomUUID(), 'Booking schedule updated', event.name, data.batchId, students)
  return result
}

export async function effectiveWindow(db: Db | PrismaClient, event: Event, studentId: string, batchId: string, now = businessNow()) {
  if (!event.bookingOpen || !event.bookingClose) return null
  const rows = await db.bookingWindow.findMany({ where: { eventId: event.id,
    OR: [{ studentId }, { batchId, studentId: null }, { batchId: null, studentId: null }] }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] })
  const priority = (window: typeof rows[number]) => window.studentId ? (window.groupKey ? 3 : 4) : window.batchId ? 2 : 1
  const highest = Math.max(0, ...rows.map(priority))
  const windows = rows.filter(window => priority(window) === highest)
  const result = windows.find(window => window.endsAt > now) ?? windows.at(-1) ?? { startsAt: event.bookingOpen, endsAt: event.bookingClose }
  return { startsAt: result.startsAt, endsAt: result.endsAt, phase: now >= result.endsAt || ['BOOKING_CLOSED','CHECK_IN_OPEN','IN_PROGRESS',...terminal].some(status => status === event.status)
    ? 'CLOSED' : now >= result.startsAt ? 'ACTIVE' : 'UPCOMING' }
}

export async function studentDetail(db: Db, eventId: string, userId: string) {
  const { event, student } = await studentAccess(db, eventId, userId)
  const [registration, window, announcements, options] = await Promise.all([
    db.immersionRegistration.findUnique({ where: { eventId_studentId: { eventId, studentId: student.id } } }),
    effectiveWindow(db, event, student.id, student.batchId),
    db.announcement.findMany({ where: { eventId, status: 'PUBLISHED', OR: [{ batchId: null }, { batchId: student.batchId }] },
      select: { id: true, title: true, body: true, priority: true, publishAt: true }, orderBy: [{ priority: 'desc' }, { publishAt: 'desc' }], take: 50 }),
    terminal.some(status => status === event.status) ? [] : db.$queryRaw<Array<{ id: string; name: string }>>`
      SELECT DISTINCT h.id,h.name FROM "ImmersionAllocationOperational" a JOIN "Hostel" h ON h.id=a."hostelId"
      WHERE a."eventId"=${eventId} AND a.pool='GENERAL' AND NOT a.conflicted
        AND a.category=${category(student.accommodationCategory)} ORDER BY h.name
    `,
  ])
  return { event: publicEvent(event), registration, window, announcements, options,
    registrationOpen: !!event.registrationDeadline && event.registrationDeadline > businessNow() && !terminal.some(status => status === event.status) }
}

export function publicEvent(event: Event) {
  const { id, name, description, location, startsAt, endsAt, timezone, status, instructions, emergencyContact, accommodationStart, accommodationEnd, registrationDeadline, checkInOpen, checkInClose } = event
  return { id, name, description, location, startsAt, endsAt, timezone, status, instructions, emergencyContact, accommodationStart, accommodationEnd, registrationDeadline, checkInOpen, checkInClose }
}
