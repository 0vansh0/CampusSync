import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { PrismaClient } from '@prisma/client'

const retainedEventName = 'December 2026 Campus Immersion'
const retainedEventId = 'demo-dec-2026-immersion'
const expectedPhases = [
  { id: 'demo-dec-2026-phase-1', number: 1, start: '2026-12-10T08:30:00.000Z', end: '2026-12-19T04:30:00.000Z' },
  { id: 'demo-dec-2026-phase-2', number: 2, start: '2026-12-20T08:30:00.000Z', end: '2026-12-29T04:30:00.000Z' },
]
const backupPath = process.argv.find(value => value.startsWith('--backup='))?.slice('--backup='.length)
const apply = process.argv.includes('--apply')
const db = new PrismaClient()

function assertLocalSyntheticDatabase() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Refusing reset: NODE_ENV must be development.')
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('Refusing reset: DATABASE_URL is missing.')
  const url = new URL(raw)
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname) || url.pathname !== '/campussync') {
    throw new Error('Refusing reset: only the verified local database campussync is allowed.')
  }
}

async function verifyBackup() {
  if (!backupPath) throw new Error('Pass --backup=<verified backup path> before preview or apply.')
  const absolutePath = resolve(backupPath)
  const insideWorkspace = relative(process.cwd(), absolutePath)
  if (insideWorkspace && !insideWorkspace.startsWith(`..${sep}`) && insideWorkspace !== '..') throw new Error('Refusing reset: backup must be stored outside the workspace and public web directories.')
  const bytes = await readFile(absolutePath)
  const hash = createHash('sha256').update(bytes).digest('hex').toUpperCase()
  const marker = JSON.parse(await readFile(resolve(dirname(absolutePath), 'restore-verified.json'), 'utf8')) as { verified?: boolean; database?: string; sha256?: string; restoredTableCount?: number }
  if (marker.verified !== true || marker.database !== 'campussync' || marker.sha256 !== hash || marker.restoredTableCount !== 74) throw new Error('Refusing reset: backup is not accompanied by a matching successful isolated-restore verification record.')
  return { path: absolutePath, sha256: hash, restoreVerified: true }
}

async function ensureScope() {
  const actual = await db.$queryRaw<Array<{ database: string; version: string }>>`SELECT current_database() AS database, version() AS version`
  if (actual[0]?.database !== 'campussync' || !actual[0].version.startsWith('PostgreSQL 16.')) throw new Error('Refusing reset: connected PostgreSQL instance differs from the verified target.')
  const [students, nonDemoStudents, nonDemoEvents, nonDemoHostels, institute, retained, allEvents, hostelCount, otherInstituteHostels] = await Promise.all([
    db.studentProfile.count(),
    db.user.count({ where: { role: 'STUDENT', isDemo: false } }),
    db.immersionEvent.count({ where: { isDemo: false } }),
    db.hostel.count({ where: { isDemo: false } }),
    db.institute.findMany({ select: { id: true, isDemo: true } }),
    db.immersionEvent.findFirst({ where: { id: retainedEventId, name: retainedEventName, isDemo: true }, include: { phases: { orderBy: { number: 'asc' } } } }),
    db.immersionEvent.findMany({ select: { id: true, isDemo: true } }),
    db.hostel.count(),
    db.hostel.count({ where: { instituteId: { not: 'demo-institute' } } }),
  ])
  if (nonDemoStudents !== 0 || nonDemoEvents !== 0 || nonDemoHostels !== 0 || hostelCount === 0 || otherInstituteHostels !== 0 || institute.length !== 1 || institute.some(item => !item.isDemo)) {
    throw new Error('Refusing reset: unexpected non-synthetic student, event, hostel, or institute records were found.')
  }
  if (students !== await db.user.count({ where: { role: 'STUDENT' } })) throw new Error('Refusing reset: student profiles and student accounts do not match.')
  if (allEvents.some(event => !event.isDemo)) throw new Error('Refusing reset: a non-demo immersion event exists.')
  if (!retained || retained.status !== 'PUBLISHED' || retained.timezone !== 'Asia/Kolkata' || retained.phases.length !== 2) throw new Error('Refusing reset: retained December event is missing or has unexpected configuration.')
  for (let index = 0; index < expectedPhases.length; index++) {
    const expected = expectedPhases[index]!
    const phase = retained.phases[index]
    if (!phase || phase.id !== expected.id || phase.number !== expected.number || phase.status !== 'PUBLISHED'
      || phase.accommodationStart.toISOString() !== expected.start || phase.accommodationEnd.toISOString() !== expected.end) {
      throw new Error('Refusing reset: retained December phase configuration does not match the verified schedule.')
    }
  }
  return { target: actual[0], studentAccounts: students, retained, instituteId: institute[0]!.id, obsoleteEventIds: allEvents.filter(event => event.id !== retainedEventId).map(event => event.id) }
}

const countModels = [
  'user','studentProfile','studentAcademicHistory','studentImport','refreshSession','notification','scheduledJob',
  'immersionEligibility','immersionRegistration','phaseEligibility','phaseRegistration','studentBooking','studentBookingHistory',
  'digitalAllotmentPass','arrivalSlotReservation','arrivalDelay','physicalAdmission','checkoutRequest','checkoutRecord',
  'lateDepartureRequest','keyCustody','keyReturnEvent','roommateGroup','groupMembership','groupInvitation','roomInvitation',
  'roommateGroupPreference','groupBookingProposal','proposedBedAssignment','groupBookingConsent','bookingWaitlistEntry',
  'assistanceCase','supportTicket','supportMessage','supportTicketHistory','housekeepingTask','turnoverTask','roomConditionReport',
  'roomReadiness','turnoverPlan','maintenance','immersionEvent','immersionPhase','immersionBatch','immersionBedAllocation',
  'phaseBedAllocation','bookingPolicy','bookingWindow','announcement','immersionCommand','arrivalSlot','departureSlot','bedReservation','inventoryOperation',
  'checkInCounter','counterStaffAssignment','auditLog','hostel','hostelBlock','floor','room','bed','keyAsset','inventoryProtection',
  'housekeepingChecklist','staffProfile','institute','programme','batch','semester','academicYear','academicSession','cohort',
] as const

async function counts(client: PrismaClient) {
  const entries = await Promise.all(countModels.map(async model => [model, await (client[model] as { count: () => Promise<number> }).count()] as const))
  return Object.fromEntries(entries)
}

async function runReset() {
  assertLocalSyntheticDatabase()
  const backup = await verifyBackup()
  const scope = await ensureScope()
  const before = await counts(db)
  const oldEventIds = scope.obsoleteEventIds
  const oldPhaseIds = await db.immersionPhase.findMany({ where: { eventId: { in: oldEventIds } }, select: { id: true } }).then(rows => rows.map(row => row.id))
  const plan = {
    target: { environment: process.env.NODE_ENV, database: scope.target.database, server: 'local PostgreSQL 16' },
    backup,
    scheduledForDeletion: {
      syntheticStudentsAndAccounts: before.studentProfile,
      studentAcademicHistory: before.studentAcademicHistory,
      studentImports: before.studentImport,
      reservationsAndOperationalRecords: before.studentBooking,
      passes: before.digitalAllotmentPass,
      oldSyntheticEvents: oldEventIds.length,
      allSyntheticEventAndPhaseEligibilityRecords: before.immersionEligibility + before.phaseEligibility,
      studentNotificationsAndJobs: before.notification + before.scheduledJob,
      syntheticReadinessRecordsRequireFreshVerification: before.roomReadiness,
    explicitlyMarkedSeedMaintenanceRestrictions: await db.maintenance.count({ where: { id: { in: ['demo-maintenance-1','demo-maintenance-2'] }, reason: { startsWith: 'Synthetic example ·' } } }),
    },
    preserved: {
      administrators: await db.user.count({ where: { role: 'ADMIN' } }),
      staffAccounts: await db.user.count({ where: { role: 'STAFF' } }),
      retainedEvent: retainedEventName,
      retainedPhases: expectedPhases.map(phase => phase.id),
      hostelRoomsBeds: [before.hostel, before.room, before.bed],
      auditRecords: before.auditLog,
      policiesAndReleasedInventoryForRetainedEvent: true,
      validMaintenanceRestrictions: 'preserve; remove only the two seed rows explicitly marked Synthetic example',
    },
    expectedPostReset: { studentAccounts: 0, studentProfiles: 0, studentBookings: 0, activeHolds: 0, invitations: 0, waitlist: 0, passes: 0, arrivalReservations: 0, physicalAdmissions: 0, checkoutRecords: 0, supportTickets: 0 },
  }
  console.log(JSON.stringify({ preview: plan, preResetCounts: before }, null, 2))
  if (!apply) {
    console.log('\nDry run only. No database rows were changed. To execute, use --apply and type the required confirmation phrase.')
    return
  }
  const phrase = 'RESET SYNTHETIC CAMPUSSYNC DATABASE campussync'
  const reader = createInterface({ input: stdin, output: stdout })
  const answer = await reader.question(`\nType exactly "${phrase}" to continue: `)
  reader.close()
  if (answer !== phrase) throw new Error('Confirmation did not match; no data was deleted.')

  await db.$transaction(async tx => {
    const deleteAll = async (model: string) => (tx[model as keyof typeof tx] as unknown as { deleteMany: () => Promise<{ count: number }> }).deleteMany()
    const deleteWhere = async (model: string, where: unknown) => (tx[model as keyof typeof tx] as unknown as { deleteMany(args: { where: unknown }): Promise<{ count: number }> }).deleteMany({ where })

    // Remove record leaves before their restricting parents. All these are synthetic demo transactions.
    for (const model of ['arrivalDelay','checkoutRecord','checkoutRequest','lateDepartureRequest','keyReturnEvent','keyCustody','physicalAdmission','digitalAllotmentPass','arrivalSlotReservation','assistanceCase','supportMessage','supportTicketHistory','supportTicket','roomInvitation','bookingWaitlistEntry','groupInvitation','groupMembership','roommateGroupPreference','studentBookingHistory','studentBooking','groupBookingConsent','proposedBedAssignment','groupBookingProposal','roommateGroup']) {
      await deleteAll(model)
    }
    await deleteAll('phaseEligibility'); await deleteAll('phaseRegistration'); await deleteAll('immersionEligibility'); await deleteAll('immersionRegistration')
    await deleteAll('roomConditionReport'); await deleteAll('roomReadiness'); await deleteAll('housekeepingTask'); await deleteAll('turnoverTask')
    await deleteAll('notification'); await deleteAll('scheduledJob')
    await deleteWhere('studentAcademicHistory', {})
    await deleteWhere('studentImport', { instituteId: scope.instituteId })
    await deleteWhere('refreshSession', { user: { role: 'STUDENT' } })
    await deleteWhere('bookingWindow', { studentId: { not: null } })
    await deleteWhere('immersionCommand', { eventId: { in: oldEventIds } })
    await deleteWhere('maintenance', { id: { in: ['demo-maintenance-1','demo-maintenance-2'] }, reason: { startsWith: 'Synthetic example ·' } })
    await deleteWhere('immersionBedAllocation', { eventId: { in: oldEventIds } })
    await deleteWhere('bookingPolicy', { eventId: { in: oldEventIds } })
    await deleteWhere('bookingWindow', { eventId: { in: oldEventIds } })
    await deleteWhere('announcement', { eventId: { in: oldEventIds } })
    await deleteWhere('immersionBatch', { eventId: { in: oldEventIds } })
    await deleteWhere('phaseBedAllocation', { phaseId: { in: oldPhaseIds } })
    await deleteWhere('roomReadiness', { phaseId: { in: oldPhaseIds } })
    await deleteWhere('arrivalSlot', { phaseId: { in: oldPhaseIds } })
    await deleteWhere('departureSlot', { phaseId: { in: oldPhaseIds } })
    await deleteWhere('counterStaffAssignment', { counter: { phaseId: { in: oldPhaseIds } } })
    await deleteWhere('checkInCounter', { phaseId: { in: oldPhaseIds } })
    await deleteWhere('turnoverPlan', { OR: [{ fromPhaseId: { in: oldPhaseIds } }, { toPhaseId: { in: oldPhaseIds } }] })
    await deleteWhere('immersionPhase', { id: { in: oldPhaseIds } })
    await deleteWhere('immersionEvent', { id: { in: oldEventIds } })
    await deleteWhere('immersionCommand', { eventId: retainedEventId })
    await deleteWhere('studentProfile', {})
    await deleteWhere('user', { role: 'STUDENT' })

    const remaining = await tx.studentProfile.count()
    const remainingStudents = await tx.user.count({ where: { role: 'STUDENT' } })
    const remainingBookings = await tx.studentBooking.count()
    if (remaining || remainingStudents || remainingBookings) throw new Error('Post-reset verification failed; transaction rolled back.')
    const admins = await tx.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
    if (!admins) throw new Error('Cannot record reset audit: no administrator account remains.')
    await tx.auditLog.create({ data: { actorId: admins.id, targetType: 'DATABASE_RESET', targetId: retainedEventId, action: 'SYNTHETIC_STUDENT_DATA_RESET', detail: { backupFile: basename(backup.path), backupSha256: backup.sha256, deletedStudents: before.studentProfile, deletedAccounts: before.studentProfile, deletedOldEvents: oldEventIds.length, retainedEventId, resetAt: new Date().toISOString() } } })
  }, { timeout: 120_000, maxWait: 10_000 })
  const after = await counts(db)
  console.log(JSON.stringify({ reset: 'committed', before, after }, null, 2))
}

try {
  assertLocalSyntheticDatabase()
  await runReset()
} finally {
  await db.$disconnect()
}
