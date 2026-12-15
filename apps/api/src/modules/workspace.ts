import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import type { PrismaClient } from '@prisma/client'
import type { Identity } from '@campussync/shared'
import type { createAuth } from './auth.js'
import { ApiError } from '../middleware/errors.js'
import { evaluatePhase, missingAcademicFields, phaseRulesSchema, type AcademicSnapshot } from './immersion/phase-engine.js'
import { businessNow } from './immersion/business-clock.js'
import { workerHealthSnapshot } from './worker-health.js'
import { configuredCommunicationProviders, providerAvailable } from './communication/providers.js'

const emptyAdminMetrics = () => ({ eligibleStudents: 0, releasedBeds: 0, reservedBeds: 0, confirmedBookings: 0, waitlisted: 0,
  eligibilityConflicts: 0, physicalBeds: 0, hostelCount: 0, combinedStayCapacity: 0, utilization: 0, expectedArrivals: 0, checkedIn: 0 })

export function createWorkspace(db: PrismaClient, auth: ReturnType<typeof createAuth>) {
  const router = Router()
  const events = { id: true, name: true, location: true, startsAt: true, endsAt: true, isDemo: true } as const
  const metric = (label: string, value: number) => ({ label, value })
  const adminInstituteId = (response: { locals: { user?: Identity } }) => {
    const instituteId = response.locals.user?.instituteId
    if (!instituteId) throw new ApiError(403, 'ADMIN_INSTITUTE_SCOPE_REQUIRED', 'This administrator account has no institute assignment.')
    return instituteId
  }

  async function inventory(instituteId: string, hostelId?: string) {
    return db.$queryRaw<Array<{ id: string; name: string; audience: string; isDemo: boolean; blocks: number; floors: number; rooms: number; beds: number }>>`
      SELECT h.id, h.name, h.audience, h."isDemo",
        (SELECT count(*)::int FROM "HostelBlock" WHERE "hostelId" = h.id) AS blocks,
        count(DISTINCT f.id)::int AS floors,
        count(DISTINCT r.id)::int AS rooms,
        count(b.id)::int AS beds
      FROM "Hostel" h
      LEFT JOIN "Floor" f ON f."hostelId" = h.id
      LEFT JOIN "Room" r ON r."floorId" = f.id
      LEFT JOIN "Bed" b ON b."roomId" = r.id
      WHERE h."instituteId" = ${instituteId} AND (${hostelId ?? null}::text IS NULL OR h.id = ${hostelId ?? null})
      GROUP BY h.id
      ORDER BY h.name
    `
  }

  router.get('/profile', auth.authenticate, async (_request, response) => {
    const user: Identity = response.locals.user
    const profile = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        ...auth.identity,
        deskPhone: true,
        student: { select: {
          registrationNo: true, verification: true, academicStatus: true, specializationCode: true, accommodationCategory: true,
          semester: { select: { name: true, ordinal: true } },
          batch: { select: {
            name: true,
            cohort: { select: { name: true } },
            programme: { select: { name: true, code: true, institute: { select: { name: true } } } },
          } },
        } },
        staff: { select: { title: true, hostel: { select: { name: true } } } },
      },
    })
    response.json(profile)
  })

  router.patch('/profile', auth.authenticate, auth.authorize('ADMIN'), async (request, response) => {
    const input = z.object({
      name: z.string().trim().min(1).max(120),
      deskPhone: z.string().trim().max(32).regex(/^[+()\d\s.-]*$/).optional(),
    }).strict().safeParse(request.body)
    if (!input.success) throw new ApiError(400, 'INVALID_PROFILE', 'Enter a valid display name and desk phone number.')
    const user: Identity = response.locals.user
    const updated = await db.$transaction(async tx => {
      const account = await tx.user.update({ where: { id: user.id }, data: { name: input.data.name }, select: auth.identity })
      await tx.$executeRaw`UPDATE "User" SET "deskPhone"=${input.data.deskPhone ?? null} WHERE id=${user.id}`
      return { ...account, deskPhone: input.data.deskPhone ?? null }
    })
    response.json(updated)
  })

  router.get('/communication/preferences', auth.authenticate, async (_request, response) => {
    const user: Identity = response.locals.user
    const preference = await db.communicationPreference.findUnique({ where: { userId: user.id } })
    const providers = configuredCommunicationProviders()
    response.json({
      channels: {
        email: { enabled: preference?.emailEnabled ?? false, verified: !!preference?.emailVerifiedAt, consented: !!preference?.emailConsentAt, available: providerAvailable('EMAIL', providers) },
        sms: { enabled: preference?.smsEnabled ?? false, verified: !!preference?.phoneVerifiedAt, consented: !!preference?.smsConsentAt, available: providerAvailable('SMS', providers) },
        whatsapp: { enabled: preference?.whatsappEnabled ?? false, verified: !!preference?.phoneVerifiedAt, consented: !!preference?.whatsappConsentAt, available: providerAvailable('WHATSAPP', providers) },
        push: { enabled: preference?.pushEnabled ?? false, consented: !!preference?.pushConsentAt, available: providerAvailable('PUSH', providers), configured: !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY },
      },
    })
  })

  router.patch('/communication/preferences', auth.authenticate, async (request, response) => {
    const input = z.object({ email: z.boolean().optional(), sms: z.boolean().optional(), whatsapp: z.boolean().optional(), push: z.boolean().optional() }).strict().safeParse(request.body)
    if (!input.success || !Object.keys(input.data ?? {}).length) throw new ApiError(400, 'INVALID_COMMUNICATION_PREFERENCES', 'Choose at least one valid communication preference.')
    const user: Identity = response.locals.user
    const updated = await db.$transaction(async tx => {
      const current = await tx.communicationPreference.findUnique({ where: { userId: user.id } })
      const next = {
        emailEnabled: input.data.email ?? current?.emailEnabled ?? false,
        smsEnabled: input.data.sms ?? current?.smsEnabled ?? false,
        whatsappEnabled: input.data.whatsapp ?? current?.whatsappEnabled ?? false,
      }
      if ((next.emailEnabled && !current?.emailVerifiedAt) || ((next.smsEnabled || next.whatsappEnabled) && !current?.phoneVerifiedAt)) {
        throw new ApiError(409, 'CONTACT_VERIFICATION_REQUIRED', 'Verify the contact address before enabling external notifications.')
      }
      const record = await tx.communicationPreference.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...next, emailConsentAt: next.emailEnabled ? new Date() : null, smsConsentAt: next.smsEnabled ? new Date() : null, whatsappConsentAt: next.whatsappEnabled ? new Date() : null },
        update: {
          ...next,
          ...(input.data.email !== undefined ? { emailConsentAt: next.emailEnabled ? new Date() : null } : {}),
          ...(input.data.sms !== undefined ? { smsConsentAt: next.smsEnabled ? new Date() : null } : {}),
        ...(input.data.whatsapp !== undefined ? { whatsappConsentAt: next.whatsappEnabled ? new Date() : null } : {}),
        ...(input.data.push !== undefined ? { pushEnabled: input.data.push, pushConsentAt: input.data.push ? new Date() : null } : {}),
        },
      })
      const disabledChannels = [
        ...(input.data.email === false ? ['EMAIL' as const] : []),
        ...(input.data.sms === false ? ['SMS' as const] : []),
        ...(input.data.whatsapp === false ? ['WHATSAPP' as const] : []),
        ...(input.data.push === false ? ['PUSH' as const] : []),
      ]
      if (disabledChannels.length) await tx.notificationDelivery.updateMany({
        where: { channel: { in: disabledChannels }, status: 'PENDING', notification: { userId: user.id } },
        data: { status: 'SUPPRESSED', lastErrorCode: 'RECIPIENT_OPTED_OUT' },
      })
      for (const [channel, enabled] of Object.entries(input.data)) await tx.communicationConsentEvent.create({ data: { userId: user.id, channel: channel.toUpperCase(), enabled } })
      if (input.data.push === false) await tx.pushSubscription.deleteMany({ where: { userId: user.id } })
      return record
    })
    response.json({ emailEnabled: updated.emailEnabled, smsEnabled: updated.smsEnabled, whatsappEnabled: updated.whatsappEnabled, pushEnabled: updated.pushEnabled })
  })

  router.get('/communication/push-key', auth.authenticate, async (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? null })
  })

  router.put('/communication/push-subscription', auth.authenticate, async (request, response) => {
    const input = z.object({ endpoint: z.string().url().max(2048).refine(value => {
      const endpoint = new URL(value)
      const approvedPushHosts = ['fcm.googleapis.com', 'push.services.mozilla.com', 'wns.windows.com', 'push.apple.com']
      return endpoint.protocol === 'https:' && !endpoint.username && !endpoint.password && (!endpoint.port || endpoint.port === '443')
        && approvedPushHosts.some(host => endpoint.hostname === host || endpoint.hostname.endsWith(`.${host}`))
    }), keys: z.object({ p256dh: z.string().min(32).max(256), auth: z.string().min(16).max(128) }).strict() }).strict().safeParse(request.body)
    if (!input.success) throw new ApiError(400, 'INVALID_PUSH_SUBSCRIPTION', 'The browser subscription is invalid.')
    const user: Identity = response.locals.user
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) throw new ApiError(503, 'PUSH_UNAVAILABLE', 'Browser push is not configured.')
    const endpointHash = createHash('sha256').update(input.data.endpoint).digest('hex')
    const existingSubscription = await db.pushSubscription.findUnique({ where: { endpointHash }, select: { id: true, userId: true } })
    if (existingSubscription && existingSubscription.userId !== user.id) throw new ApiError(409, 'PUSH_SUBSCRIPTION_OWNED', 'This browser subscription is already associated with another account.')
    const preference = await db.communicationPreference.upsert({ where: { userId: user.id }, create: { userId: user.id, pushEnabled: true, pushConsentAt: new Date() }, update: { pushEnabled: true, pushConsentAt: new Date() } })
    if (existingSubscription) {
      await db.pushSubscription.update({ where: { id: existingSubscription.id }, data: { preferenceId: preference.id, endpoint: input.data.endpoint, p256dh: input.data.keys.p256dh, auth: input.data.keys.auth } })
    } else {
      await db.pushSubscription.create({ data: { userId: user.id, preferenceId: preference.id, endpointHash, endpoint: input.data.endpoint, p256dh: input.data.keys.p256dh, auth: input.data.keys.auth } })
    }
    await db.communicationConsentEvent.create({ data: { userId: user.id, channel: 'PUSH', enabled: true, source: 'browser-subscription' } })
    response.status(204).end()
  })

  router.get('/student/privacy/export', auth.authenticate, auth.authorize('STUDENT'), async (_request, response) => {
    const user: Identity = response.locals.user
    const record = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: {
      id: true, name: true, email: true, createdAt: true,
      student: { select: {
        registrationNo: true, verification: true, academicStatus: true,
        batch: { select: { name: true, cohort: { select: { name: true } }, programme: { select: { name: true, institute: { select: { name: true } } } } } },
        semester: { select: { name: true, ordinal: true } },
        phaseRegistrations: { select: { attendance: true, accommodation: true, arrival: true, departure: true, phase: { select: { name: true, number: true, accommodationStart: true, accommodationEnd: true, event: { select: { name: true } } } } } },
        bookings: { select: { reference: true, status: true, startsAt: true, endsAt: true, createdAt: true, phase: { select: { name: true, number: true } }, arrivalSlots: { select: { reservedAt: true, cancelledAt: true, slot: { select: { startsAt: true, endsAt: true, status: true } } } } } },
      } },
      communicationPreference: { select: { emailEnabled: true, emailConsentAt: true, smsEnabled: true, smsConsentAt: true, whatsappEnabled: true, whatsappConsentAt: true, pushEnabled: true, pushConsentAt: true, updatedAt: true } },
      communicationConsentEvents: { select: { channel: true, enabled: true, consentedAt: true }, orderBy: { consentedAt: 'asc' } },
    } })
    response.set('Content-Disposition', 'attachment; filename="campussync-my-data.json"').set('Cache-Control', 'no-store').json(record)
  })

  router.post('/student/privacy/delete-request', auth.authenticate, auth.authorize('STUDENT'), async (_request, response) => {
    const user: Identity = response.locals.user
    const existing = await db.studentPrivacyRequest.findFirst({ where: { userId: user.id, status: 'PENDING' } })
    if (existing) return response.status(202).json({ requestId: existing.id, status: existing.status })
    const record = await db.studentPrivacyRequest.create({ data: { userId: user.id } })
    response.status(202).json({ requestId: record.id, status: record.status })
  })

  router.get('/admin/integrations/health', auth.authenticate, auth.authorize('ADMIN'), async (_request, response) => {
    const instituteId = adminInstituteId(response)
    await db.$queryRaw`SELECT 1`
    const providers = configuredCommunicationProviders()
    const instituteDeliveryWhere: Prisma.NotificationDeliveryWhereInput = { notification: { user: { OR: [
      { instituteId }, { student: { batch: { programme: { instituteId } } } }, { staff: { hostel: { instituteId } } },
    ] } } }
    const [deliveryCounts, oldestPending, workerRows] = await Promise.all([
      db.notificationDelivery.groupBy({ by: ['channel', 'status'], where: instituteDeliveryWhere, _count: { _all: true } }),
      db.notificationDelivery.findFirst({ where: { ...instituteDeliveryWhere, status: 'PENDING' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { createdAt: true } }),
      db.$queryRaw<Array<{ status: string; heartbeatAt: Date; lastJobSuccessAt: Date | null; lastFailureCode: string | null; leaseUntil: Date }>>`
        SELECT "status", "heartbeatAt", "lastJobSuccessAt", "lastFailureCode", "leaseUntil"
        FROM "WorkerHeartbeat" WHERE "id" = 'background'
      `,
    ])
    const workerStates = workerHealthSnapshot()
    const stateLabel = (state: string) => state === 'OPERATIONAL' ? 'OPERATIONAL' : state === 'DEGRADED' ? 'DEGRADED' : state === 'STALE' ? 'UNAVAILABLE' : 'UNKNOWN'
    const background = workerRows[0]
    const workerFresh = !!background && background.leaseUntil.getTime() > Date.now() && Date.now() - background.heartbeatAt.getTime() <= 45_000
    const backgroundState = !workerFresh ? 'UNAVAILABLE' : background.status === 'RUNNING' && background.lastJobSuccessAt && Date.now() - background.lastJobSuccessAt.getTime() <= 45_000 ? 'OPERATIONAL' : 'DEGRADED'
    response.set('Cache-Control', 'no-store').json({
      checkedAt: new Date().toISOString(),
      integrations: [
        { id: 'api', name: 'CampusSync API', status: 'OPERATIONAL', detail: 'This authenticated health request completed.' },
        { id: 'postgres', name: 'PostgreSQL', status: 'OPERATIONAL', detail: 'Database query succeeded.' },
        { id: 'realtime', name: 'Socket.IO outbox dispatcher', status: stateLabel(workerStates.find(item => item.name === 'realtime-outbox')?.state ?? 'UNKNOWN'), detail: 'Process-local outbox dispatcher heartbeat; does not confirm client delivery.' },
        { id: 'workers', name: 'Background workers', status: backgroundState, detail: `Database heartbeat ${background?.heartbeatAt.toISOString() ?? 'not recorded'}; last successful cycle ${background?.lastJobSuccessAt?.toISOString() ?? 'not recorded'}; recent failure ${background?.lastFailureCode ?? 'none recorded'}.` },
        { id: 'email', name: 'Email', status: providerAvailable('EMAIL', providers) ? 'UNKNOWN' : 'NOT_CONFIGURED', detail: providerAvailable('EMAIL', providers) ? 'Resend adapter is configured; delivery is not independently probed here.' : 'No live email provider adapter is configured. Non-production fallback is dry-run only.' },
        { id: 'sms', name: 'SMS', status: providerAvailable('SMS', providers) ? 'UNKNOWN' : 'NOT_CONFIGURED', detail: providerAvailable('SMS', providers) ? 'Twilio adapter is configured; delivery is not independently probed here.' : 'No live SMS provider adapter is configured. Non-production fallback is dry-run only.' },
        { id: 'whatsapp', name: 'WhatsApp Business', status: providerAvailable('WHATSAPP', providers) ? 'UNKNOWN' : 'NOT_CONFIGURED', detail: providerAvailable('WHATSAPP', providers) ? 'Twilio WhatsApp adapter is configured; delivery is not independently probed here.' : 'No live WhatsApp adapter is configured. Non-production fallback is dry-run only.' },
        { id: 'push', name: 'Browser push', status: providerAvailable('PUSH', providers) ? 'UNKNOWN' : 'NOT_CONFIGURED', detail: providerAvailable('PUSH', providers) ? 'VAPID delivery is configured; delivery is not independently probed here.' : 'VAPID push is unavailable. Non-production fallback is dry-run only.' },
        { id: 'attachments', name: 'Private attachment storage', status: 'UNKNOWN', detail: 'Storage health is not independently probed.' },
        { id: 'reports', name: 'Report generation', status: 'UNKNOWN', detail: 'Report generation health is not independently probed.' },
      ],
      queue: {
        counts: deliveryCounts.map(item => ({ channel: item.channel, status: item.status, count: item._count._all })),
        oldestPendingAt: oldestPending?.createdAt ?? null,
      },
    })
  })

  router.get('/student/dashboard', auth.authenticate, auth.authorize('STUDENT'), async (_request, response) => {
    const user: Identity = response.locals.user
    const programme = { batches: { some: { students: { some: { userId: user.id } } } } }
    const where = { programme, managed: false, endsAt: { gte: new Date() } }
    const [active, hostelCount, upcoming, student] = await db.$transaction([
      db.immersionEvent.count({ where }),
      db.hostel.count({ where: { institute: { programmes: { some: programme } } } }),
      db.immersionEvent.findMany({ where, select: events, orderBy: { startsAt: 'asc' }, take: 5 }),
      db.studentProfile.findUnique({ where: { userId: user.id }, select: {
        id: true, registrationNo: true, batchId: true, verification: true, academicStatus: true, specializationCode: true,
        semester: { select: { name: true, ordinal: true } },
        batch: { select: { name: true, cohortId: true, programme: { select: { id: true, code: true, name: true, instituteId: true, institute: { select: { name: true } } } } } },
      } }),
    ])
    const now = businessNow()
    const activePhases = student ? await db.immersionPhase.findMany({ where: {
      status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED', 'COMPLETED'] },
      event: { managed: true, status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED', 'COMPLETED'] }, programme: { instituteId: student.batch.programme.instituteId } },
    }, select: { id: true, eventId: true, name: true, number: true, status: true, rules: true, accommodationStart: true, accommodationEnd: true,
      checkInOpen: true, checkoutDeadline: true, turnoverBufferMinutes: true,
      event: { select: { id: true, name: true, timezone: true, status: true, startsAt: true } } }, orderBy: [{ accommodationStart: 'asc' }, { id: 'asc' }] }) : []
    const eligibility = student && activePhases.length ? await db.phaseEligibility.findMany({ where: { studentId: student.id, phaseId: { in: activePhases.map(phase => phase.id) } } }) : []
    const eligibilityByPhase = new Map(eligibility.map(record => [record.phaseId, record]))
    const academicSnapshot: AcademicSnapshot | null = student ? {
      studentId: student.id, programmeCode: student.batch.programme.code, specializationCode: student.specializationCode,
      semesterOrdinal: student.semester?.ordinal ?? null, batchId: student.batchId, cohortId: student.batch.cohortId,
      verification: student.verification, academicStatus: student.academicStatus,
    } : null
    const evaluations = activePhases.map(phase => {
      const parsed = phaseRulesSchema.safeParse(phase.rules)
      const record = eligibilityByPhase.get(phase.id)
      const current = parsed.success && academicSnapshot ? evaluatePhase(parsed.data, academicSnapshot) : null
      const eligible = student?.verification === 'VERIFIED' && student.academicStatus === 'ACTIVE'
        && (record?.state === 'MANUALLY_APPROVED' || (record?.state === 'ELIGIBLE' && current?.state === 'ELIGIBLE'))
      return { phase, record, current, eligible }
    })
    const matchingGroups = new Map<string, typeof evaluations>()
    for (const item of evaluations.filter(item => item.current?.state === 'ELIGIBLE' || item.record?.state === 'MANUALLY_APPROVED')) {
      matchingGroups.set(item.phase.eventId, [...(matchingGroups.get(item.phase.eventId) ?? []), item])
    }
    const assignedGroups = new Map<string, typeof evaluations>()
    for (const item of evaluations.filter(item => item.eligible)) assignedGroups.set(item.phase.eventId, [...(assignedGroups.get(item.phase.eventId) ?? []), item])
    const matchingFutureGroups = [...matchingGroups.values()].filter(group => group.some(item => item.phase.accommodationEnd >= now))
    const futureGroups = [...assignedGroups.values()].filter(group => group.some(item => item.phase.accommodationEnd >= now))
      .sort((a, b) => a[0].phase.event.startsAt.getTime() - b[0].phase.event.startsAt.getTime())
    const conflicting = matchingFutureGroups.find(group => group.length > 1)
    const current = !conflicting ? futureGroups[0]?.[0] : undefined
    const incompleteFields = academicSnapshot ? [...new Set(evaluations.flatMap(item => {
      const parsed = phaseRulesSchema.safeParse(item.phase.rules)
      return parsed.success ? missingAcademicFields(parsed.data, academicSnapshot) : []
    }))] : []
    const hasRuleMatchAwaitingRecalculation = evaluations.some(item => item.current?.state === 'ELIGIBLE' && !item.eligible && !item.record?.manual)
    let phaseAssignment: { status: string; message: string; missingFields: string[]; conflictCount: number }
    if (!student) phaseAssignment = { status: 'PROFILE_MISSING', message: 'Your sign-in is not linked to a student profile. Contact the programme administrator.', missingFields: [], conflictCount: 0 }
    else if (!activePhases.length) phaseAssignment = { status: 'NO_ACTIVE_IMMERSION', message: 'There is no published immersion phase available for your institute right now.', missingFields: [], conflictCount: 0 }
    else if (student.verification === 'REJECTED') phaseAssignment = { status: 'VERIFICATION_REJECTED', message: 'Your academic record needs correction before a phase can be assigned.', missingFields: [], conflictCount: 0 }
    else if (incompleteFields.length) phaseAssignment = { status: 'ACADEMIC_INCOMPLETE', message: `Your academic record is missing ${incompleteFields.join(' and ')}.${student.verification !== 'VERIFIED' ? ' Verification is also pending.' : ''} Ask the programme administrator to complete and verify your enrollment details.`, missingFields: incompleteFields, conflictCount: 0 }
    else if (student.verification !== 'VERIFIED') phaseAssignment = { status: 'VERIFICATION_PENDING', message: 'Your academic record is waiting for verification. Phase assignment and attendance will be available after review.', missingFields: [], conflictCount: 0 }
    else if (conflicting) phaseAssignment = { status: 'ELIGIBILITY_CONFLICT', message: 'More than one phase matches your record. An administrator must resolve the eligibility rules before you can continue.', missingFields: [], conflictCount: conflicting.length }
    else if (current) phaseAssignment = { status: 'ASSIGNED', message: `You are assigned to ${current.phase.name}.`, missingFields: [], conflictCount: 0 }
    else if (hasRuleMatchAwaitingRecalculation) phaseAssignment = { status: 'RECALCULATION_REQUIRED', message: 'Your academic record matches a phase rule, but its assignment has not been saved yet. Contact the programme administrator.', missingFields: [], conflictCount: 0 }
    else phaseAssignment = { status: 'NO_MATCHING_RULE', message: evaluations.find(item => item.current?.state === 'INELIGIBLE')?.current?.reason ?? 'No published phase rule matches your verified academic record.', missingFields: [], conflictCount: 0 }
    const phase = phaseAssignment.status === 'ASSIGNED' ? current?.phase ?? null : null
    const [timeline, releasedBeds, bookings, notifications] = phase && student ? await Promise.all([
      db.immersionPhase.findMany({ where: { eventId: phase.eventId, status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] } }, orderBy: [{ number: 'asc' }, { id: 'asc' }], select: {
        id: true, eventId: true, name: true, number: true, status: true, accommodationStart: true, accommodationEnd: true,
        checkInOpen: true, checkoutDeadline: true, turnoverBufferMinutes: true,
      } }),
      db.phaseBedAllocation.count({ where: { phaseId: phase.id, active: true } }),
      db.studentBooking.findMany({ where: { studentId: student.id, phaseId: phase.id, status: 'CONFIRMED', cancelledAt: null }, select: {
        id: true, passes: { where: { status: { in: ['ISSUED','ACTIVE'] } }, select: { id: true }, take: 1 },
        arrivalSlots: { where: { cancelledAt: null }, select: { id: true }, take: 1 },
      } }),
      db.notification.findMany({ where: { eventId: phase.eventId, userId: user.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 3,
        select: { id: true, title: true, body: true, readAt: true, createdAt: true } }),
    ]) : [[], 0, [], []] as const
    const confirmed = bookings.length
    const passes = bookings.filter(booking => booking.passes.length > 0).length
    const bookedArrival = bookings.some(booking => booking.arrivalSlots.length > 0)
    const academicVerified = student?.verification === 'VERIFIED' && student.academicStatus === 'ACTIVE'
    const allotmentProgress = (academicVerified ? 25 : 0) + (phase ? 25 : 0) + (confirmed ? 25 : 0) + (passes ? 25 : 0)
    const readinessScore = allotmentProgress
    const readinessSteps = [academicVerified, !!phase, !!confirmed, !!passes].filter(Boolean).length
    response.json({ metrics: [metric('Upcoming immersions', active), metric('Campus hostels', hostelCount)], events: upcoming, businessNow: now.toISOString(),
      student: student ? { ...student, name: user.name, email: user.email } : null,
      phaseAssignment, phase, timeline, releasedBeds,
      booking: { confirmed, passes, bookedArrival }, allotmentProgress, readiness: { score: readinessScore, stepsComplete: readinessSteps, totalSteps: 4 }, notifications,
    })
  })

  router.get('/staff/dashboard', auth.authenticate, auth.authorize('STAFF'), async (_request, response) => {
    const user: Identity = response.locals.user
    const assignment = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true, title: true, hostelId: true,
      department: { select: { id: true, name: true } },
      counterAssignments: { where: { counter: { status: 'ACTIVE' } }, select: { counter: { select: { id: true, name: true, hostelId: true, phase: { select: { name: true } } } }, canCheckIn: true, canIssueKeys: true } },
    } })
    const hostel = assignment?.hostelId && user.instituteId ? (await inventory(user.instituteId, assignment.hostelId))[0] : null
    response.json({
      metrics: [metric('Assigned hostels', hostel ? 1 : 0), metric('Rooms', hostel?.rooms ?? 0), metric('Beds', hostel?.beds ?? 0)],
      staff: assignment ? { title: assignment.title, department: assignment.department, counters: assignment.counterAssignments.map(row => ({ ...row.counter, canCheckIn: row.canCheckIn, canIssueKeys: row.canIssueKeys })) } : null,
      hostel: hostel ?? null,
    })
  })

  router.use('/admin', auth.authenticate, auth.authorize('ADMIN'))
  router.get('/admin/privacy/requests', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const status = z.enum(['PENDING', 'APPROVED', 'DENIED', 'EXECUTED']).optional().parse(request.query.status)
    const items = await db.studentPrivacyRequest.findMany({ where: { ...(status ? { status } : { status: { in: ['PENDING', 'APPROVED'] } }), user: { student: { batch: { programme: { instituteId } } } } }, orderBy: { requestedAt: 'asc' }, take: 100,
      select: { id: true, status: true, requestedAt: true, reviewedAt: true, decisionNote: true, user: { select: { name: true, email: true, student: { select: { registrationNo: true } } } } } })
    response.set('Cache-Control', 'no-store').json({ items })
  })
  router.patch('/admin/privacy/requests/:requestId', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const input = z.object({ decision: z.enum(['APPROVED', 'DENIED']), note: z.string().trim().max(500).optional() }).strict().safeParse(request.body)
    if (!input.success) throw new ApiError(400, 'INVALID_PRIVACY_DECISION', 'Provide an approval or denial and an optional review note.')
    const user = response.locals.user as Identity
    const result = await db.studentPrivacyRequest.updateMany({ where: { id: request.params.requestId, status: 'PENDING', user: { student: { batch: { programme: { instituteId } } } } }, data: { status: input.data.decision, reviewedById: user.id, reviewedAt: new Date(), decisionNote: input.data.note ?? null } })
    if (!result.count) throw new ApiError(404, 'PRIVACY_REQUEST_NOT_FOUND', 'The pending privacy request was not found.')
    await db.auditLog.create({ data: { actorId: user.id, action: `STUDENT_PRIVACY_REQUEST_${input.data.decision}`, targetType: 'StudentPrivacyRequest', targetId: request.params.requestId } })
    response.status(204).end()
  })
  router.post('/admin/privacy/requests/:requestId/execute', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const user = response.locals.user as Identity
    await db.$transaction(async tx => {
      const privacyRequest = await tx.studentPrivacyRequest.findFirst({
        where: { id: request.params.requestId, status: 'APPROVED', user: { student: { batch: { programme: { instituteId } } } } },
        include: { user: { include: { student: { include: { bookings: { include: {
          admission: { include: { keyCustodies: true, checkout: true } },
        } } } } } } },
      })
      if (!privacyRequest?.user.student) throw new ApiError(404, 'APPROVED_PRIVACY_REQUEST_NOT_FOUND', 'An approved student deletion request was not found.')
      const bookings = privacyRequest.user.student.bookings
      const occupied = bookings.some(booking => booking.admission?.checkedInAt && !booking.admission.checkout)
        || bookings.some(booking => booking.admission?.keyCustodies.some(key => key.returnedAt === null))
      const futureConfirmed = bookings.some(booking => booking.status === 'CONFIRMED' && !booking.cancelledAt && booking.endsAt > new Date())
      if (occupied || futureConfirmed) throw new ApiError(409, 'PRIVACY_REQUEST_REQUIRES_OPERATIONAL_REVIEW', 'The student has an active stay or future confirmed booking. Resolve it through the authorized operational workflow before erasure.')
      const studentId = privacyRequest.user.student.id
      const userId = privacyRequest.userId
      await tx.digitalAllotmentPass.updateMany({ where: { booking: { studentId }, status: { in: ['ISSUED', 'ACTIVE'] } }, data: { status: 'REVOKED', revokedAt: new Date(), reason: 'ACCOUNT_PRIVACY_ERASURE' } })
      await tx.refreshSession.deleteMany({ where: { userId } })
      await tx.pushSubscription.deleteMany({ where: { userId } })
      await tx.communicationPreference.updateMany({ where: { userId }, data: { emailEnabled: false, smsEnabled: false, whatsappEnabled: false, pushEnabled: false, emailConsentAt: null, smsConsentAt: null, whatsappConsentAt: null, pushConsentAt: null } })
      await tx.notificationDelivery.updateMany({ where: { notification: { userId }, channel: { in: ['EMAIL', 'SMS', 'WHATSAPP', 'PUSH'] }, status: { in: ['PENDING', 'PROCESSING'] } }, data: { status: 'SUPPRESSED', claimedAt: null, lastErrorCode: 'ACCOUNT_PRIVACY_ERASURE' } })
      await tx.assistantConversation.deleteMany({ where: { userId } })
      await tx.studentProfile.update({ where: { id: studentId }, data: { registrationNo: `ERASED-${studentId}` } })
      await tx.user.update({ where: { id: userId }, data: { name: 'Deleted account', email: `deleted+${userId}@invalid.campussync`, deskPhone: null, passwordHash: `${randomBytes(16).toString('hex')}:${randomBytes(64).toString('hex')}` } })
      await tx.studentPrivacyRequest.update({ where: { id: privacyRequest.id }, data: { status: 'EXECUTED', reviewedById: user.id, reviewedAt: new Date() } })
      await tx.auditLog.create({ data: { actorId: user.id, action: 'STUDENT_PRIVACY_ERASURE_EXECUTED', targetType: 'StudentPrivacyRequest', targetId: privacyRequest.id } })
    })
    response.status(204).end()
  })
  router.get('/admin/overview', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const query = z.object({ eventId: z.string().trim().min(1).optional(), phaseId: z.string().trim().min(1).optional() }).strict().parse(request.query)
    const eventWhere: Prisma.ImmersionEventWhereInput = { managed: true, programme: { instituteId }, status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED'] } }
    const eventSelect = {
      id: true, name: true, status: true, startsAt: true, endsAt: true, timezone: true,
      programme: { select: { instituteId: true } },
      phases: { orderBy: { number: 'asc' }, select: { id: true, name: true, number: true, status: true, accommodationStart: true, accommodationEnd: true,
        bookingOpen: true, bookingClose: true, turnoverBufferMinutes: true } },
    } as const
    let event = query.eventId
      ? await db.immersionEvent.findFirst({ where: { id: query.eventId, ...eventWhere }, select: eventSelect })
      : await db.immersionEvent.findFirst({ where: { ...eventWhere, endsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' }, select: eventSelect })
    if (!query.eventId && !event) event = await db.immersionEvent.findFirst({ where: eventWhere, orderBy: { endsAt: 'desc' }, select: eventSelect })
    if (query.eventId && !event) throw new ApiError(404, 'IMMERSION_NOT_FOUND', 'The selected immersion is unavailable to this account.')
    const immersions = await db.immersionEvent.findMany({ where: eventWhere,
      select: { id: true, name: true, status: true, startsAt: true, endsAt: true, timezone: true, phases: { select: { turnoverBufferMinutes: true } } },
      orderBy: { startsAt: 'desc' }, take: 100 })
    if (!event) return response.json({ event: null, selectedEventId: null, phases: [], selectedPhaseId: null, metrics: emptyAdminMetrics(), hostels: [], immersions })
    const phases = event.phases
    const turnover = phases.length > 1 ? await db.turnoverPlan.findUnique({ where: { fromPhaseId_toPhaseId: { fromPhaseId: phases[0].id, toPhaseId: phases[1].id } }, select: { startsAt: true, endsAt: true } }) : null
    if (query.phaseId && !phases.some(phase => phase.id === query.phaseId)) throw new ApiError(404, 'PHASE_NOT_FOUND', 'The selected phase does not belong to the selected immersion.')
    const selected = query.phaseId ? phases.filter(phase => phase.id === query.phaseId) : phases
    const selectedIds = selected.map(phase => phase.id)
    const [eligibleByStudent, releasedBeds, reservedBeds, confirmedBookings, waitlisted, registrations, checkedIn, hostelRows] = await Promise.all([
      selectedIds.length ? db.phaseEligibility.groupBy({ by: ['studentId'],
        where: { phaseId: { in: selectedIds }, state: { in: ['ELIGIBLE', 'MANUALLY_APPROVED'] } },
        _count: { _all: true } }) : Promise.resolve([]),
      db.phaseBedAllocation.count({ where: { phaseId: { in: selectedIds }, active: true, pool: 'GENERAL' } }),
      db.phaseBedAllocation.count({ where: { phaseId: { in: selectedIds }, active: true, pool: { not: 'GENERAL' } } }),
      db.studentBooking.count({ where: { phaseId: { in: selectedIds }, status: 'CONFIRMED', cancelledAt: null } }),
      db.bookingWaitlistEntry.count({ where: { eventId: event.id, phaseId: { in: selectedIds }, removedAt: null } }),
      db.phaseRegistration.count({ where: { phaseId: { in: selectedIds }, attendance: 'ATTENDING' } }),
      db.physicalAdmission.count({ where: { state: 'CHECKED_IN', booking: { phaseId: { in: selectedIds } } } }),
      db.$queryRaw<Array<{ hostelId: string; hostelName: string; physicalBeds: number; phaseId: string; phaseNumber: number; releasedBeds: number; emergencyReserves: number; confirmedBookings: number; activeHolds: number }>>`
        WITH phase_set AS (
          SELECT id, number FROM "ImmersionPhase" WHERE "eventId"=${event.id}
        ), physical AS (
          SELECT h.id AS "hostelId", h.name AS "hostelName",
            count(b.id) FILTER (WHERE b.status <> 'RETIRED')::int AS "physicalBeds"
          FROM "Hostel" h
          LEFT JOIN "Floor" f ON f."hostelId"=h.id
          LEFT JOIN "Room" r ON r."floorId"=f.id
          LEFT JOIN "Bed" b ON b."roomId"=r.id
          WHERE h."instituteId"=${event.programme.instituteId}
          GROUP BY h.id,h.name
        ), allocations AS (
          SELECT h.id AS "hostelId", p.id AS "phaseId", p.number AS "phaseNumber",
            count(DISTINCT a."bedId") FILTER (WHERE a.active AND a.pool='GENERAL')::int AS "releasedBeds",
            count(DISTINCT a."bedId") FILTER (WHERE a.active AND a.pool='EMERGENCY_RESERVE')::int AS "emergencyReserves",
            count(DISTINCT sb.id) FILTER (WHERE sb.status='CONFIRMED' AND sb."cancelledAt" IS NULL)::int AS "confirmedBookings",
            count(DISTINCT sb.id) FILTER (WHERE sb.status='HOLD' AND sb."holdExpiresAt">now())::int AS "activeHolds"
          FROM phase_set p
          JOIN "PhaseBedAllocation" a ON a."phaseId"=p.id
          JOIN "Bed" b ON b.id=a."bedId"
          JOIN "Room" r ON r.id=b."roomId"
          JOIN "Floor" f ON f.id=r."floorId"
          JOIN "Hostel" h ON h.id=f."hostelId"
          LEFT JOIN "StudentBooking" sb ON sb."phaseId"=p.id AND sb."bedId"=a."bedId"
          GROUP BY h.id,p.id,p.number
        )
        SELECT physical."hostelId",physical."hostelName",physical."physicalBeds",allocations."phaseId",allocations."phaseNumber",
          coalesce(allocations."releasedBeds",0)::int AS "releasedBeds",coalesce(allocations."emergencyReserves",0)::int AS "emergencyReserves",
          coalesce(allocations."confirmedBookings",0)::int AS "confirmedBookings",coalesce(allocations."activeHolds",0)::int AS "activeHolds"
        FROM physical CROSS JOIN phase_set p
        LEFT JOIN allocations ON allocations."hostelId"=physical."hostelId" AND allocations."phaseId"=p.id
        ORDER BY physical."hostelName",p.number
      `,
    ])
    const hostels = new Map<string, { id: string; name: string; physicalBeds: number; phases: Array<{ phaseId: string; phaseNumber: number; releasedBeds: number; emergencyReserves: number; confirmedBookings: number; activeHolds: number; remainingBeds: number }> }>()
    for (const row of hostelRows) {
      const hostel = hostels.get(row.hostelId) ?? { id: row.hostelId, name: row.hostelName, physicalBeds: row.physicalBeds, phases: [] }
      hostel.phases.push({ phaseId: row.phaseId, phaseNumber: row.phaseNumber, releasedBeds: row.releasedBeds, emergencyReserves: row.emergencyReserves,
        confirmedBookings: row.confirmedBookings, activeHolds: row.activeHolds, remainingBeds: Math.max(0, row.releasedBeds - row.confirmedBookings - row.activeHolds) })
      hostels.set(row.hostelId, hostel)
    }
    const physicalBeds = [...hostels.values()].reduce((sum, hostel) => sum + hostel.physicalBeds, 0)
    const combinedStayCapacity = [...hostels.values()].reduce((sum, hostel) => sum + hostel.phases.filter(phase => selectedIds.includes(phase.phaseId)).reduce((phaseSum, phase) => phaseSum + phase.releasedBeds, 0), 0)
    response.json({ event: { id: event.id, name: event.name, status: event.status, startsAt: event.startsAt, endsAt: event.endsAt, timezone: event.timezone,
        turnover }, selectedEventId: event.id, phases, selectedPhaseId: query.phaseId ?? null,
      metrics: { eligibleStudents: eligibleByStudent.length, releasedBeds, reservedBeds, confirmedBookings, waitlisted,
        eligibilityConflicts: eligibleByStudent.filter(student => student._count._all > 1).length,
        physicalBeds, hostelCount: hostels.size, combinedStayCapacity, utilization: releasedBeds ? Math.min(100, confirmedBookings / releasedBeds * 100) : 0,
        expectedArrivals: registrations, checkedIn },
      hostels: [...hostels.values()], immersions: immersions.map(item => ({ ...item,
        turnoverBufferMinutes: Math.max(0, ...item.phases.map(phase => phase.turnoverBufferMinutes)) })) })
  })
  const adminSearchLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false })
  router.get('/admin/search', adminSearchLimiter, async (request, response) => {
    const instituteId = adminInstituteId(response)
    const input = z.object({ q: z.string().trim().min(2).max(80) }).strict().safeParse(request.query)
    if (!input.success) throw new ApiError(400, 'INVALID_SEARCH', 'Enter at least two characters to search.')
    const q = input.data.q
    const registrationNo = q.toLocaleUpperCase()
    const [students, bookings, hostels, rooms, beds, events, tickets, phases, maintenance, departments, staff, changes, swaps, waitlist] = await Promise.all([
      db.studentProfile.findMany({ where: { batch: { programme: { instituteId } }, OR: [
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { registrationNo: { equals: registrationNo } },
      ] }, take: 5, orderBy: [{ registrationNo: 'asc' }, { id: 'asc' }], select: {
        id: true, registrationNo: true, user: { select: { name: true } },
      } }),
      db.studentBooking.findMany({
        where: { event: { programme: { instituteId } }, OR: [
          { reference: { contains: q, mode: 'insensitive' } },
          { student: { registrationNo: { equals: registrationNo } } },
        ] },
        take: 5, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true, reference: true, status: true, eventId: true,
          student: { select: { registrationNo: true, user: { select: { name: true } } } },
          phase: { select: { name: true } },
          bed: {
            select: {
              label: true,
              room: {
                select: {
                  number: true,
                  floor: { select: { hostel: { select: { id: true, name: true } } } },
                },
              },
            },
          },
        },
      }),
      db.hostel.findMany({ where: { instituteId, OR: [ { name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } } ] }, take: 5, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
      db.room.findMany({ where: { floor: { hostel: { instituteId } }, number: { contains: q, mode: 'insensitive' } }, take: 5, orderBy: [{ number: 'asc' }, { id: 'asc' }], select: {
        id: true, number: true, floor: { select: { label: true, hostel: { select: { id: true, name: true } }, block: { select: { name: true } } } },
      } }),
      db.bed.findMany({ where: { room: { floor: { hostel: { instituteId } } }, label: { contains: q, mode: 'insensitive' } }, take: 5, orderBy: [{ label: 'asc' }, { id: 'asc' }], select: {
        id: true,
        label: true,
        room: {
          select: {
            number: true,
            floor: { select: { hostel: { select: { id: true, name: true } }, block: { select: { name: true } } } },
          },
        },
      } }),
      db.immersionEvent.findMany({ where: { managed: true, programme: { instituteId }, name: { contains: q, mode: 'insensitive' } }, take: 5, orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], select: { id: true, name: true, status: true } }),
      db.supportTicket.findMany({ where: { confidential: false, OR: [{ hostel: { instituteId } }, { phase: { event: { programme: { instituteId } } } }, { student: { batch: { programme: { instituteId } } } }], AND: [{ OR: [
        { reference: { contains: q, mode: 'insensitive' } }, { subject: { contains: q, mode: 'insensitive' } },
      ] }] }, take: 5, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, reference: true, subject: true, status: true } }),
      db.immersionPhase.findMany({ where: { event: { managed: true, programme: { instituteId } }, OR: [{ name: { contains: q, mode: 'insensitive' } }, { event: { name: { contains: q, mode: 'insensitive' } } }] }, take: 5, orderBy: [{ accommodationStart: 'desc' }, { id: 'asc' }], select: { id: true, name: true, event: { select: { id: true, name: true } } } }),
      db.maintenanceTask.findMany({ where: { ticket: { confidential: false, OR: [{ hostel: { instituteId } }, { phase: { event: { programme: { instituteId } } } }, { student: { batch: { programme: { instituteId } } } }], AND: [{ OR: [{ reference: { contains: q, mode: 'insensitive' } }, { subject: { contains: q, mode: 'insensitive' } }] }] } }, take: 5, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, status: true, ticket: { select: { id: true, reference: true, subject: true } }, department: { select: { name: true } } } }),
      db.maintenanceDepartment.findMany({ where: { instituteId, OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] }, take: 5, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true, name: true, code: true } }),
      db.staffProfile.findMany({ where: { hostel: { instituteId }, user: { name: { contains: q, mode: 'insensitive' }, role: 'STAFF' } }, take: 5, orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }], select: { id: true, user: { select: { name: true } }, hostel: { select: { name: true } }, department: { select: { name: true } } } }),
      db.roomChangeRequest.findMany({ where: { phase: { event: { programme: { instituteId } } }, OR: [
        { student: { registrationNo: { equals: registrationNo } } },
        { student: { user: { name: { contains: q, mode: 'insensitive' } } } },
      ] }, take: 5, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, status: true, student: { select: { registrationNo: true, user: { select: { name: true } } } }, phase: { select: { name: true, event: { select: { id: true, name: true } } } } } }),
      db.roomSwapRequest.findMany({ where: { phase: { event: { programme: { instituteId } } }, OR: [
        { initiatorStudent: { registrationNo: { equals: registrationNo } } },
        { initiatorStudent: { user: { name: { contains: q, mode: 'insensitive' } } } },
        { recipientStudent: { registrationNo: { equals: registrationNo } } },
        { recipientStudent: { user: { name: { contains: q, mode: 'insensitive' } } } },
      ] }, take: 5, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, status: true, initiatorStudent: { select: { registrationNo: true, user: { select: { name: true } } } }, phase: { select: { name: true, event: { select: { id: true, name: true } } } } } }),
      db.bookingWaitlistEntry.findMany({ where: { event: { programme: { instituteId } }, OR: [
        { student: { registrationNo: { equals: registrationNo } } },
        { student: { user: { name: { contains: q, mode: 'insensitive' } } } },
        { event: { name: { contains: q, mode: 'insensitive' } } },
      ] }, take: 5, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, status: true, eventId: true, event: { select: { name: true } }, student: { select: { registrationNo: true, user: { select: { name: true } } } } } }),
    ])
    const items = [
      ...students.map(item => ({ type: 'student', id: item.id, title: item.user.name, description: item.registrationNo, to: `/admin/students/${encodeURIComponent(item.id)}` })),
      ...bookings.map(item => ({ type: 'booking', id: item.id, title: item.reference ?? 'Reservation', description: `${item.student.user.name} · ${item.student.registrationNo} · ${item.bed.room.floor.hostel.name} · Room ${item.bed.room.number} · Bed ${item.bed.label}${item.phase ? ` · ${item.phase.name}` : ''} · ${item.status}`, to: `/admin/immersions/bookings?eventId=${encodeURIComponent(item.eventId)}&bookingId=${encodeURIComponent(item.id)}` })),
      ...hostels.map(item => ({ type: 'hostel', id: item.id, title: item.name, description: item.code, to: `/admin/hostels/${encodeURIComponent(item.id)}` })),
      ...rooms.map(item => ({ type: 'room', id: item.id, title: `Room ${item.number}`, description: [item.floor.hostel.name, item.floor.block?.name, item.floor.label].filter(Boolean).join(' · '), to: `/admin/hostels/${encodeURIComponent(item.floor.hostel.id)}/rooms/${encodeURIComponent(item.id)}` })),
      ...beds.map(item => ({ type: 'bed', id: item.id, title: `Bed ${item.label} · Room ${item.room.number}`, description: [item.room.floor.hostel.name, item.room.floor.block?.name].filter(Boolean).join(' · '), to: `/admin/hostels/${encodeURIComponent(item.room.floor.hostel.id)}/beds/${encodeURIComponent(item.id)}` })),
      ...events.map(item => ({ type: 'immersion', id: item.id, title: item.name, description: item.status.replaceAll('_', ' ').toLowerCase(), to: `/admin/immersions/${encodeURIComponent(item.id)}` })),
      ...tickets.map(item => ({ type: 'support', id: item.id, title: item.reference, description: `${item.subject} · ${item.status.replaceAll('_', ' ').toLowerCase()}`, to: `/admin/support?ticketId=${encodeURIComponent(item.id)}` })),
      ...phases.map(item => ({ type: 'phase', id: item.id, title: `${item.event.name} · ${item.name}`, description: 'Immersion phase', to: `/admin/immersions/${encodeURIComponent(item.event.id)}` })),
      ...maintenance.map(item => ({ type: 'maintenance', id: item.id, title: item.ticket.reference, description: `${item.ticket.subject} · ${item.status.replaceAll('_', ' ').toLowerCase()}${item.department ? ` · ${item.department.name}` : ''}`, to: `/admin/support?ticketId=${encodeURIComponent(item.ticket.id)}` })),
      ...departments.map(item => ({ type: 'department', id: item.id, title: item.name, description: item.code, to: `/admin/support?departmentId=${encodeURIComponent(item.id)}` })),
      ...staff.map(item => ({ type: 'staff', id: item.id, title: item.user.name, description: [item.hostel?.name, item.department?.name].filter(Boolean).join(' · ') || 'Staff profile', to: `/admin/immersions/staff` })),
      ...changes.map(item => ({ type: 'accommodation-request', id: item.id, title: item.student.user.name, description: `${item.student.registrationNo} · ${item.phase.event.name} · ${item.status.replaceAll('_', ' ').toLowerCase()}`, to: `/admin/accommodation-requests?type=changes&requestId=${encodeURIComponent(item.id)}` })),
      ...swaps.map(item => ({ type: 'room-swap', id: item.id, title: item.initiatorStudent.user.name, description: `${item.initiatorStudent.registrationNo} · ${item.phase.event.name} · ${item.status.replaceAll('_', ' ').toLowerCase()}`, to: `/admin/accommodation-requests?type=swaps&requestId=${encodeURIComponent(item.id)}` })),
      ...waitlist.map(item => ({ type: 'waitlist', id: item.id, title: item.student.user.name, description: `${item.student.registrationNo} · ${item.event.name} · ${item.status.replaceAll('_', ' ').toLowerCase()}`, to: `/admin/immersions/bookings?eventId=${encodeURIComponent(item.eventId)}` })),
    ]
    response.json({ items })
  })
  router.get('/admin/audit-log', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const query = z.object({
      page: z.coerce.number().int().min(1).max(10000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      actor: z.string().trim().max(80).optional(), action: z.string().trim().max(80).optional(),
      resource: z.string().trim().max(80).optional(), q: z.string().trim().min(2).max(80).optional(),
    }).strict().refine(value => !value.from || !value.to || value.from <= value.to, { message: 'Start date must be before end date.' }).parse(request.query)
    const from = query.from ? new Date(`${query.from}T00:00:00+05:30`) : undefined
    const to = query.to ? new Date(`${query.to}T23:59:59.999+05:30`) : undefined
    const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    if ((from && (Number.isNaN(from.getTime()) || dateFormatter.format(from) !== query.from)) || (to && (Number.isNaN(to.getTime()) || dateFormatter.format(to) !== query.to))) throw new ApiError(400, 'INVALID_AUDIT_DATE', 'Enter valid calendar dates.')
    const [scopedImmersions, scopedHostels, scopedAdmins] = await Promise.all([
      db.immersionEvent.findMany({ where: { programme: { instituteId } }, select: { id: true } }),
      db.hostel.findMany({ where: { instituteId }, select: { id: true } }),
      db.user.findMany({ where: { instituteId, role: 'ADMIN' }, select: { id: true } }),
    ])
    const scopeFilters: Prisma.AuditLogWhereInput[] = [
      ...(scopedImmersions.length ? [{ immersionId: { in: scopedImmersions.map(item => item.id) } }] : []),
      ...(scopedHostels.length ? [{ inventoryHostelId: { in: scopedHostels.map(item => item.id) } }] : []),
      ...(scopedAdmins.length ? [{ actorId: { in: scopedAdmins.map(item => item.id) } }] : []),
    ]
    const where: Prisma.AuditLogWhereInput = {
      AND: [{ OR: scopeFilters }, ...(query.q ? [{ OR: [
        { action: { contains: query.q, mode: 'insensitive' as const } },
        { targetType: { contains: query.q, mode: 'insensitive' as const } },
        { targetId: { contains: query.q, mode: 'insensitive' as const } },
        { actor: { name: { contains: query.q, mode: 'insensitive' as const } } },
      ] }] : [])],
      createdAt: { gte: from, lte: to },
      action: query.action ? { contains: query.action, mode: 'insensitive' } : undefined,
      targetType: query.resource ? { contains: query.resource, mode: 'insensitive' } : undefined,
      actor: query.actor ? { name: { contains: query.actor, mode: 'insensitive' } } : undefined,
    }
    const [items, total] = await db.$transaction([
      db.auditLog.findMany({ where, skip: (query.page - 1) * query.limit, take: query.limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, action: true, targetType: true, targetId: true, createdAt: true, actor: { select: { id: true, name: true, role: true } }, immersionId: true, inventoryHostelId: true } }),
      db.auditLog.count({ where }),
    ])
    response.json({ items, total, page: query.page, limit: query.limit })
  })
  router.get('/admin/dashboard', async (_request, response) => {
    const instituteId = adminInstituteId(response)
    const [students, hostels, rooms, beds, upcoming] = await db.$transaction([
      db.studentProfile.count({ where: { batch: { programme: { instituteId } } } }), db.hostel.count({ where: { instituteId } }),
      db.room.count({ where: { floor: { hostel: { instituteId } } } }), db.bed.count({ where: { room: { floor: { hostel: { instituteId } } } } }),
      db.immersionEvent.findMany({ where: { programme: { instituteId }, endsAt: { gte: new Date() } }, select: events, orderBy: { startsAt: 'asc' }, take: 5 }),
    ])
    response.json({ metrics: [metric('Students', students), metric('Hostels', hostels), metric('Rooms', rooms), metric('Beds', beds)], events: upcoming })
  })
  router.get('/admin/hostels', async (_request, response) => {
    const result = await inventory(adminInstituteId(response))
    await db.auditLog.create({ data: { actorId: response.locals.user.id, action: 'ADMIN_VIEW_HOSTELS' } })
    response.json(result)
  })
  router.get('/admin/students', async (_request, response) => {
    const instituteId = adminInstituteId(response)
    const [total, students] = await db.$transaction([
      db.studentProfile.count({ where: { batch: { programme: { instituteId } } } }),
      db.studentProfile.findMany({
        where: { batch: { programme: { instituteId } } }, take: 50, orderBy: { registrationNo: 'asc' },
        select: { registrationNo: true, user: { select: { name: true, email: true, isDemo: true } }, batch: { select: { name: true, programme: { select: { name: true } } } } },
      }),
    ])
    await db.auditLog.create({ data: { actorId: response.locals.user.id, action: 'ADMIN_VIEW_STUDENTS' } })
    response.json({ total, students })
  })
  router.get('/admin/students/overview', async (request, response) => {
    const instituteId = adminInstituteId(response)
    const querySchema = z.object({
      q: z.string().trim().max(120).optional(),
      phase: z.enum(['ALL', 'PHASE_1', 'PHASE_2']).default('ALL'),
      category: z.enum(['ALL', 'MEN', 'WOMEN']).default('ALL'),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(25),
    })
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) throw new ApiError(400, 'INVALID_QUERY', 'Student directory filters are invalid.')
    const { q, phase, category, page, limit } = parsed.data
    const event = await db.immersionEvent.findFirst({
      where: { name: 'December 2026 Campus Immersion', programme: { instituteId } },
      select: { id: true, phases: { select: { id: true, number: true } } },
    })
    const phaseOne = event?.phases.find(item => item.number === 1)
    const phaseTwo = event?.phases.find(item => item.number === 2)
    const eligibleStates = ['ELIGIBLE', 'MANUALLY_APPROVED'] as const
    const normalizedCategory = category === 'ALL' ? undefined : category
    const searchFilter = q ? { OR: [
      { user: { name: { contains: q, mode: 'insensitive' as const } } },
      { registrationNo: { contains: q, mode: 'insensitive' as const } },
      { user: { email: { contains: q, mode: 'insensitive' as const } } },
    ] } : {}
    const phaseFilter = phase === 'ALL' ? {} : { phaseEligibility: { some: {
      phaseId: phase === 'PHASE_1' ? phaseOne?.id ?? '__no_phase_1__' : phaseTwo?.id ?? '__no_phase_2__',
      state: { in: [...eligibleStates] },
    } } }
    const where = { batch: { programme: { instituteId } }, ...searchFilter, ...(normalizedCategory ? { accommodationCategory: { equals: normalizedCategory, mode: 'insensitive' as const } } : {}), ...phaseFilter }
    const [allTotal, total, students, verified, phaseOneCount, phaseTwoCount, menCount, womenCount, distribution] = await Promise.all([
      db.studentProfile.count({ where: { batch: { programme: { instituteId } } } }),
      db.studentProfile.count({ where }),
      db.studentProfile.findMany({
        where, skip: (page - 1) * limit, take: limit, orderBy: [{ registrationNo: 'asc' }, { id: 'asc' }],
        select: {
          id: true, registrationNo: true, accommodationCategory: true, verification: true, academicStatus: true, specializationCode: true,
          semester: { select: { name: true, ordinal: true } },
          batch: { select: { name: true, programme: { select: { name: true, code: true } } } },
          user: { select: { name: true, email: true } },
          phaseEligibility: { where: { state: { in: [...eligibleStates] }, ...(event ? { phase: { eventId: event.id } } : {}) }, select: { phase: { select: { number: true } } } },
        },
      }),
      db.studentProfile.count({ where: { batch: { programme: { instituteId } }, verification: 'VERIFIED', academicStatus: 'ACTIVE' } }),
      phaseOne ? db.phaseEligibility.count({ where: { phaseId: phaseOne.id, state: { in: [...eligibleStates] }, student: { batch: { programme: { instituteId } }, verification: 'VERIFIED', academicStatus: 'ACTIVE' } } }) : Promise.resolve(0),
      phaseTwo ? db.phaseEligibility.count({ where: { phaseId: phaseTwo.id, state: { in: [...eligibleStates] }, student: { batch: { programme: { instituteId } }, verification: 'VERIFIED', academicStatus: 'ACTIVE' } } }) : Promise.resolve(0),
      db.studentProfile.count({ where: { batch: { programme: { instituteId } }, accommodationCategory: { equals: 'MEN', mode: 'insensitive' } } }),
      db.studentProfile.count({ where: { batch: { programme: { instituteId } }, accommodationCategory: { equals: 'WOMEN', mode: 'insensitive' } } }),
      db.$queryRaw<Array<{ programme: string; code: string; semester: number | null; specialization: string | null; total: number; phaseOne: number; phaseTwo: number }>>`
        SELECT p.name AS programme, p.code,
          sem.ordinal AS semester, s."specializationCode" AS specialization,
          COUNT(DISTINCT s.id)::int AS total,
          COUNT(DISTINCT s.id) FILTER (WHERE e1."studentId" IS NOT NULL)::int AS "phaseOne",
          COUNT(DISTINCT s.id) FILTER (WHERE e2."studentId" IS NOT NULL)::int AS "phaseTwo"
        FROM "StudentProfile" s
        JOIN "Batch" b ON b.id = s."batchId"
        JOIN "Programme" p ON p.id = b."programmeId"
        LEFT JOIN "Semester" sem ON sem.id = s."semesterId"
        LEFT JOIN "PhaseEligibility" e1 ON e1."studentId" = s.id AND e1."phaseId" = ${phaseOne?.id ?? null} AND e1.state IN ('ELIGIBLE', 'MANUALLY_APPROVED')
        LEFT JOIN "PhaseEligibility" e2 ON e2."studentId" = s.id AND e2."phaseId" = ${phaseTwo?.id ?? null} AND e2.state IN ('ELIGIBLE', 'MANUALLY_APPROVED')
        WHERE p."instituteId" = ${instituteId} AND s.verification = 'VERIFIED' AND s."academicStatus" = 'ACTIVE'
        GROUP BY p.id, p.name, p.code, sem.ordinal, s."specializationCode"
        ORDER BY p.name, sem.ordinal, s."specializationCode"
      `,
    ])
    const programmeMap = new Map<string, { programme: string; code: string; total: number; phaseOne: number; phaseTwo: number; cohorts: Array<{ semester: number | null; specialization: string | null; total: number; phaseOne: number; phaseTwo: number }> }>()
    for (const row of distribution) {
      const item = programmeMap.get(row.code) ?? { programme: row.programme, code: row.code, total: 0, phaseOne: 0, phaseTwo: 0, cohorts: [] }
      item.total += row.total; item.phaseOne += row.phaseOne; item.phaseTwo += row.phaseTwo
      item.cohorts.push({ semester: row.semester, specialization: row.specialization, total: row.total, phaseOne: row.phaseOne, phaseTwo: row.phaseTwo })
      programmeMap.set(row.code, item)
    }
    await db.auditLog.create({ data: { actorId: response.locals.user.id, action: 'ADMIN_VIEW_STUDENT_DIRECTORY' } })
    response.json({
      metrics: { total: allTotal, phaseOne: phaseOneCount, phaseTwo: phaseTwoCount, verified, men: menCount, women: womenCount },
      distribution: [...programmeMap.values()], students: students.map(student => ({ ...student, phases: student.phaseEligibility.map(item => item.phase.number) })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  })
  router.get('/admin/immersions', async (_request, response) => {
    const result = await db.immersionEvent.findMany({ where: { programme: { instituteId: adminInstituteId(response) } }, select: events, orderBy: { startsAt: 'asc' } })
    await db.auditLog.create({ data: { actorId: response.locals.user.id, action: 'ADMIN_VIEW_IMMERSIONS' } })
    response.json(result)
  })
  return router
}
