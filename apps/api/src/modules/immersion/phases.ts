import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { id } from '../inventory/validation.js'
import { problem, instant } from './model.js'
import { phaseRulesSchema, evaluatePhase, type AcademicSnapshot } from './phase-engine.js'
import { businessNow } from './business-clock.js'

const schedule = z.object({
  accommodationStart: instant,
  accommodationEnd: instant,
  bookingOpen: instant.nullable().optional(),
  bookingClose: instant.nullable().optional(),
  groupOpen: instant.nullable().optional(),
  groupClose: instant.nullable().optional(),
  registrationOpen: instant.nullable().optional(),
  registrationDeadline: instant.nullable().optional(),
  checkInOpen: instant.nullable().optional(),
  checkInClose: instant.nullable().optional(),
  checkoutDeadline: instant.nullable().optional(),
  arrivalSchedulingDeadline: instant.nullable().optional(),
}).strict().superRefine((value, ctx) => {
  const dates = Object.fromEntries(Object.entries(value).map(([key, raw]) => [key, raw ? new Date(raw) : null])) as Record<string, Date | null>
  if (dates.accommodationStart! >= dates.accommodationEnd!) ctx.addIssue({ code: 'custom', path: ['accommodationEnd'], message: 'Accommodation must end after it starts.' })
  for (const prefix of ['booking','group','checkIn'] as const) {
    const start = dates[prefix + 'Open']
    const end = dates[prefix + 'Close']
    if (!!start !== !!end || (start && end && start >= end)) ctx.addIssue({ code: 'custom', path: [prefix + 'Close'], message: `${prefix} window needs a start before its end.` })
  }
  if (dates.registrationOpen && dates.registrationDeadline && dates.registrationOpen >= dates.registrationDeadline) ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Registration deadline must follow registration opening.' })
})

export const phaseCreate = z.object({
  name: z.string().trim().min(1).max(120), number: z.number().int().min(1).max(100),
  description: z.string().trim().max(4000).default(''), instructions: z.string().trim().max(5000).default(''),
  turnoverBufferMinutes: z.number().int().min(0).max(10080).default(0),
  schedule, rules: phaseRulesSchema.default([]), policy: z.record(z.unknown()).default({}),
}).strict()

export const phasePatch = phaseCreate.partial().strict()
export const phaseTransition = z.object({ status: z.enum(['PUBLISHED','CANCELLED','ARCHIVED']), reason: z.string().trim().min(3).max(500) }).strict()
export const phaseRegistrationInput = z.object({ attendance: z.enum(['ATTENDING','NOT_ATTENDING','UNDECIDED']), accommodation: z.boolean(),
  arrival: instant.nullable().optional(), departure: instant.nullable().optional(), request: z.string().trim().max(500).nullable().optional() }).strict()

export async function listPhases(db: PrismaClient, eventId: string) {
  const event = await db.immersionEvent.findFirst({ where: { id: eventId, managed: true }, select: { id: true, timezone: true } })
  if (!event) throw problem('Immersion not found.', 404)
  const phases = await db.immersionPhase.findMany({ where: { eventId }, orderBy: [{ number: 'asc' }, { id: 'asc' }] })
  return phases.map(phase => ({ ...phase, timezone: event.timezone }))
}

export async function createPhase(db: Prisma.TransactionClient, eventId: string, raw: unknown) {
  const input = phaseCreate.parse(raw)
  const event = await db.immersionEvent.findFirst({ where: { id: eventId, managed: true }, select: { id: true, programme: { select: { institute: { select: { timezone: true } } } } } })
  if (!event) throw problem('Immersion not found.', 404)
  return db.immersionPhase.create({ data: {
    eventId, name: input.name, number: input.number, description: input.description, instructions: input.instructions,
    turnoverBufferMinutes: input.turnoverBufferMinutes, rules: input.rules, policy: input.policy as Prisma.InputJsonValue,
    accommodationStart: new Date(input.schedule.accommodationStart), accommodationEnd: new Date(input.schedule.accommodationEnd),
    bookingOpen: input.schedule.bookingOpen ? new Date(input.schedule.bookingOpen) : null,
    bookingClose: input.schedule.bookingClose ? new Date(input.schedule.bookingClose) : null,
    groupOpen: input.schedule.groupOpen ? new Date(input.schedule.groupOpen) : null,
    groupClose: input.schedule.groupClose ? new Date(input.schedule.groupClose) : null,
    registrationOpen: input.schedule.registrationOpen ? new Date(input.schedule.registrationOpen) : null,
    registrationDeadline: input.schedule.registrationDeadline ? new Date(input.schedule.registrationDeadline) : null,
    checkInOpen: input.schedule.checkInOpen ? new Date(input.schedule.checkInOpen) : null,
    checkInClose: input.schedule.checkInClose ? new Date(input.schedule.checkInClose) : null,
    checkoutDeadline: input.schedule.checkoutDeadline ? new Date(input.schedule.checkoutDeadline) : null,
    arrivalSchedulingDeadline: input.schedule.arrivalSchedulingDeadline ? new Date(input.schedule.arrivalSchedulingDeadline) : null,
  } })
}

export async function updatePhase(db: Prisma.TransactionClient, phaseId: string, raw: unknown) {
  const input = phasePatch.parse(raw)
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId } })
  if (!phase || phase.archivedAt) throw problem('Phase not found.', 404)
  if (phase.status !== 'DRAFT') throw problem('Only draft phases can be edited through this endpoint.', 409)
  const scheduleInput = input.schedule
  if (scheduleInput && (new Date(scheduleInput.accommodationStart).getTime() !== phase.accommodationStart.getTime()
      || new Date(scheduleInput.accommodationEnd).getTime() !== phase.accommodationEnd.getTime())
      && await db.phaseBedAllocation.count({ where: { phaseId, active: true } })) {
    throw problem('Remove or revise draft phase inventory before changing its accommodation dates.', 409)
  }
  return db.immersionPhase.update({ where: { id: phaseId }, data: {
    ...(input.name ? { name: input.name } : {}), ...(input.number ? { number: input.number } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.instructions !== undefined ? { instructions: input.instructions } : {}),
    ...(input.turnoverBufferMinutes !== undefined ? { turnoverBufferMinutes: input.turnoverBufferMinutes } : {}),
    ...(input.rules ? { rules: input.rules } : {}), ...(input.policy ? { policy: input.policy as Prisma.InputJsonValue } : {}),
    ...(scheduleInput ? {
      accommodationStart: new Date(scheduleInput.accommodationStart), accommodationEnd: new Date(scheduleInput.accommodationEnd),
      bookingOpen: scheduleInput.bookingOpen ? new Date(scheduleInput.bookingOpen) : null,
      bookingClose: scheduleInput.bookingClose ? new Date(scheduleInput.bookingClose) : null,
      groupOpen: scheduleInput.groupOpen ? new Date(scheduleInput.groupOpen) : null,
      groupClose: scheduleInput.groupClose ? new Date(scheduleInput.groupClose) : null,
      registrationOpen: scheduleInput.registrationOpen ? new Date(scheduleInput.registrationOpen) : null,
      registrationDeadline: scheduleInput.registrationDeadline ? new Date(scheduleInput.registrationDeadline) : null,
      checkInOpen: scheduleInput.checkInOpen ? new Date(scheduleInput.checkInOpen) : null,
      checkInClose: scheduleInput.checkInClose ? new Date(scheduleInput.checkInClose) : null,
      checkoutDeadline: scheduleInput.checkoutDeadline ? new Date(scheduleInput.checkoutDeadline) : null,
      arrivalSchedulingDeadline: scheduleInput.arrivalSchedulingDeadline ? new Date(scheduleInput.arrivalSchedulingDeadline) : null,
    } : {}),
  } })
}

export async function evaluatePhaseRoster(db: Prisma.TransactionClient | PrismaClient, phaseId: string) {
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, include: { event: { select: { programme: { select: { instituteId: true } } } } } })
  if (!phase) throw problem('Phase not found.', 404)
  const parsedRules = phaseRulesSchema.safeParse(phase.rules)
  if (!parsedRules.success) throw problem('This phase has invalid saved eligibility rules.', 409)
  const rules = parsedRules.data
  const siblings = await db.immersionPhase.findMany({ where: { eventId: phase.eventId, status: { notIn: ['CANCELLED','ARCHIVED'] } }, select: { id: true, name: true, number: true, rules: true } })
  const rulesByPhase = siblings.map(sibling => ({ phaseId: sibling.id, rules: phaseRulesSchema.safeParse(sibling.rules).success
    ? phaseRulesSchema.parse(sibling.rules) : [] }))
  const allPrior = siblings.length ? await db.phaseEligibility.findMany({ where: { phaseId: { in: siblings.map(sibling => sibling.id) } },
    select: { phaseId: true, studentId: true, state: true, manual: true } }) : []
  const overrides = new Map(allPrior.filter(row => row.manual).map(row => [`${row.phaseId}:${row.studentId}`, row.state]))
  const students = await db.studentProfile.findMany({
    where: { batch: { programme: { instituteId: phase.event.programme.instituteId } } },
    take: 20001,
    orderBy: { id: 'asc' },
    select: { id: true, batchId: true, specializationCode: true, verification: true, academicStatus: true,
      semester: { select: { ordinal: true } }, batch: { select: { cohortId: true, programme: { select: { code: true } } } } },
  })
  if (students.length > 20000) throw problem('Eligibility evaluation is limited to 20,000 records per request.', 400)
  const snapshots: AcademicSnapshot[] = students.map(student => ({ studentId: student.id, batchId: student.batchId, cohortId: student.batch.cohortId,
    programmeCode: student.batch.programme.code, specializationCode: student.specializationCode, semesterOrdinal: student.semester?.ordinal ?? null,
    verification: student.verification, academicStatus: student.academicStatus }))
  const prior = await db.phaseEligibility.findMany({ where: { phaseId }, select: { studentId: true, state: true, manual: true, reason: true } })
  const priorById = new Map(prior.map(record => [record.studentId, record]))
  const results = snapshots.map(snapshot => {
    const match = evaluatePhase(rules, snapshot)
    const exception = priorById.get(snapshot.studentId)
    const state = exception?.manual ? exception.state : match.state
    return { snapshot, state, reason: exception?.manual ? exception.reason : match.reason, manual: exception?.manual ?? false }
  })
  const matchingCounts = new Map<string, number>()
  const conflicts: Array<{ studentId: string; phaseIds: string[] }> = []
  for (const snapshot of snapshots) {
    const matches = rulesByPhase.filter(phase => {
      const override = overrides.get(`${phase.phaseId}:${snapshot.studentId}`)
      if (override) return override === 'MANUALLY_APPROVED' || override === 'ELIGIBLE'
      return evaluatePhase(phase.rules, snapshot).state === 'ELIGIBLE'
    }).map(phase => phase.phaseId)
    if (matches.length > 1) conflicts.push({ studentId: snapshot.studentId, phaseIds: matches })
    for (const id of matches) matchingCounts.set(id, (matchingCounts.get(id) ?? 0) + 1)
  }
  return {
    evaluated: snapshots.length,
    counts: {
      eligible: results.filter(row => row.state === 'ELIGIBLE' || row.state === 'MANUALLY_APPROVED').length,
      pendingVerification: results.filter(row => row.state === 'PENDING_VERIFICATION').length,
      excluded: results.filter(row => row.state === 'EXCLUDED').length,
      ineligible: results.filter(row => row.state === 'INELIGIBLE').length,
      incompleteAcademicInformation: results.filter(row => row.reason.startsWith('Academic record incomplete:')).length,
      unverified: snapshots.filter(row => row.verification !== 'VERIFIED').length,
      manualExceptions: results.filter(row => row.manual).length,
    },
    rows: results.map(({ snapshot, state, reason, manual }) => ({ ...snapshot, state, reason, manual })),
    saved: prior.length,
    matchingPhaseCounts: Object.fromEntries(matchingCounts),
    matchingPhases: rulesByPhase.map(item => ({ phaseId: item.phaseId, name: siblings.find(phase => phase.id === item.phaseId)?.name ?? 'Phase',
      number: siblings.find(phase => phase.id === item.phaseId)?.number ?? null, matchingStudents: matchingCounts.get(item.phaseId) ?? 0 })),
    multiPhaseConflicts: conflicts,
  }
}

export async function recalculatePhaseRoster(db: Prisma.TransactionClient, phaseId: string, actorId: string, allowConflicts = false) {
  const phaseState = await db.immersionPhase.findUnique({ where: { id: phaseId }, select: { status: true } })
  if (!phaseState) throw problem('Phase not found.', 404)
  if (['CANCELLED','ARCHIVED','COMPLETED'].includes(phaseState.status)) throw problem('Eligibility cannot be recalculated for a closed phase.', 409)
  const preview = await evaluatePhaseRoster(db, phaseId)
  if (!allowConflicts && preview.multiPhaseConflicts.length) {
    throw problem(`${preview.multiPhaseConflicts.length} students match multiple phases. Resolve the rule conflicts before saving eligibility.`, 409)
  }
  const now = businessNow()
  for (const row of preview.rows) {
    const snapshot = { studentId: row.studentId, programmeCode: row.programmeCode, specializationCode: row.specializationCode,
      semesterOrdinal: row.semesterOrdinal, batchId: row.batchId, cohortId: row.cohortId, verification: row.verification, academicStatus: row.academicStatus }
    await db.phaseEligibility.upsert({ where: { phaseId_studentId: { phaseId, studentId: row.studentId } },
      create: { phaseId, studentId: row.studentId, state: row.state, reason: row.reason, manual: row.manual, snapshot },
      update: row.manual ? {} : { state: row.state, reason: row.reason, evaluatedAt: now, snapshot } })
  }
  const phase = await db.immersionPhase.findUniqueOrThrow({ where: { id: phaseId }, select: { eventId: true } })
  await db.auditLog.create({ data: { actorId, immersionId: phase.eventId, targetType: 'IMMERSION_PHASE', targetId: phaseId,
    action: 'PHASE_ELIGIBILITY_RECALCULATED', detail: { evaluated: preview.evaluated, counts: preview.counts } } })
  return { ...preview, saved: preview.evaluated }
}

export async function recalculateStudentEligibility(db: Prisma.TransactionClient, studentId: string) {
  const student = await db.studentProfile.findUnique({ where: { id: studentId }, select: {
    id: true, batchId: true, specializationCode: true, verification: true, academicStatus: true,
    semester: { select: { ordinal: true } }, batch: { select: { cohortId: true, programme: { select: { code: true, instituteId: true } } } },
  } })
  if (!student) throw problem('Student not found.', 404)
  const phases = await db.immersionPhase.findMany({ where: { event: { managed: true, programme: { instituteId: student.batch.programme.instituteId } }, status: { notIn: ['CANCELLED','ARCHIVED','COMPLETED'] } }, select: { id: true, rules: true } })
  const prior = await db.phaseEligibility.findMany({ where: { studentId, phaseId: { in: phases.map(phase => phase.id) } }, select: { phaseId: true, state: true, manual: true } })
  const priorById = new Map(prior.map(row => [row.phaseId, row]))
  const snapshot: AcademicSnapshot = { studentId, programmeCode: student.batch.programme.code, specializationCode: student.specializationCode,
    semesterOrdinal: student.semester?.ordinal ?? null, batchId: student.batchId, cohortId: student.batch.cohortId,
    verification: student.verification, academicStatus: student.academicStatus }
  const evaluated = []
  for (const phase of phases) {
    const rules = phaseRulesSchema.safeParse(phase.rules)
    if (!rules.success) throw problem('A configured phase has invalid eligibility rules. Eligibility was not recalculated.', 409)
    const old = priorById.get(phase.id)
    const result = old?.manual ? { state: old.state, reason: 'Preserved authorized manual eligibility decision.' } : evaluatePhase(rules.data, snapshot)
    if (!old?.manual) await db.phaseEligibility.upsert({ where: { phaseId_studentId: { phaseId: phase.id, studentId } },
      create: { phaseId: phase.id, studentId, state: result.state, reason: result.reason, manual: false, snapshot },
      update: { state: result.state, reason: result.reason, manual: false, snapshot, evaluatedAt: businessNow() } })
    if (result.state === 'ELIGIBLE' || result.state === 'MANUALLY_APPROVED') evaluated.push(phase.id)
  }
  return { studentId, evaluated: phases.length, assignedPhaseId: evaluated.length === 1 ? evaluated[0] : null, conflictPhaseIds: evaluated.length > 1 ? evaluated : [] }
}

export async function setPhaseEligibility(db: Prisma.TransactionClient, phaseId: string, studentId: string, actorId: string, state: 'MANUALLY_APPROVED'|'EXCLUDED'|'PENDING_VERIFICATION', reason: string) {
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, select: { id: true, eventId: true, event: { select: { programme: { select: { instituteId: true } } } } } })
  if (!phase) throw problem('Phase or student record not found.', 404)
  const student = await db.studentProfile.findFirst({ where: { id: studentId, batch: { programme: { instituteId: phase.event.programme.instituteId } } },
    select: { id: true, batchId: true, specializationCode: true, verification: true, academicStatus: true,
      semester: { select: { ordinal: true } }, batch: { select: { cohortId: true, programme: { select: { code: true } } } } } })
  if (!student) throw problem('Phase or student record not found.', 404)
  const snapshot = { studentId, programmeCode: student.batch.programme.code, specializationCode: student.specializationCode,
    semesterOrdinal: student.semester?.ordinal ?? null, batchId: student.batchId, cohortId: student.batch.cohortId,
    verification: student.verification, academicStatus: student.academicStatus }
  const result = await db.phaseEligibility.upsert({ where: { phaseId_studentId: { phaseId, studentId } },
    create: { phaseId, studentId, state, reason, manual: true, snapshot },
    update: { state, reason, manual: true, evaluatedAt: new Date(), snapshot } })
  await db.auditLog.create({ data: { actorId, immersionId: phase.eventId, targetType: 'PHASE_ELIGIBILITY', targetId: studentId,
    action: 'PHASE_ELIGIBILITY_OVERRIDDEN', detail: { phaseId, state, reason } } })
  return result
}

export async function publishPhase(db: Prisma.TransactionClient, phaseId: string, actorId: string, reason: string) {
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId } })
  if (!phase) throw problem('Phase not found.', 404)
  if (phase.status !== 'DRAFT') throw problem('Only a draft phase can be published.', 409)
  const preview = await evaluatePhaseRoster(db, phaseId)
  if (preview.multiPhaseConflicts.length) throw problem(`${preview.multiPhaseConflicts.length} students match multiple phases. Resolve eligibility conflicts before publishing.`, 409)
  if (!preview.counts.eligible) throw problem('Cannot publish a phase with no eligible students.', 409)
  const released = await db.phaseBedAllocation.count({ where: { phaseId, active: true } })
  if (!released) throw problem('Release and validate phase inventory before publishing.', 409)
  const now = businessNow()
  for (const row of preview.rows) {
    const snapshot = { studentId: row.studentId, programmeCode: row.programmeCode, specializationCode: row.specializationCode,
      semesterOrdinal: row.semesterOrdinal, batchId: row.batchId, cohortId: row.cohortId, verification: row.verification, academicStatus: row.academicStatus }
    await db.phaseEligibility.upsert({ where: { phaseId_studentId: { phaseId, studentId: row.studentId } },
      create: { phaseId, studentId: row.studentId, state: row.state, reason: row.reason, manual: row.manual, snapshot },
      update: row.manual ? {} : { state: row.state, reason: row.reason, evaluatedAt: now, snapshot } })
  }
  await db.immersionPhase.update({ where: { id: phaseId }, data: { status: 'PUBLISHED', publishedAt: now } })
  const recipients = await db.phaseEligibility.findMany({ where: { phaseId, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] } },
    select: { student: { select: { userId: true } } } })
  await db.notification.createMany({ data: recipients.map(({ student }) => ({ eventId: phase.eventId, userId: student.userId,
    key: `phase-published:${phaseId}`, title: 'Campus immersion phase published', body: `Your phase, ${phase.name}, is published. Review its schedule and instructions.` })), skipDuplicates: true })
  await db.auditLog.create({ data: { actorId, immersionId: phase.eventId, targetType: 'IMMERSION_PHASE', targetId: phaseId, action: 'IMMERSION_PHASE_PUBLISHED', detail: { reason, releasedBeds: released, notified: recipients.length } } })
  return { phaseId, status: 'PUBLISHED', eligible: preview.counts.eligible }
}

export async function transitionPhase(db: Prisma.TransactionClient, phaseId: string, actorId: string, status: 'PUBLISHED'|'CANCELLED'|'ARCHIVED', reason: string) {
  if (status === 'PUBLISHED') return publishPhase(db, phaseId, actorId, reason)
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId } })
  if (!phase) throw problem('Phase not found.', 404)
  const allowed = status === 'CANCELLED' ? !['CANCELLED','ARCHIVED','COMPLETED'].includes(phase.status)
    : ['DRAFT','CANCELLED','COMPLETED'].includes(phase.status)
  if (!allowed) throw problem('That phase lifecycle transition is not permitted.', 409)
  if (status === 'CANCELLED') {
    const activeClaims = await db.studentBooking.count({ where: { phaseId, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: businessNow() } }] } })
    if (activeClaims) throw problem('Resolve active reservations before cancelling this phase.', 409)
  }
  const result = await db.immersionPhase.update({ where: { id: phaseId }, data: { status, ...(status === 'ARCHIVED' ? { archivedAt: businessNow() } : {}) } })
  if (status === 'CANCELLED') {
    const recipients = await db.phaseEligibility.findMany({ where: { phaseId, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] } },
      select: { student: { select: { userId: true } } } })
    await db.notification.createMany({ data: recipients.map(({ student }) => ({ eventId: phase.eventId, userId: student.userId,
      key: `phase-cancelled:${phaseId}`, title: 'Campus immersion phase cancelled', body: `The ${phase.name} phase has been cancelled. Contact the campus immersion office if you need assistance.` })), skipDuplicates: true })
  }
  await db.auditLog.create({ data: { actorId, immersionId: phase.eventId, targetType: 'IMMERSION_PHASE', targetId: phaseId, action: 'IMMERSION_PHASE_' + status, detail: { reason } } })
  return result
}

export async function registerPhase(db: Prisma.TransactionClient, phaseId: string, studentId: string, raw: unknown) {
  const input = phaseRegistrationInput.parse(raw)
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, include: { event: { select: { registrationDeadline: true } } } })
  const eligibility = await db.phaseEligibility.findUnique({ where: { phaseId_studentId: { phaseId, studentId } } })
  if (!phase || phase.status === 'DRAFT' || !eligibility || !['ELIGIBLE','MANUALLY_APPROVED'].includes(eligibility.state)) throw problem('Published eligible phase not found.', 404)
  const registrationDeadline = phase.registrationDeadline ?? phase.event.registrationDeadline
  const now = businessNow()
  if ((phase.registrationOpen && now < phase.registrationOpen) || !registrationDeadline || now >= registrationDeadline || ['CANCELLED','ARCHIVED','COMPLETED'].includes(phase.status)) throw problem('Phase registration is closed or has not opened yet.', 409)
  const arrival = input.arrival ? new Date(input.arrival) : null
  const departure = input.departure ? new Date(input.departure) : null
  if ((arrival && arrival < phase.accommodationStart) || (departure && departure > phase.accommodationEnd) || (arrival && departure && arrival >= departure)) throw problem('Arrival and departure must be within phase accommodation dates.', 400)
  if (input.attendance !== 'ATTENDING' && (input.accommodation || arrival || departure || input.request)) throw problem('Travel and accommodation details require an attending response.', 400)
  return db.phaseRegistration.upsert({ where: { phaseId_studentId: { phaseId, studentId } },
    create: { phaseId, studentId, attendance: input.attendance, accommodation: input.accommodation, arrival, departure, request: input.request ?? null },
    update: { attendance: input.attendance, accommodation: input.accommodation, arrival, departure, request: input.request ?? null } })
}

export async function studentPhases(db: PrismaClient, userId: string) {
  const now = businessNow()
  const records = await db.phaseEligibility.findMany({ where: {
    student: { userId }, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] },
    phase: { status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] }, event: { managed: true, status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] } } },
  }, include: { phase: { include: { event: { select: { id: true, name: true, timezone: true, instructions: true, status: true, registrationDeadline: true } } } } },
  orderBy: [{ phase: { accommodationStart: 'asc' } }, { phaseId: 'asc' }], take: 100 })
  const registrations = records.length ? await db.phaseRegistration.findMany({
    where: { studentId: records[0].studentId, phaseId: { in: records.map(record => record.phaseId) } },
  }) : []
  const byPhase = new Map(registrations.map(registration => [registration.phaseId, registration]))
  return records.map(record => ({
    eligibility: { state: record.state, reason: record.reason, snapshot: record.snapshot },
    registration: byPhase.get(record.phaseId) ?? null,
    phase: { ...record.phase,
      registrationOpenNow: record.phase.status === 'PUBLISHED'
        && !!(record.phase.registrationDeadline ?? record.phase.event.registrationDeadline)
        && now < (record.phase.registrationDeadline ?? record.phase.event.registrationDeadline)!
        && (!record.phase.registrationOpen || now >= record.phase.registrationOpen),
      bookingOpenNow: record.phase.status === 'PUBLISHED' && record.phase.event.status === 'PUBLISHED'
        && !!record.phase.bookingOpen && !!record.phase.bookingClose
        && now >= record.phase.bookingOpen && now < record.phase.bookingClose,
    },
  }))
}

export async function studentPhase(db: PrismaClient, phaseId: string, userId: string) {
  const record = await db.phaseEligibility.findFirst({ where: {
    phaseId, student: { userId }, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] },
    phase: { status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] }, event: { managed: true, status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] } } },
  }, include: { phase: { include: { event: { select: { id: true, name: true, timezone: true, instructions: true, status: true } } } } } })
  if (!record) throw problem('Phase not found.', 404)
  const [registration, allocationSummary] = await Promise.all([
    db.phaseRegistration.findUnique({ where: { phaseId_studentId: { phaseId, studentId: record.studentId } } }),
    db.phaseBedAllocation.groupBy({ by: ['category','pool'], where: { phaseId, active: true, pool: 'GENERAL' }, _count: true }),
  ])
  return { eligibility: { state: record.state, reason: record.reason, snapshot: record.snapshot }, registration,
    phase: record.phase, accommodationOptions: allocationSummary }
}

export const phaseIdSchema = id
