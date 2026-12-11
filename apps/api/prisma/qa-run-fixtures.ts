import { PrismaClient } from '@prisma/client'
import { evaluatePhaseRoster } from '../src/modules/immersion/phases.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../src/config/qa-safety.js'

assertQaEnvironment()
if (process.env.QA_ENVIRONMENT !== 'disposable') throw new Error('QA run fixtures may only be applied to a disposable test-run database.')
const db = new PrismaClient()
const eventId = 'demo-dec-2026-immersion'
const phaseIds = ['demo-dec-2026-phase-1', 'demo-dec-2026-phase-2']

try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const femalePhase2 = await db.studentProfile.findUniqueOrThrow({ where: { id: 'demo-student-0006' }, select: { id: true, userId: true, batchId: true } })
  await db.studentProfile.update({ where: { id: femalePhase2.id }, data: {
    semesterId: 'demo-semester-3', specializationCode: 'AICS', accommodationCategory: 'WOMEN', verification: 'VERIFIED', academicStatus: 'ACTIVE',
  } })
  await db.studentAcademicHistory.updateMany({ where: { studentId: femalePhase2.id, endedAt: null }, data: { semesterId: 'demo-semester-3', specializationCode: 'AICS' } })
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

  const sharedRoom = await db.room.findFirstOrThrow({ where: { id: 'demo-raman-floor-0-room-0-001' }, select: { id: true, floor: { select: { hostelId: true } } } })
  await db.keyAsset.upsert({ where: { code: 'QA-RUN-SHARED-RAMAN-001' },
    create: { id: 'qa-run-shared-key-raman-001', code: 'QA-RUN-SHARED-RAMAN-001', label: 'Synthetic shared room key', hostelId: sharedRoom.floor.hostelId, roomId: sharedRoom.id, shared: true },
    update: { label: 'Synthetic shared room key', hostelId: sharedRoom.floor.hostelId, roomId: sharedRoom.id, shared: true } })

  const counts = {
    students: await db.studentProfile.count(), verified: await db.studentProfile.count({ where: { verification: 'VERIFIED' } }),
    pending: await db.studentProfile.count({ where: { verification: 'PENDING' } }),
    femalePhase1: await db.phaseEligibility.count({ where: { phaseId: phaseIds[0], state: 'ELIGIBLE', student: { accommodationCategory: 'WOMEN' } } }),
    femalePhase2: await db.phaseEligibility.count({ where: { phaseId: phaseIds[1], state: 'ELIGIBLE', student: { accommodationCategory: 'WOMEN' } } }),
    sharedKeys: await db.keyAsset.count({ where: { code: 'QA-RUN-SHARED-RAMAN-001', shared: true } }),
  }
  process.stdout.write(JSON.stringify({ fixtureVersion: '12c1-v1', runId: process.env.QA_TEST_RUN_ID, counts }, null, 2) + '\n')
} finally {
  await db.$disconnect()
}
