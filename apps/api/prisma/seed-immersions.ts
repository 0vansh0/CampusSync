import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { inventoryWrite } from '../src/modules/inventory/core.js'
import { dispatchJobs, publish, releasePreview, saveDraft } from '../src/modules/immersion/service.js'
import { releasePhaseInventory } from '../src/modules/immersion/phase-inventory.js'
import { evaluatePhaseRoster } from '../src/modules/immersion/phases.js'
import type { Draft } from '../src/modules/immersion/model.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../src/config/qa-safety.js'

assertQaEnvironment()
if (process.env.NODE_ENV !== 'development' || process.env.DEMO_SEED !== 'true') throw new Error('Demo immersion seed requires development mode and DEMO_SEED=true.')
const leadDays = Number(process.env.DEMO_IMMERSION_LEAD_DAYS ?? 21)
if (!Number.isInteger(leadDays) || leadDays < 10 || leadDays > 180) throw new Error('Set DEMO_IMMERSION_LEAD_DAYS from 10 to 180.')
const db = new PrismaClient()
const admin = 'demo-admin-01'
const programmeId = 'demo-hybrid'
const instituteId = 'demo-institute'
const yearId = 'demo-academic-year'
const sessionId = 'demo-academic-session'
const day = 86_400_000
const reference = new Date()
reference.setUTCHours(4,30,0,0)
const daysFrom = (date: Date, days: number) => new Date(date.getTime() + days * day)
const iso = (date: Date, days: number) => daysFrom(date,days).toISOString()
const semesters = [1,2,3].map(ordinal => ({ id: 'demo-semester-' + ordinal, programmeId, ordinal, name: 'Semester ' + ordinal }))
const phaseProgrammeRows = [
  { id: programmeId, code: 'DEMO-BSMS', name: 'BS–MS Hybrid' },
  { id: 'demo-programme-bs', code: 'DEMO-BS', name: 'BS Hybrid' },
  { id: 'demo-programme-bsc', code: 'DEMO-BSC', name: 'BSc Hybrid' },
  { id: 'demo-programme-bba', code: 'DEMO-BBA', name: 'BBA Hybrid' },
  { id: 'demo-programme-bba-mba', code: 'DEMO-BBA-MBA', name: 'BBA–MBA Hybrid' },
]
const phaseOneRules = [
  ...phaseProgrammeRows.slice(0,3).map(programme => ({ programmeCode: programme.code, specializationMode: 'SELECTED', specializationCodes: ['AICS','CSDA'], semesterOrdinals: [1,2,4], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true })),
  { programmeCode: 'DEMO-BSC', specializationMode: 'SELECTED', specializationCodes: ['CSDA'], semesterOrdinals: [5], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true },
  ...phaseProgrammeRows.slice(3).map(programme => ({ programmeCode: programme.code, specializationMode: 'UNRESTRICTED', specializationCodes: [], semesterOrdinals: [1], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true })),
]
const phaseTwoRules = [
  ...phaseProgrammeRows.slice(0,3).map(programme => ({ programmeCode: programme.code, specializationMode: 'SELECTED', specializationCodes: ['AICS','CSDA'], semesterOrdinals: [3,6], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true })),
  { programmeCode: 'DEMO-BS', specializationMode: 'SELECTED', specializationCodes: ['AICS','CSDA'], semesterOrdinals: [7], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true },
  ...phaseProgrammeRows.slice(3).map(programme => ({ programmeCode: programme.code, specializationMode: 'UNRESTRICTED', specializationCodes: [], semesterOrdinals: [3,5], batchIds: [], cohortIds: [], requireVerified: true, requireActive: true })),
]
const room = (hostel: string, room: string, floor = 1) => 'demo-' + hostel + '-floor-' + floor + '-room-' + floor + '-' + room

async function academicFoundation() {
  const start = daysFrom(reference,-730)
  const end = daysFrom(reference,730)
  await inventoryWrite(db, async tx => {
    if (!await tx.programme.findUnique({ where: { id: programmeId } })) throw new Error('Run the Milestone 1 demo seed first.')
    for (const programme of phaseProgrammeRows.slice(1)) await tx.programme.upsert({
      where: { instituteId_code: { instituteId, code: programme.code } },
      create: { id: programme.id, instituteId, code: programme.code, name: programme.name }, update: { name: programme.name, archivedAt: null },
    })
    const phaseSemesters = phaseProgrammeRows.flatMap(programme => Array.from({ length: 7 }, (_, index) => ({
      id: programme.id === programmeId ? `demo-semester-${index + 1}` : `${programme.id}-semester-${index + 1}`,
      programmeId: programme.id, ordinal: index + 1, name: `Semester ${index + 1}`,
    })))
    await tx.academicYear.upsert({ where: { id: yearId },
      create: { id: yearId,instituteId,name: 'Synthetic academic year',startsAt: start,endsAt: end },
      update: { startsAt: start,endsAt: end },
    })
    await tx.academicSession.upsert({ where: { id: sessionId },
      create: { id: sessionId,yearId,name: 'Synthetic hybrid session',startsAt: start,endsAt: end },
      update: { startsAt: start,endsAt: end },
    })
    await tx.semester.createMany({ data: phaseSemesters, skipDuplicates: true })
    for (let index = 0; index < 3; index++) {
      const id = 'demo-cohort-' + index
      await tx.cohort.upsert({ where: { id }, create: { id, instituteId, name: 'Synthetic admission cohort ' + (index + 1), admissionYear: 2024 + index },update: {} })
      await tx.batch.updateMany({ where: { id: 'demo-batch-' + index, cohortId: null },data: { cohortId: id } })
    }
    const bscCohort = await tx.cohort.upsert({ where: { id: 'demo-cohort-bsc' }, create: { id: 'demo-cohort-bsc', instituteId, name: 'Synthetic BSc admission cohort', admissionYear: 2025 }, update: {} })
    await tx.batch.upsert({ where: { programmeId_name: { programmeId: 'demo-programme-bsc', name: 'Synthetic BSc CSDA cohort' } },
      create: { id: 'demo-batch-bsc', programmeId: 'demo-programme-bsc', cohortId: bscCohort.id, name: 'Synthetic BSc CSDA cohort' }, update: { cohortId: bscCohort.id, archivedAt: null } })
    const students = await tx.studentProfile.findMany({ where: { user: { isDemo: true },batch: { programmeId },semesterId: null, id: { startsWith: 'demo-student-' } },select: { id: true, batchId: true,registrationNo: true } })
    if (students.length) {
      const studentIds = students.map(student => student.id)
      const now = new Date()
      const categoryFor = (registration: string) => Number(registration.split('-').at(-1)) % 4 === 0 ? 'WOMEN' : 'MEN'
      await tx.studentAcademicHistory.updateMany({ where: { studentId: { in: studentIds }, endedAt: null },data: { endedAt: now } })
      for (const category of ['MEN','WOMEN']) await tx.studentProfile.updateMany({
        where: { id: { in: students.filter(student => categoryFor(student.registrationNo) === category).map(student => student.id) } },
        data: { semesterId: semesters[2].id, verification: 'VERIFIED', accommodationCategory: category },
      })
      await tx.studentAcademicHistory.createMany({ data: students.map(student => ({ studentId: student.id, programmeId,batchId: student.batchId,
        semesterId: semesters[2].id, startedAt: now })) })
    }
    for (const [studentId, semester, specialization] of [['demo-student-0001', 3, 'AICS'], ['demo-student-0002', 3, 'AICS'], ['demo-student-0003', 5, 'CSDA'], ['demo-student-0004', 5, 'CSDA']] as const) {
      const profile = await tx.studentProfile.findUnique({ where: { id: studentId }, select: { id: true, batchId: true } })
      if (!profile) continue
      if (studentId === 'demo-student-0001') await tx.user.update({ where: { id: studentId }, data: { name: 'Vansh Raj' } })
      const phaseOneTester = studentId === 'demo-student-0003' || studentId === 'demo-student-0004'
      const targetProgrammeId = phaseOneTester ? 'demo-programme-bsc' : programmeId
      const targetBatchId = phaseOneTester ? 'demo-batch-bsc' : profile.batchId
      const targetSemesterId = phaseOneTester ? 'demo-programme-bsc-semester-5' : semesters[semester - 1].id
      const accommodationCategory = studentId === 'demo-student-0004' ? 'WOMEN' : 'MEN'
      await tx.studentProfile.update({ where: { id: studentId }, data: { batchId: targetBatchId, semesterId: targetSemesterId, specializationCode: specialization, verification: 'VERIFIED', academicStatus: 'ACTIVE', accommodationCategory } })
      const activeHistory = await tx.studentAcademicHistory.findFirst({ where: { studentId, endedAt: null }, orderBy: { startedAt: 'desc' } })
      if (activeHistory && activeHistory.programmeId === targetProgrammeId && activeHistory.batchId === targetBatchId) await tx.studentAcademicHistory.update({ where: { id: activeHistory.id }, data: { semesterId: targetSemesterId, specializationCode: specialization } })
      else {
        if (activeHistory) await tx.studentAcademicHistory.update({ where: { id: activeHistory.id }, data: { endedAt: new Date() } })
        await tx.studentAcademicHistory.create({ data: { studentId, programmeId: targetProgrammeId, batchId: targetBatchId, semesterId: targetSemesterId, specializationCode: specialization } })
      }
    }
  })
}

async function decemberPhasePreview() {
  const eventId = 'demo-dec-2026-immersion'
  const eventName = 'December 2026 Campus Immersion'
  const phase1Id = 'demo-dec-2026-phase-1'
  const phase2Id = 'demo-dec-2026-phase-2'
  const start1 = new Date('2026-12-10T08:30:00.000Z')
  const end1 = new Date('2026-12-19T04:30:00.000Z')
  const turnoverStart = end1
  const turnoverEnd = new Date('2026-12-20T08:30:00.000Z')
  const start2 = turnoverEnd
  const end2 = new Date('2026-12-29T04:30:00.000Z')
  const groupClose = new Date('2026-12-05T18:29:00.000Z')
  const adminExists = await db.user.findUnique({ where: { id: admin }, select: { id: true } })
  await db.programme.upsert({ where: { id: 'demo-programme-multiphase' }, create: { id: 'demo-programme-multiphase', instituteId, code: 'DEMO-MULTI', name: 'Multi-phase demonstration event' }, update: { name: 'Multi-phase demonstration event', archivedAt: null } })
  const event = await db.immersionEvent.upsert({
    where: { id: eventId },
    create: { id: eventId, programmeId: 'demo-programme-multiphase', name: eventName, location: 'IIT Patna demonstration campus', startsAt: start1, endsAt: end2, isDemo: true, managed: true, status: 'PUBLISHED', description: 'Synthetic December 2026 multi-phase campus immersion for the unofficial CampusSync prototype.', academicSessionId: sessionId, timezone: 'Asia/Kolkata', accommodationStart: start1, accommodationEnd: end2, registrationDeadline: new Date('2026-11-30T18:30:00.000Z'), bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start1, checkInOpen: start1, checkInClose: new Date(end2.getTime() - 60_000), instructions: 'Bring institute identification for arrival verification. This schedule and all inventory are synthetic demonstration data.', emergencyContact: 'CampusSync demonstration help desk · demo-help@campussync.example', expectedAttendance: 1000, releasedAt: new Date(), ...(adminExists ? { createdById: admin } : {}) },
    update: { programmeId: 'demo-programme-multiphase', semesterId: null, startsAt: start1, endsAt: end2, status: 'PUBLISHED', isDemo: true, managed: true, timezone: 'Asia/Kolkata', accommodationStart: start1, accommodationEnd: end2, registrationDeadline: new Date('2026-11-30T18:30:00.000Z'), bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start1, checkInOpen: start1, checkInClose: new Date(end2.getTime() - 60_000), releasedAt: new Date() },
  })
  const phaseBase = { eventId: event.id, status: 'PUBLISHED' as const, turnoverBufferMinutes: 1680, instructions: 'Synthetic demonstration phase. Bring institute identification for arrival verification.' }
  const phase1 = await db.immersionPhase.upsert({ where: { eventId_number: { eventId: event.id, number: 1 } }, create: {
    id: phase1Id, ...phaseBase, name: 'Phase 1', number: 1, accommodationStart: start1, accommodationEnd: end1, registrationOpen: new Date('2026-11-30T18:30:00.000Z'), registrationDeadline: groupClose, bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start1, groupOpen: new Date('2026-11-30T18:30:00.000Z'), groupClose, checkInOpen: start1, checkInClose: end1,
    checkoutDeadline: end1, rules: phaseOneRules, policy: { groups: true, maxGroupSize: 2 }, publishedAt: new Date(),
  }, update: { ...phaseBase, name: 'Phase 1', accommodationStart: start1, accommodationEnd: end1, registrationOpen: new Date('2026-11-30T18:30:00.000Z'), registrationDeadline: groupClose, bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start1, groupOpen: new Date('2026-11-30T18:30:00.000Z'), groupClose, checkInOpen: start1, checkInClose: end1, checkoutDeadline: end1, rules: phaseOneRules, policy: { groups: true, maxGroupSize: 2 }, publishedAt: new Date() } })
  const phase2 = await db.immersionPhase.upsert({ where: { eventId_number: { eventId: event.id, number: 2 } }, create: {
    id: phase2Id, ...phaseBase, name: 'Phase 2', number: 2, accommodationStart: start2, accommodationEnd: end2, registrationOpen: new Date('2026-11-30T18:30:00.000Z'), registrationDeadline: groupClose, groupOpen: new Date('2026-11-30T18:30:00.000Z'), groupClose, bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start2,
    checkInOpen: start2, checkInClose: end2, checkoutDeadline: end2, rules: phaseTwoRules, policy: { groups: true, maxGroupSize: 2 }, publishedAt: new Date(),
  }, update: { ...phaseBase, name: 'Phase 2', accommodationStart: start2, accommodationEnd: end2, registrationOpen: new Date('2026-11-30T18:30:00.000Z'), registrationDeadline: groupClose, groupOpen: new Date('2026-11-30T18:30:00.000Z'), groupClose, bookingOpen: new Date('2026-11-30T18:30:00.000Z'), bookingClose: start2, checkInOpen: start2, checkInClose: end2, checkoutDeadline: end2, rules: phaseTwoRules, policy: { groups: true, maxGroupSize: 2 }, publishedAt: new Date() } })

  const profiles = await db.studentProfile.findMany({ where: { id: { in: ['demo-student-0001', 'demo-student-0002', 'demo-student-0003', 'demo-student-0004'] } }, include: { user: { select: { id: true } } } })
  const p1 = profiles.find(profile => profile.id === 'demo-student-0001')
  const p2 = profiles.find(profile => profile.id === 'demo-student-0002')
  const p3 = profiles.find(profile => profile.id === 'demo-student-0003')
  const p4 = profiles.find(profile => profile.id === 'demo-student-0004')
  for (const phase of [phase1, phase2]) {
    const roster = await evaluatePhaseRoster(db, phase.id)
    for (const row of roster.rows) await db.phaseEligibility.upsert({
      where: { phaseId_studentId: { phaseId: phase.id, studentId: row.studentId } },
      create: { phaseId: phase.id, studentId: row.studentId, state: row.state, reason: row.reason, manual: row.manual,
        snapshot: { programmeCode: row.programmeCode, specializationCode: row.specializationCode, semesterOrdinal: row.semesterOrdinal,
          batchId: row.batchId, cohortId: row.cohortId, verification: row.verification, academicStatus: row.academicStatus } },
      update: row.manual ? {} : { state: row.state, reason: row.reason, manual: false, evaluatedAt: new Date(),
        snapshot: { programmeCode: row.programmeCode, specializationCode: row.specializationCode, semesterOrdinal: row.semesterOrdinal,
          batchId: row.batchId, cohortId: row.cohortId, verification: row.verification, academicStatus: row.academicStatus } },
    })
  }
  for (const [phase, profile, reason] of [[phase2, p1, 'Verified synthetic BS–MS AICS Semester 3 student'], [phase2, p2, 'Verified synthetic BS–MS AICS Semester 3 student'], [phase1, p3, 'Verified synthetic BSc CSDA Semester 5 student'], [phase1, p4, 'Verified synthetic BSc CSDA Semester 5 Phase 1 test account']] as const) {
    if (!profile) continue
    await db.immersionEligibility.upsert({ where: { eventId_studentId: { eventId: event.id, studentId: profile.id } }, create: { eventId: event.id, studentId: profile.id, state: 'ELIGIBLE', reason, manual: false }, update: { state: 'ELIGIBLE', reason, manual: false } })
    await db.immersionRegistration.upsert({ where: { eventId_studentId: { eventId: event.id, studentId: profile.id } }, create: { eventId: event.id, studentId: profile.id, attendance: 'ATTENDING', accommodation: true }, update: { attendance: 'ATTENDING', accommodation: true } })
    await db.phaseRegistration.upsert({ where: { phaseId_studentId: { phaseId: phase.id, studentId: profile.id } },
      create: { phaseId: phase.id, studentId: profile.id, attendance: 'ATTENDING', accommodation: true },
      update: { attendance: 'ATTENDING', accommodation: true } })
  }

  const group = await db.roommateGroup.upsert({ where: { id: 'demo-dec-2026-phase-2-group' }, create: {
    id: 'demo-dec-2026-phase-2-group', eventId: event.id, phaseId: phase2.id, name: 'Synthetic Phase 2 roommate group', leaderStudentId: p1?.id ?? 'demo-student-0001', targetSize: 2, category: 'MEN', status: 'READY',
  }, update: { eventId: event.id, phaseId: phase2.id, name: 'Synthetic Phase 2 roommate group', targetSize: 2, category: 'MEN', status: 'READY' } })
  for (const profile of [p1, p2]) if (profile) await db.groupMembership.upsert({ where: { groupId_studentId: { groupId: group.id, studentId: profile.id } }, create: { eventId: event.id, groupId: group.id, studentId: profile.id, status: 'ACTIVE', consentAt: new Date('2026-12-03T00:00:00.000Z') }, update: { eventId: event.id, status: 'ACTIVE', consentAt: new Date('2026-12-03T00:00:00.000Z'), endedAt: null } })
  await db.bookingPolicy.upsert({ where: { eventId: event.id }, create: { eventId: event.id, settings: { mode: 'FIRST_COME', individual: true, groups: true, maxGroupSize: 2, maxActive: 1, holdMinutes: 5, waitlist: true } }, update: { settings: { mode: 'FIRST_COME', individual: true, groups: true, maxGroupSize: 2, maxActive: 1, holdMinutes: 5, waitlist: true } } })
  if (p1) await db.notification.createMany({ data: [
    { eventId: event.id, userId: p1.userId, key: 'demo-phase2-published', title: 'Phase 2 immersion is published', body: 'Your December 2026 campus dates are 20–29 December. Check your schedule and arrival instructions.' },
    { eventId: event.id, userId: p1.userId, key: 'demo-phase2-beds-released', title: 'Phase 2 hostel inventory released', body: 'Synthetic Phase 2 hostel inventory is available for the published immersion.' },
    { eventId: event.id, userId: p1.userId, key: 'demo-roommate-consent-ready', title: 'Roommate group consent complete', body: 'Both members of your synthetic Phase 2 group have confirmed.' },
  ], skipDuplicates: true })

  const maintenanceWindow = { cancelledAt: null, startsAt: { lt: end2 }, OR: [{ endsAt: null }, { endsAt: { gt: start1 } }] }
  const beds = await db.bed.findMany({ where: {
      status: 'ACTIVE', maintenance: { none: maintenanceWindow },
    room: { status: 'ACTIVE', maintenance: { none: maintenanceWindow }, floor: {
      status: 'ACTIVE', maintenance: { none: maintenanceWindow }, hostel: { status: 'ACTIVE', maintenance: { none: { ...maintenanceWindow, kind: 'HOSTEL' } } },
      OR: [{ blockId: null }, { block: { is: { status: 'ACTIVE', maintenance: { none: maintenanceWindow } } } }],
    } },
    protections: { none: { releasedAt: null } },
    administrativeReservations: { none: { cancelledAt: null, startsAt: { lt: end2 }, endsAt: { gt: start1 } } },
    immersionAllocations: { none: { active: true, startsAt: { lt: end2 }, endsAt: { gt: start1 } } },
    phaseAllocations: { none: { active: true, phaseId: { notIn: [phase1.id, phase2.id] }, startsAt: { lt: end2 }, endsAt: { gt: start1 } } },
    studentBookings: { none: { status: 'CONFIRMED', cancelledAt: null, startsAt: { lt: end2 }, endsAt: { gt: start1 } } },
  }, include: { room: { include: { floor: { include: { hostel: true } } } } }, orderBy: [{ room: { floor: { hostel: { name: 'asc' } } } }, { id: 'asc' }], take: 5000 })
  const maintenance = await db.maintenance.findMany({ where: { cancelledAt: null, startsAt: { lt: end2 }, OR: [{ endsAt: null }, { endsAt: { gt: start1 } }] }, select: { kind: true, targetId: true } })
  const blocked = new Set(maintenance.map(item => `${item.kind}:${item.targetId}`))
  const available = beds.filter(bed => {
    const floor = bed.room.floor
    const hostel = floor.hostel
    return !blocked.has(`BED:${bed.id}`) && !blocked.has(`ROOM:${bed.roomId}`) && !blocked.has(`FLOOR:${floor.id}`) && !blocked.has(`HOSTEL:${hostel.id}`)
  }).slice(0, 1330)
  if (available.length < 1330) throw new Error(`December phase inventory requires 1,330 conflict-free synthetic beds; found ${available.length}.`)
  const releaseBeds = available.map(bed => ({ bedId: bed.id, pool: 'GENERAL' as const, category: /girl|women/i.test(bed.room.floor.hostel.audience + ' ' + bed.room.floor.hostel.name) ? 'WOMEN' : 'MEN' }))
  await inventoryWrite(db, tx => releasePhaseInventory(tx, admin, phase1.id, { beds: releaseBeds }))
  await inventoryWrite(db, tx => releasePhaseInventory(tx, admin, phase2.id, { beds: releaseBeds }))
  const hostels = [
    { id: 'demo-raman', code: 'CVR', staffId: 'demo-staff-01' },
    { id: 'demo-kalam', code: 'KAL', staffId: 'demo-staff-02' },
    { id: 'demo-girls', code: 'GRL', staffId: 'demo-staff-03' },
  ]
  for (const [phase, checkIn] of [[phase1,start1],[phase2,start2]] as const) for (const hostel of hostels) {
    const counterId = `demo-${phase.number}-${hostel.code}-counter`
    await db.checkInCounter.upsert({ where: { code: counterId }, create: { id: counterId, code: counterId, name: `${phase.name} · ${hostel.code} demonstration desk`, hostelId: hostel.id, phaseId: phase.id,
      location: 'Synthetic demonstration check-in desk', status: 'ACTIVE', opensAt: '14:00', closesAt: '22:00', capacityPerHour: 30,
      instructions: 'Synthetic development testing counter. Verify the synthetic student profile and current reservation.' }, update: { name: `${phase.name} · ${hostel.code} demonstration desk`, hostelId: hostel.id, phaseId: phase.id, status: 'ACTIVE' } })
    await db.counterStaffAssignment.upsert({ where: { counterId_staffId: { counterId, staffId: hostel.staffId } }, create: { counterId, staffId: hostel.staffId, canVerify: true, canCheckIn: true, canIssueKeys: true, canConfirmReadiness: true }, update: { canVerify: true, canCheckIn: true, canIssueKeys: true, canConfirmReadiness: true } })
    const arrivalStart = checkIn
    const arrivalEnd = new Date(checkIn.getTime() + 60 * 60_000)
    await db.arrivalSlot.upsert({ where: { id: `${counterId}-arrival` }, create: { id: `${counterId}-arrival`, phaseId: phase.id, hostelId: hostel.id, counterId, startsAt: arrivalStart, endsAt: arrivalEnd, capacity: 30, status: 'ACTIVE', notes: 'Synthetic demonstration arrival window · 2:00–3:00 PM IST.' }, update: { phaseId: phase.id, hostelId: hostel.id, counterId, startsAt: arrivalStart, endsAt: arrivalEnd, capacity: 30, status: 'ACTIVE' } })
    const departureStart = new Date(phase.accommodationEnd.getTime() - 60 * 60_000)
    await db.departureSlot.upsert({ where: { id: `${counterId}-departure` }, create: { id: `${counterId}-departure`, phaseId: phase.id, hostelId: hostel.id, counterId, startsAt: departureStart, endsAt: phase.accommodationEnd, capacity: 30, active: true, instructions: 'Synthetic demonstration checkout window · final hour of the accommodation period.' }, update: { phaseId: phase.id, hostelId: hostel.id, counterId, startsAt: departureStart, endsAt: phase.accommodationEnd, capacity: 30, active: true } })
  }
  const sampleBed = available.find(bed => bed.room.floor.hostel.id === 'demo-raman' && bed.room.floor.hostel.audience.toUpperCase() === 'MEN')
  if (sampleBed) for (const phase of [phase1, phase2]) {
    const readiness = await db.roomReadiness.findFirst({ where: { phaseId: phase.id, bedId: sampleBed.id } })
    if (readiness) await db.roomReadiness.update({ where: { id: readiness.id }, data: { status: 'READY', reason: 'Synthetic demonstration bed readiness record.', confirmedById: 'demo-staff-01', confirmedAt: new Date() } })
    else await db.roomReadiness.create({ data: { phaseId: phase.id, bedId: sampleBed.id, status: 'READY', reason: 'Synthetic demonstration bed readiness record.', confirmedById: 'demo-staff-01', confirmedAt: new Date() } })
  }
  const girlsReadyBed = available.find(bed => bed.room.floor.hostel.id === 'demo-girls' && bed.room.floor.hostel.audience.toUpperCase() === 'WOMEN')
  if (girlsReadyBed) for (const phase of [phase1, phase2]) {
    const readiness = await db.roomReadiness.findFirst({ where: { phaseId: phase.id, bedId: girlsReadyBed.id } })
    if (readiness) await db.roomReadiness.update({ where: { id: readiness.id }, data: { status: 'READY', reason: 'Synthetic demonstration bed readiness record.', confirmedById: 'demo-staff-03', confirmedAt: new Date() } })
    else await db.roomReadiness.create({ data: { phaseId: phase.id, bedId: girlsReadyBed.id, status: 'READY', reason: 'Synthetic demonstration bed readiness record.', confirmedById: 'demo-staff-03' } })
  }
  await db.turnoverPlan.upsert({ where: { fromPhaseId_toPhaseId: { fromPhaseId: phase1.id, toPhaseId: phase2.id } }, create: { fromPhaseId: phase1.id, toPhaseId: phase2.id, startsAt: turnoverStart, endsAt: turnoverEnd }, update: { startsAt: turnoverStart, endsAt: turnoverEnd } })
  const [phase1Released, phase2Released] = await Promise.all([
    db.phaseBedAllocation.count({ where: { phaseId: phase1.id, active: true } }),
    db.phaseBedAllocation.count({ where: { phaseId: phase2.id, active: true } }),
  ])
  console.log(`Published synthetic December 2026 phases through the inventory release service with ${phase1Released} Phase 1 and ${phase2Released} Phase 2 active bed allocations.`)
}

async function fixture(name: string, semester: number, arrival: Date, scopes: Draft['scopes'], batches: string[], expected: number, reserve = false) {
  const existing = await db.immersionEvent.findUnique({ where: { programmeId_name: { programmeId, name } } })
  if (existing) return existing.id
  const draft: Draft = {
    name, programmeId, sessionId, semesterId: semesters[semester - 1].id, batchIds: batches, timezone: 'Asia/Kolkata',
    location: 'IIT Patna demonstration campus', description: 'Synthetic hybrid programme campus immersion for the unofficial CampusSync prototype.',
    instructions: 'Bring your programme materials. Confirm attendance and review the published campus schedule before travelling.',
    emergencyContact: 'Campus demonstration help desk · demo-help@campussync.example',
    policy: { mode: 'FIRST_COME', individual: true, groups: semester >= 3, maxGroupSize: 6, maxActive: 1, roomCapacities: [], hostelIds: [],
      holdMinutes: 5, waitlist: false, cancellation: '', roomChanges: '', priority: '', specialRules: '' },
    schedule: { arrival: iso(arrival,0), departure: iso(arrival,3), accommodationStart: iso(arrival,-1), accommodationEnd: iso(arrival,4),
      registrationDeadline: iso(arrival,-8), bookingOpen: iso(arrival,-6), bookingClose: iso(arrival,-2), checkInOpen: iso(arrival,-0.125), checkInClose: iso(arrival,0.5) },
    scopes, expectedAttendance: expected, reserves: reserve ? [{ category: 'MEN', pool: 'EMERGENCY_RESERVE', amount: { count: 1 } }, { category: 'WOMEN', pool: 'SPECIAL_ACCOMMODATION', amount: { count: 1 } }] : [],
  }
  return inventoryWrite(db, async tx => {
    const event = await saveDraft(tx,admin,draft)
    if (semester < 3) {
      const historicalStudent = await tx.studentProfile.findFirst({ where: { id: 'demo-student-0001' } })
      if (historicalStudent) await tx.immersionEligibility.create({ data: {
        eventId: event.id, studentId: historicalStudent.id, state: 'MANUALLY_APPROVED', manual: true, reason: 'Synthetic historical participation',
      } })
    }
    const preview = await releasePreview(tx,event)
    if (preview.errors.length) throw new Error(name + ' · ' + preview.errors.join(' '))
    await publish(tx,event,admin,{ key: randomUUID(), token: preview.token, confirm: true })
    return event.id
  })
}

try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  await academicFoundation()
  await fixture('Synthetic Semester 1 · Historical immersion',1,daysFrom(reference,-160),[{ kind: 'ROOM', id: room('raman','001') }],['demo-batch-0'],0)
  await fixture('Synthetic Semester 2 · Historical immersion',2,daysFrom(reference,-80),[{ kind: 'ROOM', id: room('kalam','001') }],['demo-batch-0'],0)
  const latest = await db.immersionEvent.findFirst({ where: { managed: true,programmeId,name: { startsWith: 'Synthetic Semester 3 · Campus immersion' },endsAt: { gt: reference } },orderBy: { endsAt: 'desc' } })
  const arrival = latest?.startsAt ?? daysFrom(reference,leadDays)
  const cycle = arrival.toISOString().slice(0,10)
  await fixture('Synthetic Semester 3 · Campus immersion ' + cycle,3,arrival,[
    { kind: 'ROOM', id: room('raman','002') },{ kind: 'ROOM', id: room('kalam','002') },{ kind: 'ROOM', id: room('girls','002') },
  ],['demo-batch-0','demo-batch-1'],3,true)
  await fixture('Synthetic simultaneous immersion · ' + cycle,3,arrival,[
    { kind: 'ROOM', id: room('raman','004') },{ kind: 'ROOM', id: room('girls','004') },
  ],['demo-batch-2'],2)
  await decemberPhasePreview()
  await inventoryWrite(db, tx => dispatchJobs(tx))
  console.log('Synthetic history, released upcoming immersion and simultaneous allocation verified.')
} finally {
  await db.$disconnect()
}
