import { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { evaluatePhaseRoster } from '../src/modules/immersion/phases.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../src/config/qa-safety.js'
import { hashPassword } from '../src/services/password.js'

assertQaEnvironment()
if (process.env.QA_ENVIRONMENT !== 'disposable') throw new Error('QA run fixtures may only be applied to a disposable test-run database.')
const db = new PrismaClient()
const eventId = 'demo-dec-2026-immersion'
const phaseIds = ['demo-dec-2026-phase-1', 'demo-dec-2026-phase-2']

async function seedAssistantCrossInstituteFixture() {
  if (process.env.QA_ASSISTANT_CROSS_INSTITUTE !== 'true') return null
  const runId = process.env.QA_TEST_RUN_ID!
  const passwordHash = await hashPassword(process.env.DEMO_PASSWORD!)
  const startsAt = new Date('2030-01-10T00:00:00.000Z')
  const endsAt = new Date('2030-01-20T00:00:00.000Z')
  const userId = 'qa-cross-institute-student-c'
  const instituteId = 'qa-institute-b'
  const programmeId = 'qa-programme-institute-b'
  const batchId = 'qa-batch-institute-b'
  const hostelId = 'qa-hostel-institute-b'
  const floorId = 'qa-floor-institute-b'
  const roomId = 'qa-room-institute-b'
  const bedId = 'qa-bed-institute-b'
  const eventId = 'qa-event-institute-b'
  const phaseId = 'qa-phase-institute-b'
  const bookingId = 'qa-booking-institute-b'
  const passId = 'qa-pass-institute-b'
  await db.$transaction(async tx => {
    await tx.institute.upsert({ where: { id: instituteId }, create: { id: instituteId, code: 'QA-INSTITUTE-B', name: 'Synthetic Institute B', isDemo: true }, update: {} })
    await tx.programme.upsert({ where: { id: programmeId }, create: { id: programmeId, instituteId, code: 'QA-PROGRAMME-B', name: 'Synthetic Programme B' }, update: { instituteId } })
    await tx.batch.upsert({ where: { id: batchId }, create: { id: batchId, programmeId, name: 'Synthetic Institute B Cohort' }, update: { programmeId } })
    await tx.user.upsert({ where: { id: userId },
      create: { id: userId, name: 'Synthetic Student C', email: 'studentc@campussync.example', role: 'STUDENT', isDemo: true, passwordHash },
      update: { name: 'Synthetic Student C', email: 'studentc@campussync.example', role: 'STUDENT', isDemo: true, passwordHash } })
    await tx.studentProfile.upsert({ where: { id: userId },
      create: { id: userId, userId, registrationNo: 'QA-CROSS-INSTITUTE-C', batchId, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' },
      update: { batchId, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' } })
    await tx.hostel.upsert({ where: { id: hostelId },
      create: { id: hostelId, instituteId, name: 'Synthetic Institute B Hostel', audience: 'Men', code: 'QA-B-HOSTEL', isDemo: true }, update: { instituteId } })
    await tx.floor.upsert({ where: { id: floorId },
      create: { id: floorId, hostelId, level: 0, label: 'Synthetic Ground' }, update: {} })
    await tx.room.upsert({ where: { floorId_number: { floorId, number: 'QA-B-001' } },
      create: { id: roomId, floorId, number: 'QA-B-001', capacity: 1, status: 'ACTIVE' }, update: {} })
    await tx.bed.upsert({ where: { id: bedId }, create: { id: bedId, roomId, label: 'QA-BED-1', status: 'ACTIVE' }, update: { roomId, status: 'ACTIVE' } })
    await tx.immersionEvent.upsert({ where: { id: eventId },
      create: { id: eventId, programmeId, name: 'Synthetic Institute B Immersion', location: 'Synthetic QA location', startsAt, endsAt,
        isDemo: true, managed: true, status: 'PUBLISHED', accommodationStart: startsAt, accommodationEnd: endsAt,
        bookingOpen: new Date('2029-01-01T00:00:00.000Z'), bookingClose: new Date('2029-12-31T23:59:59.000Z'), instructions: 'Synthetic QA fixture only.' },
      update: { programmeId, startsAt, endsAt, status: 'PUBLISHED', archivedAt: null } })
    await tx.immersionPhase.upsert({ where: { id: phaseId },
      create: { id: phaseId, eventId, name: 'Synthetic Institute B Phase', number: 1, status: 'PUBLISHED', accommodationStart: startsAt,
        accommodationEnd: endsAt, bookingOpen: new Date('2029-01-01T00:00:00.000Z'), bookingClose: new Date('2029-12-31T23:59:59.000Z'),
        publishedAt: new Date('2029-01-01T00:00:00.000Z'), instructions: 'Synthetic QA fixture only.' },
      update: { eventId, accommodationStart: startsAt, accommodationEnd: endsAt, status: 'PUBLISHED', archivedAt: null } })
    await tx.studentBooking.upsert({ where: { id: bookingId },
      create: { id: bookingId, reference: 'QA-INSTITUTE-B-BOOKING-C', eventId, phaseId, studentId: userId, bedId, status: 'CONFIRMED', startsAt, endsAt, idempotencyKey: `qa-cross-institute-${runId}` },
      update: { eventId, phaseId, studentId: userId, bedId, status: 'CONFIRMED', startsAt, endsAt, cancelledAt: null } })
    await tx.digitalAllotmentPass.upsert({ where: { id: passId },
      create: { id: passId, bookingId, version: 1, tokenHash: createHash('sha256').update(`invalid-synthetic-pass-${runId}`).digest('hex'), status: 'ACTIVE', expiresAt: endsAt },
      update: { bookingId, status: 'ACTIVE', expiresAt: endsAt, revokedAt: null, reason: null } })
  })
  return { student: 1, institute: instituteId, booking: 1, pass: 1 }
}

try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const assistantCrossInstitute = await seedAssistantCrossInstituteFixture()
  const femalePhase2 = await db.studentProfile.findUniqueOrThrow({ where: { id: 'demo-student-0006' }, select: { id: true, userId: true, batchId: true } })
  await db.studentProfile.update({ where: { id: femalePhase2.id }, data: {
    semesterId: 'demo-semester-5', specializationCode: 'AICS', accommodationCategory: 'WOMEN', verification: 'VERIFIED', academicStatus: 'ACTIVE',
  } })
  await db.studentAcademicHistory.updateMany({ where: { studentId: femalePhase2.id, endedAt: null }, data: { semesterId: 'demo-semester-5', specializationCode: 'AICS' } })
  const phase2 = await db.immersionPhase.findUniqueOrThrow({ where: { id: phaseIds[1] } })
  const phase2Roster = await evaluatePhaseRoster(db, phase2.id)
  const phase2Row = phase2Roster.rows.find(row => row.studentId === femalePhase2.id)
  if (!phase2Row || phase2Row.state !== 'ELIGIBLE') throw new Error('Expected synthetic female Phase 2 student is not eligible under the configured phase rules.')
  await db.phaseEligibility.upsert({
    where: { phaseId_studentId: { phaseId: phase2.id, studentId: femalePhase2.id } },
    create: { phaseId: phase2.id, studentId: femalePhase2.id, state: phase2Row.state, reason: phase2Row.reason, manual: phase2Row.manual,
      snapshot: { programmeCode: phase2Row.programmeCode, specializationCode: phase2Row.specializationCode, semesterOrdinal: phase2Row.semesterOrdinal,
        batchId: phase2Row.batchId, cohortId: phase2Row.cohortId, verification: phase2Row.verification, academicStatus: phase2Row.academicStatus } },
    update: { state: phase2Row.state, reason: phase2Row.reason, manual: phase2Row.manual },
  })
  await db.immersionEligibility.upsert({ where: { eventId_studentId: { eventId, studentId: femalePhase2.id } },
    create: { eventId, studentId: femalePhase2.id, state: 'ELIGIBLE', reason: 'Synthetic QA female Phase 2 fixture', manual: false },
    update: { state: 'ELIGIBLE', reason: 'Synthetic QA female Phase 2 fixture', manual: false } })
  await db.immersionRegistration.upsert({ where: { eventId_studentId: { eventId, studentId: femalePhase2.id } },
    create: { eventId, studentId: femalePhase2.id, attendance: 'ATTENDING', accommodation: true },
    update: { attendance: 'ATTENDING', accommodation: true } })
  await db.phaseRegistration.upsert({ where: { phaseId_studentId: { phaseId: phase2.id, studentId: femalePhase2.id } },
    create: { phaseId: phase2.id, studentId: femalePhase2.id, attendance: 'ATTENDING', accommodation: true },
    update: { attendance: 'ATTENDING', accommodation: true } })

  await db.studentProfile.update({ where: { id: 'demo-student-0005' }, data: { verification: 'PENDING' } })
  await db.studentProfile.update({ where: { id: 'demo-student-0007' }, data: { semesterId: null, specializationCode: null, verification: 'PENDING' } })
  await db.studentAcademicHistory.updateMany({ where: { studentId: 'demo-student-0007', endedAt: null }, data: { endedAt: new Date() } })

  // Seed reproducible student-reported attendance only for profiles that the
  // configured phase rules already recognize as eligible. Keep one phase per
  // student so the fixture does not invent dual-phase assignments.
  const eligibleRegistrations = await db.phaseEligibility.findMany({
    where: { phaseId: { in: phaseIds }, state: { in: ['ELIGIBLE', 'MANUALLY_APPROVED'] },
      student: { verification: 'VERIFIED', academicStatus: 'ACTIVE', user: { isDemo: true } } },
    select: { phaseId: true, studentId: true, student: { select: { id: true } } },
    orderBy: [{ phaseId: 'asc' }, { studentId: 'asc' }],
  })
  const assignedStudents = new Set<string>()
  for (const row of eligibleRegistrations) {
    if (assignedStudents.has(row.studentId)) continue
    assignedStudents.add(row.studentId)
    await db.immersionRegistration.upsert({ where: { eventId_studentId: { eventId, studentId: row.studentId } },
      create: { eventId, studentId: row.studentId, attendance: 'ATTENDING', accommodation: true },
      update: { attendance: 'ATTENDING', accommodation: true } })
    await db.phaseRegistration.upsert({ where: { phaseId_studentId: { phaseId: row.phaseId, studentId: row.studentId } },
      create: { phaseId: row.phaseId, studentId: row.studentId, attendance: 'ATTENDING', accommodation: true },
      update: { attendance: 'ATTENDING', accommodation: true } })
  }

  const sharedRoom = await db.room.findFirstOrThrow({ where: { id: 'demo-raman-floor-0-room-0-001' }, select: { id: true, floor: { select: { hostelId: true } } } })
  await db.keyAsset.upsert({ where: { code: 'QA-RUN-SHARED-RAMAN-001' },
    create: { id: 'qa-run-shared-key-raman-001', code: 'QA-RUN-SHARED-RAMAN-001', label: 'Synthetic shared room key', hostelId: sharedRoom.floor.hostelId, roomId: sharedRoom.id, shared: true },
    update: { label: 'Synthetic shared room key', hostelId: sharedRoom.floor.hostelId, roomId: sharedRoom.id, shared: true } })

  const counts = {
    students: await db.studentProfile.count(), verified: await db.studentProfile.count({ where: { verification: 'VERIFIED' } }),
    pending: await db.studentProfile.count({ where: { verification: 'PENDING' } }),
    femalePhase1: await db.phaseEligibility.count({ where: { phaseId: phaseIds[0], state: 'ELIGIBLE', student: { accommodationCategory: 'WOMEN' } } }),
    femalePhase2: await db.phaseEligibility.count({ where: { phaseId: phaseIds[1], state: 'ELIGIBLE', student: { accommodationCategory: 'WOMEN' } } }),
    eligibleAttendanceRegistrations: assignedStudents.size,
    sharedKeys: await db.keyAsset.count({ where: { code: 'QA-RUN-SHARED-RAMAN-001', shared: true } }),
  }
  process.stdout.write(JSON.stringify({ fixtureVersion: process.env.QA_FIXTURE_VERSION, runId: process.env.QA_TEST_RUN_ID, counts,
    assistantCrossInstitute: assistantCrossInstitute ? { enabled: true, ...assistantCrossInstitute } : { enabled: false } }, null, 2) + '\n')
} finally {
  await db.$disconnect()
}
