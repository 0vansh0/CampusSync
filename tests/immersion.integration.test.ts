import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { PrismaClient } from '@prisma/client'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../apps/api/src/app'
import { readConfig } from '../apps/api/src/config/env'
import { inventoryWrite } from '../apps/api/src/modules/inventory/core'
import { dispatchJobs } from '../apps/api/src/modules/immersion/service'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety'

assertQaEnvironment()
const config = readConfig()
const db = new PrismaClient()
const api = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
const prefix = '/api/immersion'
const tag = randomUUID().slice(0,8).toUpperCase()
const date = (offset: number) => new Date(Date.now() + 86_400_000 * offset).toISOString()
const actors = { admin: '', student: '', other: '', pending: '', staff: '', otherStaff: '' }
const institute = 'demo-institute'
const programmeCode = 'M3-' + tag
let programme: string, semester: string, semester2: string, batch: string, batch2: string, year: string, session: string
let beds: string[], otherBeds: string[], event: string
let foreignInstituteId: string, foreignHostelId: string, foreignPhaseId: string, foreignCounterId: string, foreignLateDepartureId: string, foreignStaffId: string
const ids = { student: 'demo-student-0001', other: 'demo-student-0002', pending: 'demo-student-0003' }

const get = (path: string, token = actors.admin) => api.get(prefix + path).set('Authorization',token)
const send = (method: 'post' | 'put' | 'patch' | 'delete', path: string, data?: unknown, token = actors.admin) => api[method](prefix + path).set('Authorization',token).send(data as object)
const post = (path: string, data?: unknown, token = actors.admin) => send('post',path,data,token)
const binaryParser = (response: IncomingMessage, callback: (error: Error | null, buffer?: Buffer) => void) => {
  const chunks: Buffer[] = []
  response.on('data', chunk => chunks.push(Buffer.from(chunk)))
  response.on('end', () => callback(null, Buffer.concat(chunks)))
  response.on('error', error => callback(error))
}
const route = (id = event) => '/admin/events/' + id
const studentRoute = (id = event) => '/student/events/' + id

async function login(local: string) {
  const result = await api.post('/api/auth/login').set({ Origin: config.APP_ORIGIN, 'X-Campus-Request': '1' })
    .send({ email: local + '@campussync.example', password: process.env.DEMO_PASSWORD }).expect(200)
  return 'Bearer ' + result.body.accessToken
}

beforeAll(async () => {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const [admin,student,other,pending,staff,otherStaff] = await Promise.all(['admin01','student0001','student0002','student0003','staff01','staff02'].map(login))
  Object.assign(actors,{ admin,student,other,pending,staff,otherStaff })
  const [roomA,roomB] = await Promise.all(['demo-raman','demo-girls'].map(hostel => db.room.create({
    data: { floorId: hostel + '-floor-1', number: 'M3-' + tag, capacity: 14,
      beds: { create: Array.from({ length: 14 },(_,index) => ({ label: 'B' + String(index).padStart(2,'0') })) } },
    include: { beds: { orderBy: { label: 'asc' } } },
  })))
  beds = roomA.beds.map(bed => bed.id)
  otherBeds = roomB.beds.map(bed => bed.id)

  // A separate synthetic tenant exercises real relation-scoped admin queries.
  foreignInstituteId = 'qa-scope-institute-b-' + tag.toLowerCase()
  foreignHostelId = 'qa-scope-hostel-b-' + tag.toLowerCase()
  const foreignProgramme = 'qa-scope-programme-b-' + tag.toLowerCase()
  const foreignBatch = 'qa-scope-batch-b-' + tag.toLowerCase()
  const foreignUser = 'qa-scope-student-b-' + tag.toLowerCase()
  const foreignFloor = 'qa-scope-floor-b-' + tag.toLowerCase()
  const foreignRoom = 'qa-scope-room-b-' + tag.toLowerCase()
  const foreignBed = 'qa-scope-bed-b-' + tag.toLowerCase()
  const foreignEvent = 'qa-scope-event-b-' + tag.toLowerCase()
  foreignPhaseId = 'qa-scope-phase-b-' + tag.toLowerCase()
  foreignCounterId = 'qa-scope-counter-b-' + tag.toLowerCase()
  const foreignBooking = 'qa-scope-booking-b-' + tag.toLowerCase()
  const foreignStaffUser = 'qa-scope-staff-user-b-' + tag.toLowerCase()
  foreignStaffId = 'qa-scope-staff-b-' + tag.toLowerCase()
  foreignLateDepartureId = 'qa-scope-late-b-' + tag.toLowerCase()
  const from = new Date('2030-01-10T00:00:00.000Z')
  const to = new Date('2030-01-20T00:00:00.000Z')
  await db.$transaction(async tx => {
    await tx.institute.create({ data: { id: foreignInstituteId, code: 'QA-SCOPE-' + tag, name: 'Synthetic scope test institute ' + tag, isDemo: true } })
    await tx.programme.create({ data: { id: foreignProgramme, instituteId: foreignInstituteId, code: 'QA-SCOPE-' + tag, name: 'Synthetic scope test programme' } })
    await tx.batch.create({ data: { id: foreignBatch, programmeId: foreignProgramme, name: 'Synthetic scope test cohort' } })
    await tx.hostel.create({ data: { id: foreignHostelId, instituteId: foreignInstituteId, name: 'Synthetic scope test hostel ' + tag, audience: 'Men', code: 'QA-SCOPE-' + tag, isDemo: true } })
    await tx.floor.create({ data: { id: foreignFloor, hostelId: foreignHostelId, level: 0, label: 'Ground' } })
    await tx.room.create({ data: { id: foreignRoom, floorId: foreignFloor, number: 'QA-' + tag, capacity: 1 } })
    await tx.bed.create({ data: { id: foreignBed, roomId: foreignRoom, label: 'A' } })
    await tx.immersionEvent.create({ data: { id: foreignEvent, programmeId: foreignProgramme, name: 'Synthetic scope event', location: 'QA only', startsAt: from, endsAt: to, isDemo: true, managed: true, status: 'PUBLISHED', accommodationStart: from, accommodationEnd: to } })
    await tx.immersionPhase.create({ data: { id: foreignPhaseId, eventId: foreignEvent, name: 'Synthetic scope phase', number: 1, status: 'PUBLISHED', accommodationStart: from, accommodationEnd: to } })
    await tx.user.create({ data: { id: foreignUser, email: `scope-${tag.toLowerCase()}@campussync.example`, name: 'Synthetic scope student', role: 'STUDENT', isDemo: true, passwordHash: 'unused-test-fixture-hash' } })
    await tx.studentProfile.create({ data: { id: foreignUser, userId: foreignUser, registrationNo: 'SCOPE-' + tag, batchId: foreignBatch } })
    await tx.studentBooking.create({ data: { id: foreignBooking, eventId: foreignEvent, phaseId: foreignPhaseId, studentId: foreignUser, bedId: foreignBed, status: 'CONFIRMED', startsAt: from, endsAt: to, idempotencyKey: 'scope-' + tag } })
    await tx.lateDepartureRequest.create({ data: { id: foreignLateDepartureId, bookingId: foreignBooking, phaseId: foreignPhaseId, requestedDeparture: new Date('2030-01-21T00:00:00.000Z'), reason: 'Synthetic cross institute scope verification', idempotencyKey: 'scope-late-' + tag } })
    await tx.user.create({ data: { id: foreignStaffUser, email: `scope-staff-${tag.toLowerCase()}@campussync.example`, name: 'Synthetic scope staff', role: 'STAFF', isDemo: true, passwordHash: 'unused-test-fixture-hash' } })
    await tx.staffProfile.create({ data: { id: foreignStaffId, userId: foreignStaffUser, title: 'Synthetic QA staff', hostelId: foreignHostelId } })
    await tx.checkInCounter.create({ data: { id: foreignCounterId, code: 'SCOPE-' + tag, name: 'Synthetic scope counter', hostelId: foreignHostelId, phaseId: foreignPhaseId } })
    await tx.departureSlot.create({ data: { phaseId: foreignPhaseId, counterId: foreignCounterId, hostelId: foreignHostelId, startsAt: from, endsAt: to, capacity: 1 } })
    await tx.housekeepingChecklist.create({ data: { hostelId: foreignHostelId, items: ['Synthetic checklist item'], updatedById: foreignStaffUser } })
  })
})
afterAll(() => db.$disconnect())

describe('supervisor recovery after staff assignment changes', () => {
  it('lets an authenticated administrator look up a pending opaque operation reference', async () => {
    const counter = await db.checkInCounter.findFirst({ select: { id: true } })
    expect(counter).toBeTruthy()
    const key = randomUUID()
    const result = await api.get(`${prefix}/admin/gate/operations/${key}?counterId=${counter!.id}`)
      .set('Authorization', actors.admin).expect(200)
    expect(result.body).toEqual({ status: 'NOT_COMMITTED' })
    const audit = await db.auditLog.findFirst({ where: { targetType: 'STAFF_OPERATION', targetId: key }, select: { action: true } })
    expect(audit?.action).toBe('STAFF_OPERATION_SUPERVISOR_RECONCILED')
  })

  it('does not expose supervisor recovery to ordinary staff accounts', async () => {
    const counter = await db.checkInCounter.findFirst({ select: { id: true } })
    const key = randomUUID()
    await api.get(`${prefix}/admin/gate/operations/${key}?counterId=${counter!.id}`)
      .set('Authorization', actors.staff).expect(403)
  })
})

describe('institute scoped checkout and arrival administration', () => {
  it('keeps Institute B checkout resources and arrival directory entries hidden from the Institute A administrator', async () => {
    const slots = await get('/operations/admin/departure-slots').expect(200)
    expect(slots.body.items).not.toEqual(expect.arrayContaining([expect.objectContaining({ phaseId: foreignPhaseId })]))
    await post('/operations/admin/departure-slots', { phaseId: foreignPhaseId, counterId: foreignCounterId, hostelId: foreignHostelId,
      startsAt: '2030-01-11T00:00:00.000Z', endsAt: '2030-01-11T01:00:00.000Z', capacity: 1 }).expect(404)
    const late = await get('/operations/admin/late-departures').expect(200)
    expect(late.body.items).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: foreignLateDepartureId })]))
    await send('patch', '/operations/admin/late-departures/' + foreignLateDepartureId, { decision: 'REJECTED', reason: 'Synthetic unauthorized decision' }).expect(404)
    await get('/operations/admin/housekeeping/checklists?hostelId=' + foreignHostelId).expect(404)
    await post('/operations/admin/housekeeping/checklists', { hostelId: foreignHostelId, items: ['Attempted cross institute edit'] }).expect(404)

    const hostels = await get('/admin/arrival/hostels').expect(200)
    expect(hostels.body.items).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: foreignHostelId })]))
    const staff = await get('/admin/arrival/staff-directory').expect(200)
    expect(staff.body.items).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: foreignStaffId })]))
    const rooms = await get('/admin/arrival/rooms?hostelId=' + foreignHostelId).expect(200)
    expect(rooms.body.items).toEqual([])
    await get('/admin/gate/operations/' + randomUUID() + '?counterId=' + foreignCounterId).expect(404)
    expect(await db.departureSlot.count({ where: { phaseId: foreignPhaseId } })).toBe(1)
    expect(await db.housekeepingChecklist.count({ where: { hostelId: foreignHostelId } })).toBe(1)
    expect((await db.lateDepartureRequest.findUniqueOrThrow({ where: { id: foreignLateDepartureId } })).status).toBe('PENDING')
  })
})

function draft(name: string, inventory: Array<{ kind: string; id: string; category?: string; pool?: string }>, offset = 80, expected = 0) {
  const schedule = { arrival: date(offset), departure: date(offset + 3), accommodationStart: date(offset - 1), accommodationEnd: date(offset + 4),
    registrationDeadline: date(offset - 8), bookingOpen: date(offset - 6), bookingClose: date(offset - 2), checkInOpen: date(offset - 0.1), checkInClose: date(offset + 0.5) }
  return { name: name + ' ' + tag, programmeId: programme, sessionId: session, semesterId: semester, batchIds: [batch,batch2], expectedAttendance: expected,
    timezone: 'Asia/Kolkata', location: 'Synthetic campus', instructions: 'Synthetic campus arrival instructions', schedule, scopes: inventory }
}
const bed = (id: string, category = 'MEN', pool?: string) => ({ kind: 'BED', id, category, pool })
async function create(input: ReturnType<typeof draft>) {
  return (await post('/admin/events',input).expect(201)).body.id as string
}
async function preview(id: string) { return (await post(route(id) + '/release/preview').expect(200)).body }
async function release(id: string) {
  const reviewed = await preview(id)
  expect(reviewed.errors).toEqual([])
  const command = { key: randomUUID(), token: reviewed.token, confirm: true }
  const first = await post(route(id) + '/release/confirm',command).expect(200)
  const retry = await post(route(id) + '/release/confirm',command).expect(200)
  expect(first.body).toEqual(retry.body)
  return first.body
}

describe.sequential('immersion lifecycle and eligibility', () => {
  it('creates and archives academic records and appends student progression history', async () => {
    programme = (await post('/admin/academic/programmes',{ instituteId: institute, code: programmeCode, name: 'Synthetic programme ' + tag }).expect(201)).body.id
    year = (await post('/admin/academic/years',{ instituteId: institute, name: 'Synthetic year ' + tag, startsAt: date(-10), endsAt: date(150) }).expect(201)).body.id
    session = (await post('/admin/academic/sessions',{ yearId: year, name: 'Synthetic session', startsAt: date(-9), endsAt: date(140) }).expect(201)).body.id
    const cohort = (await post('/admin/academic/cohorts',{ instituteId: institute, name: 'Synthetic cohort ' + tag, admissionYear: 2025 }).expect(201)).body.id
    batch = (await post('/admin/academic/batches',{ programmeId: programme, cohortId: cohort, name: 'QA batch A' }).expect(201)).body.id
    batch2 = (await post('/admin/academic/batches',{ programmeId: programme, name: 'QA batch B' }).expect(201)).body.id
    semester = (await post('/admin/academic/semesters',{ programmeId: programme, name: 'Semester one', ordinal: 1 }).expect(201)).body.id
    semester2 = (await post('/admin/academic/semesters',{ programmeId: programme, name: 'Semester two', ordinal: 2 }).expect(201)).body.id
    await send('patch','/admin/academic/semesters/' + semester2,{ name: 'Semester Two' }).expect(200)
    const student = { batchId: batch, semesterId: semester, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' }
    await send('patch','/admin/students/' + ids.student,{ ...student, semesterId: semester2 }).expect(200)
    await send('patch','/admin/students/' + ids.student,student).expect(200)
    await send('patch','/admin/students/' + ids.other,{ ...student, batchId: batch2, accommodationCategory: 'WOMEN' }).expect(200)
    await send('patch','/admin/students/' + ids.pending,{ ...student, verification: 'PENDING' }).expect(200)
    const history = (await get('/admin/students/' + ids.student + '/history').expect(200)).body.items
    expect(history[0]).toMatchObject({ semesterId: semester, endedAt: null })
    expect(history[1].semesterId).toBe(semester2)
    expect(history[1].endedAt).toBeTruthy()
    await send('delete','/admin/academic/semesters/' + semester2).expect(200)
    expect(await db.studentAcademicHistory.count({ where: { semesterId: semester2 } })).toBe(1)
  })

  it('saves drafts, rejects invalid dates and blocks direct draft state transitions', async () => {
    const complete = draft('Main synthetic immersion',[bed(beds[0]),bed(beds[1]),bed(beds[2]),bed(otherBeds[0],'WOMEN'),bed(otherBeds[1],'WOMEN'),bed(otherBeds[2],'WOMEN')],80,2)
    const configured = { ...complete, reserves: [{ category: 'MEN', pool: 'EMERGENCY_RESERVE', amount: { count: 1 } },
      { category: 'WOMEN', pool: 'SPECIAL_ACCOMMODATION', amount: { percent: 25 } }] }
    event = await create(configured)
    await get(studentRoute(),actors.student).expect(404)
    await post(route() + '/lifecycle',{ status: 'BOOKING_OPEN', reason: 'Invalid override' }).expect(409)
    await send('patch',route(),{ ...configured, schedule: { ...configured.schedule, bookingClose: date(7) } }).expect(200)
    await post(route() + '/release/preview').expect(400)
    await send('patch',route(),configured).expect(200)
    const result = await release(event)
    expect(result.released).toBe(6)
    expect(await db.immersionBedAllocation.count({ where: { eventId: event, active: true, pool: 'EMERGENCY_RESERVE' } })).toBe(1)
    expect(await db.immersionBedAllocation.count({ where: { eventId: event, active: true, pool: 'SPECIAL_ACCOMMODATION' } })).toBe(1)
    const counts = (await get(route() + '/capacity').expect(200)).body
    expect(counts).toEqual([
      expect.objectContaining({ category: 'MEN', eligible: 1, expected: 1, selected: 3, released: 3, emergency: 1, bookable: 2, shortage: 0 }),
      expect.objectContaining({ category: 'WOMEN', eligible: 1, expected: 1, selected: 3, released: 3, special: 1, bookable: 2, shortage: 0 }),
    ])
  })

  it('isolates reserved inventory, protects role scopes and records attendance separately', async () => {
    await api.get(prefix + '/admin/events').expect(401)
    await get('/admin/events',actors.student).expect(403)
    await get('/admin/events',actors.staff).expect(403)
    await get('/staff/events/' + event,actors.staff).expect(200)
    await get(studentRoute(),actors.pending).expect(404)
    const pending = await get('/student/events',actors.pending).expect(200)
    expect(pending.body.pending).toBeGreaterThan(0)
    const visible = (await get(studentRoute(),actors.student).expect(200)).body
    expect(visible.options.map((hostel: { id: string }) => hostel.id)).toEqual(['demo-raman'])
    expect(visible.event).not.toHaveProperty('draft')
    const allocations = await db.immersionBedAllocation.count({ where: { eventId: event } })
    await send('put',studentRoute() + '/attendance',{ attendance: 'ATTENDING', accommodation: true, arrival: date(80), departure: date(82) },actors.student).expect(200)
    await send('put',studentRoute() + '/attendance',{ attendance: 'NOT_ATTENDING', accommodation: true },actors.student).expect(400)
    expect(await db.immersionBedAllocation.count({ where: { eventId: event } })).toBe(allocations)
    expect((await get(route() + '/capacity').expect(200)).body[0]).toMatchObject({ requests: 1, confirmed: 1 })
    await send('put',route() + '/eligibility/' + ids.student,{ state: 'EXCLUDED', reason: 'Would invalidate attendance' }).expect(409)
  })

  it('computes booking windows server-side and enforces registration deadlines', async () => {
    const published = await db.immersionEvent.findUniqueOrThrow({ where: { id: event } })
    const window = { startsAt: new Date(+published.bookingOpen! + 3_600_000).toISOString(), endsAt: new Date(+published.bookingClose! - 3_600_000).toISOString(), batchId: batch }
    await post(route() + '/windows',window).expect(201)
    await post(route() + '/windows',window).expect(409)
    const visible = (await get(studentRoute(),actors.student).expect(200)).body
    expect(visible.window).toMatchObject({ startsAt: window.startsAt, phase: 'UPCOMING' })
    await post(route() + '/lifecycle',{ status: 'BOOKING_OPEN', reason: 'Synthetic override' }).expect(200)
    expect((await get(studentRoute(),actors.student).expect(200)).body.window.phase).toBe('UPCOMING')
    const schedule = draft('Deadline check',[bed(beds[8]),bed(otherBeds[8],'WOMEN')],16)
    schedule.schedule.registrationDeadline = date(-1)
    const closed = await create(schedule)
    await release(closed)
    await send('put',studentRoute(closed) + '/attendance',{ attendance: 'ATTENDING', accommodation: false },actors.student).expect(409)
    await send('put',route(closed) + '/attendance/' + ids.student,{ reason: 'Verified administrative exception', response: { attendance: 'ATTENDING', accommodation: false } }).expect(200)
  })

  it('reports date conflicts and never treats category surplus as interchangeable', async () => {
    const overlap = await create(draft('Overlap rejected',[bed(beds[0])]))
    expect((await preview(overlap)).conflicts[0].conflict).toContain('Another released immersion')
    const main = await db.immersionEvent.findUniqueOrThrow({ where: { id: event } })
    await db.maintenance.create({ data: { kind: 'BED', targetId: beds[5], bedId: beds[5], hostelId: 'demo-raman', state: 'MAINTENANCE', reason: 'QA planned inspection',
      startsAt: main.accommodationStart!, endsAt: main.accommodationEnd! } })
    await db.inventoryProtection.create({ data: { bedId: beds[6], reference: 'QA protected occupancy' } })
    await post('/admin/bed-reservations',{ bedId: beds[7], startsAt: main.accommodationStart, endsAt: main.accommodationEnd, reason: 'QA reservation' }).expect(201)
    const conflict = await create(draft('Conflicted release',[bed(beds[5]),bed(beds[6]),bed(beds[7])]))
    expect((await preview(conflict)).conflicts.map((item: { conflict: string }) => item.conflict)).toEqual(expect.arrayContaining([
      expect.stringContaining('Scheduled maintenance'),expect.stringContaining('protected occupancy'),expect.stringContaining('Administrative reservation'),
    ]))
    const shortage = await create(draft('Independent shortage',[bed(beds[3]),bed(beds[4]),bed(beds[10]),bed(beds[11])],80,2))
    const plan = await preview(shortage)
    expect(plan.counts).toEqual(expect.arrayContaining([
      expect.objectContaining({ category: 'MEN', surplus: 3 }),expect.objectContaining({ category: 'WOMEN', shortage: 1 }),
    ]))
    await post(route(shortage) + '/release/confirm',{ token: plan.token, key: randomUUID(), confirm: true }).expect(409)
    expect(await db.immersionBedAllocation.count({ where: { eventId: shortage } })).toBe(0)
  })

  it('blocks concurrent overlapping releases at the API and PostgreSQL constraint', async () => {
    const a = await create(draft('Concurrent A',[bed(beds[9])]))
    const b = await create(draft('Concurrent B',[bed(beds[9])]))
    const [p1,p2] = await Promise.all([preview(a),preview(b)])
    expect(p1.errors).toEqual([])
    expect(p2.errors).toEqual([])
    const results = await Promise.all([
      post(route(a) + '/release/confirm',{ token: p1.token, key: randomUUID(), confirm: true }),
      post(route(b) + '/release/confirm',{ token: p2.token, key: randomUUID(), confirm: true }),
    ])
    expect(results.map(result => result.status).sort()).toEqual([200,409])
    const saved = await db.immersionBedAllocation.findFirstOrThrow({ where: { bedId: beds[9], active: true } })
    const loser = saved.eventId === a ? b : a
    await expect(db.immersionBedAllocation.create({ data: { eventId: loser, bedId: beds[9],
      startsAt: saved.startsAt, endsAt: saved.endsAt, category: 'MEN' } })).rejects.toThrow()
    const adjacent = await db.immersionBedAllocation.create({ data: { eventId: loser, bedId: beds[9],
      startsAt: saved.endsAt, endsAt: new Date(+saved.endsAt + 3600_000), category: 'MEN' } })
    expect(adjacent.active).toBe(true)
    await get('/staff/events/' + saved.eventId,actors.otherStaff).expect(404)
  })

  it('retains published inventory after a failed transactional revision', async () => {
    const original = await db.immersionEvent.findUniqueOrThrow({ where: { id: event } })
    const old = await db.immersionBedAllocation.findMany({ where: { eventId: event, active: true } })
    await db.inventoryProtection.create({ data: { bedId: old[0].bedId, reference: 'QA retained commitment' } })
    const edit = draft('Updated published title',[bed(beds[12]),bed(otherBeds[12],'WOMEN')],80,0)
    await send('patch',route(),edit).expect(200)
    const plan = await preview(event)
    await post(route() + '/release/confirm',{ token: plan.token, key: randomUUID(), confirm: true, reason: 'QA protected revision' }).expect(409)
    const after = await db.immersionEvent.findUniqueOrThrow({ where: { id: event } })
    expect(after.name).toBe(original.name)
    expect(await db.immersionBedAllocation.count({ where: { eventId: event, active: true } })).toBe(old.length)
    await post(route() + '/lifecycle',{ status: 'CANCELLED', reason: 'QA protected cancellation' }).expect(409)
  })

  it('parses student CSV and XLSX, validates rows and commits an idempotent synthetic import', async () => {
    const csv = await get('/admin/student-imports/template/csv').expect(200)
    expect(csv.text).toContain('"roll_number","full_name","email","programme_code","specialization_code","batch_name","semester","accommodation_category","verification","academic_status"')
    const readCsv = await api.post(prefix + '/admin/student-imports/file').set('Authorization',actors.admin)
      .attach('file',Buffer.from('\uFEFF' + csv.text),'campussync-students.csv').expect(200)
    expect(readCsv.body.rows).toHaveLength(1)
    const rawCsv = await api.post(prefix + '/admin/student-imports/file').set('Authorization',actors.admin).set('Content-Type','text/csv').send(csv.text).expect(200)
    expect(rawCsv.body.headers).toContain('specialization_code')
    const sampleCsv = readFileSync(new URL('../docs/templates/campussync-students-sample.csv',import.meta.url))
    const sampleRead = await api.post(prefix + '/admin/student-imports/file').set('Authorization',actors.admin).attach('file',sampleCsv,'campussync-students-sample.csv').expect(200)
    expect(sampleRead.body.rows).toHaveLength(1)
    const xlsxTemplate = await api.get(prefix + '/admin/student-imports/template/xlsx').set('Authorization',actors.admin).buffer(true).parse(binaryParser).expect(200)
    const excel = await api.post(prefix + '/admin/student-imports/file').set('Authorization',actors.admin)
      .attach('file',xlsxTemplate.body as Buffer,'campussync-students.xlsx').expect(200)
    expect(excel.body.headers).toContain('specialization_code')
    expect(excel.body.rows).toHaveLength(1)
    const importPhase = (await post('/admin/events/' + event + '/phases',{ name: 'Student import eligibility ' + tag, number: 90, description: '', instructions: '', turnoverBufferMinutes: 0,
      schedule: { accommodationStart: date(100), accommodationEnd: date(104) },
      rules: [{ programmeCode, specializationMode: 'SELECTED', specializationCodes: ['AICS'], semesterOrdinals: [1], batchIds: [batch], cohortIds: [], requireVerified: true, requireActive: true }] }).expect(201)).body.id as string
    const row = { line: 2, roll: 'QA-' + tag, name: 'Synthetic imported student', email: tag.toLowerCase() + '@campussync.example', programme: programmeCode,
      specializationCode: 'AICS', batch: 'QA batch A', semester: '1', accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' }
    const path = '/admin/student-imports'
    const invalid = (await post(path + '/preview',{ instituteId: institute, mode: 'CREATE', rows: [row,{ ...row,line: 3 },{ ...row,line: 4,email: 'real@example.com' },{ ...row,line: 5,verification: 'YES' },{ ...row,line: 6,accommodationCategory: 'UNCONFIGURED' }] }).expect(200)).body
    expect(invalid.issues.map((issue: { line: number }) => issue.line).sort()).toEqual([3,4,5,6])
    expect(invalid.issues.find((issue: { line: number }) => issue.line === 5).message).toContain('verification')
    expect(invalid.issues.find((issue: { line: number }) => issue.line === 6).message).toContain('accommodationCategory')
    const input = { instituteId: institute, mode: 'CREATE', rows: [row] }
    const reviewed = (await post(path + '/preview',input).expect(200)).body
    expect(reviewed.summary.created).toBe(1)
    const command = { input, token: reviewed.token, key: randomUUID(), confirm: true }
    const first = await post(path + '/confirm',command).expect(200)
    expect((await post(path + '/confirm',command).expect(200)).body.id).toBe(first.body.id)
    const profile = await db.studentProfile.findUniqueOrThrow({ where: { registrationNo: row.roll } })
    expect(await db.studentAcademicHistory.count({ where: { studentId: profile.id } })).toBe(1)
    expect(profile.specializationCode).toBe('AICS')
    expect(await db.phaseEligibility.findUnique({ where: { phaseId_studentId: { phaseId: importPhase, studentId: profile.id } } })).toMatchObject({ state: 'ELIGIBLE' })
    expect((await post(path + '/preview',{ instituteId: institute, mode: 'CREATE', rows: [row] }).expect(200)).body.issues[0].message).toContain('Existing roll number or email')
  })

  it('delivers only targeted announcements and deduplicates persisted scheduled jobs', async () => {
    const publishAt = new Date(Date.now() + 60_000)
    const announcement = (await post(route() + '/announcements',{ title: 'QA targeted message ' + tag, body: 'Synthetic instructions', status: 'SCHEDULED', publishAt: publishAt.toISOString(),
      batchId: batch, priority: 2 }).expect(201)).body
    expect((await get(studentRoute(),actors.student).expect(200)).body.announcements).toEqual([])
    await inventoryWrite(db,tx => dispatchJobs(tx,new Date(+publishAt + 1000)))
    await inventoryWrite(db,tx => dispatchJobs(tx,new Date(+publishAt + 1000)))
    expect((await get(studentRoute(),actors.student).expect(200)).body.announcements[0].id).toBe(announcement.id)
    expect((await get(studentRoute(),actors.other).expect(200)).body.announcements).toEqual([])
    expect(await db.notification.count({ where: { eventId: event, key: 'announcement:' + announcement.id } })).toBe(1)
    const notifications = (await get('/student/notifications',actors.student).expect(200)).body
    const notice = notifications.items.find((item: { key: string }) => item.key === 'announcement:' + announcement.id)
    await send('patch','/student/notifications/' + notice.id,{ read: true },actors.other).expect(404)
    await send('patch','/student/notifications/' + notice.id,{ read: true },actors.student).expect(204)
    expect((await db.notification.findUniqueOrThrow({ where: { id: notice.id } })).readAt).toBeTruthy()
  })

  it('creates idempotent holds, prevents concurrent bed claims, confirms, restores inventory on cancellation, and scopes bookings to their owner', async () => {
    await db.studentBooking.updateMany({ where: { studentId: { in: [ids.student,ids.other] }, status: 'HOLD' }, data: { status: 'EXPIRED' } })
    await db.studentBooking.updateMany({ where: { studentId: { in: [ids.student,ids.other] }, status: 'CONFIRMED' }, data: { status: 'CANCELLED', cancelledAt: new Date() } })
    await send('patch','/admin/students/' + ids.student,{ batchId: batch, semesterId: semester, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' }).expect(200)
    await send('patch','/admin/students/' + ids.other,{ batchId: batch2, semesterId: semester, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' }).expect(200)
    const room = await db.room.create({ data: { floorId: 'demo-kalam-floor-1', number: 'M4-' + tag, capacity: 3,
      beds: { create: [{ id: 'm4-bed-a-' + tag, label: 'A' },{ id: 'm4-bed-b-' + tag, label: 'B' },{ id: 'm4-bed-c-' + tag, label: 'C' }] } }, include: { beds: true } })
    const eventId = await create(draft('Booking engine scenario',[...room.beds.map(item => bed(item.id)),],5,2))
    await release(eventId)
    for (const studentId of [ids.student,ids.other]) {
      await send('put',route(eventId) + '/attendance/' + studentId,{ reason: 'Synthetic QA setup', response: { attendance: 'ATTENDING', accommodation: true } }).expect(200)
    }
    const firstBedId = room.beds[0].id
    const key = randomUUID()
    const holdResponse = await api.post(prefix + studentRoute(eventId) + '/bookings/hold')
      .set('Authorization',actors.student).send({ bedId: firstBedId, idempotencyKey: key })
    expect(holdResponse.status, JSON.stringify(holdResponse.body)).toBe(201)
    const hold = holdResponse
    const retried = await api.post(prefix + studentRoute(eventId) + '/bookings/hold').set('Authorization',actors.student)
      .send({ bedId: firstBedId, idempotencyKey: key }).expect(201)
    expect(retried.body.id).toBe(hold.body.id)
    await api.post(prefix + studentRoute(eventId) + '/bookings/hold').set('Authorization',actors.student)
      .send({ bedId: room.beds[1].id, idempotencyKey: randomUUID() }).expect(409)
    await api.post(prefix + studentRoute(eventId) + '/bookings/' + hold.body.id + '/confirm').set('Authorization',actors.student).send({}).expect(400)
    await api.post(prefix + studentRoute(eventId) + '/bookings/' + hold.body.id + '/confirm').set('Authorization',actors.student).send({ acknowledged: true }).expect(200)
    const confirmed = await db.studentBooking.findUniqueOrThrow({ where: { id: hold.body.id } })
    expect(confirmed.status).toBe('CONFIRMED')
    expect(confirmed.reference).toMatch(/^CS-[A-F0-9]{12}$/)
    expect((await get(studentRoute(eventId) + '/booking/availability',actors.student).expect(200)).body.items).toHaveLength(2)
    expect((await get('/admin/bookings?eventId=' + eventId).expect(200)).body.items[0].reference).toBe(confirmed.reference)
    const statsResponse = await get('/admin/bookings/stats?eventId=' + eventId)
    expect(statsResponse.status, JSON.stringify(statsResponse.body)).toBe(200)
    expect(statsResponse.body).toMatchObject({ confirmed: 1, eligible: 3 })
    expect((await get('/student/bookings',actors.student).expect(200)).body.items.some((item: { reference: string }) => item.reference === confirmed.reference)).toBe(true)
    expect((await get('/student/bookings',actors.other).expect(200)).body.items.some((item: { reference: string }) => item.reference === confirmed.reference)).toBe(false)
    await api.get(prefix + studentRoute(eventId) + '/bookings').set('Authorization',actors.other).expect(200).expect(response => {
      expect(response.body.items).toEqual([])
    })
    await api.delete(prefix + studentRoute(eventId) + '/bookings/' + hold.body.id).set('Authorization',actors.student).expect(200)
    expect((await db.studentBooking.findUniqueOrThrow({ where: { id: hold.body.id } })).status).toBe('CANCELLED')
    const claims = await Promise.all([
      api.post(prefix + studentRoute(eventId) + '/bookings/hold').set('Authorization',actors.student).send({ bedId: room.beds[2].id, idempotencyKey: randomUUID() }),
      api.post(prefix + studentRoute(eventId) + '/bookings/hold').set('Authorization',actors.other).send({ bedId: room.beds[2].id, idempotencyKey: randomUUID() }),
    ])
    expect(claims.map(result => result.status).sort()).toEqual([201,409])
    expect(await db.studentBookingHistory.count({ where: { bookingId: hold.body.id } })).toBe(3)
    const winnerToken = claims[0].status === 201 ? actors.student : actors.other
    const remainingHold = claims.find(result => result.status === 201)!
    await inventoryWrite(db,tx => dispatchJobs(tx,new Date(Date.now() + 6 * 60_000)))
    expect((await db.studentBooking.findUniqueOrThrow({ where: { id: remainingHold.body.id } })).status).toBe('EXPIRED')
    await api.post(prefix + studentRoute(eventId) + '/bookings/' + remainingHold.body.id + '/confirm').set('Authorization',winnerToken).send({ acknowledged: true }).expect(409)
  })

  it('keeps each roommate reservation independent and rejects collective booking APIs', async () => {
    const students = ['demo-student-0001','demo-student-0002','demo-student-0003','demo-student-0004','demo-student-0005']
    const tokens = [actors.student,actors.other,actors.pending,...await Promise.all(['student0004','student0005'].map(login))]
    await Promise.all(students.map(studentId => send('patch','/admin/students/' + studentId,{ batchId: batch, semesterId: semester, accommodationCategory: 'MEN', verification: 'VERIFIED', academicStatus: 'ACTIVE' }).expect(200)))
    const now = new Date()
    const stayOffsetDays = 500 + (Number.parseInt(tag.slice(0, 4), 16) % 5000)
    const stayStart = new Date(now.getTime() + stayOffsetDays * 86_400_000)
    const stayEnd = new Date(now.getTime() + (stayOffsetDays + 2) * 86_400_000)
    const bookingClose = new Date(now.getTime() + (stayOffsetDays - 1) * 86_400_000)
    const eventId = (await db.immersionEvent.create({ data: { programmeId: programme, name: 'Individual roommate QA ' + tag, location: 'Synthetic campus',
      startsAt: stayStart, endsAt: stayEnd, accommodationStart: stayStart, accommodationEnd: stayEnd, managed: true, status: 'PUBLISHED', timezone: 'Asia/Kolkata', releasedAt: now,
      academicSessionId: session, semesterId: semester, bookingOpen: new Date(now.getTime() - 60_000), bookingClose,
      checkInOpen: stayStart, checkInClose: new Date(stayStart.getTime() + 2 * 60 * 60_000), registrationDeadline: new Date(now.getTime() - 2 * 86_400_000),
      instructions: 'Synthetic test instructions' } })).id
    await db.bookingPolicy.create({ data: { eventId, mode: 'FIRST_COME', settings: { mode: 'FIRST_COME', individual: true,
      roommateInvitationsEnabled: true, invitationExpirationMinutes: 60, maxPendingInvitations: 5, crossProgrammeRoommates: false, crossBatchRoommates: true,
      maxActive: 1, holdMinutes: 5 } } })
    const room = await db.room.create({ data: { floorId: 'demo-kalam-floor-1', number: 'IND-' + tag, capacity: 3,
      beds: { create: [{ label: 'A' },{ label: 'B' },{ label: 'C' }] } }, include: { beds: true } })
    const adjacent = await db.room.create({ data: { floorId: 'demo-kalam-floor-1', number: 'INDX-' + tag, capacity: 2,
      beds: { create: [{ label: 'A' },{ label: 'B' }] } }, include: { beds: true } })
    const code = (await db.programme.findUniqueOrThrow({ where: { id: programme }, select: { code: true } })).code
    const createdPhase = await post('/admin/events/' + eventId + '/phases',{ name: 'Phase 2', number: 2, description: '', instructions: 'Show institute ID', turnoverBufferMinutes: 0,
      schedule: { accommodationStart: stayStart.toISOString(), accommodationEnd: stayEnd.toISOString(), bookingOpen: new Date(now.getTime() - 60_000).toISOString(), bookingClose: bookingClose.toISOString(),
        registrationDeadline: new Date(now.getTime() + 8 * 86_400_000).toISOString() },
      rules: [{ programmeCode: code, specializationMode: 'UNRESTRICTED', specializationCodes: [], semesterOrdinals: [1], batchIds: [batch], cohortIds: [], requireVerified: true, requireActive: true }] }).expect(201)
    const phaseId = createdPhase.body.id as string
    await post('/admin/events/' + eventId + '/phases/' + phaseId + '/inventory/release',{ beds: [...room.beds,...adjacent.beds].map(item => ({ bedId: item.id, pool: 'GENERAL', category: 'MEN' })) }).expect(201)
    await post('/admin/events/' + eventId + '/phases/' + phaseId + '/transition',{ status: 'PUBLISHED', reason: 'Synthetic individual booking QA' }).expect(200)
    for (const token of tokens.slice(0,5)) await api.put(prefix + '/student/phases/' + phaseId + '/attendance').set('Authorization',token).send({ attendance: 'ATTENDING', accommodation: true }).expect(200)

    const holdAndConfirm = async (token: string, bedId: string) => {
      const hold = await api.post(prefix + '/student/phases/' + phaseId + '/bookings/hold').set('Authorization',token)
        .send({ bedId, idempotencyKey: randomUUID() }).expect(response => { if (response.status !== 201) throw new Error(JSON.stringify(response.body)) })
      const confirmed = await api.post(prefix + '/student/phases/' + phaseId + '/bookings/confirm').set('Authorization',token)
        .send({ bookingId: hold.body.bookingId, acknowledged: true }).expect(response => { if (response.status !== 200) throw new Error(JSON.stringify(response.body)) })
      return confirmed.body as { bookingId: string; reference: string }
    }
    const a = await holdAndConfirm(tokens[0],room.beds[0].id)
    const invite = await api.post(prefix + '/student/bookings/' + a.bookingId + '/room-invitations').set('Authorization',tokens[0]).send({ type: 'LINK' }).expect(201)
    const preview = await api.get(prefix + '/student/room-invitations/' + invite.body.token).set('Authorization',tokens[1]).expect(200)
    expect(preview.body.availableBeds.map((item: { id: string }) => item.id)).toContain(room.beds[1].id)
    await api.post(prefix + '/student/room-invitations/' + invite.body.token + '/accept').set('Authorization',tokens[1]).expect(200)
    const b = await holdAndConfirm(tokens[1],room.beds[1].id)
    const c = await holdAndConfirm(tokens[2],room.beds[2].id)
    expect(new Set([a.reference,b.reference,c.reference]).size).toBe(3)
    expect(await db.digitalAllotmentPass.count({ where: { bookingId: { in: [a.bookingId,b.bookingId,c.bookingId] } } })).toBe(3)
    const passMetadata = await api.get(prefix + '/student/bookings/' + a.bookingId + '/pass').set('Authorization', tokens[0]).expect(200)
    expect(passMetadata.body.instituteId).toBe(institute)
    expect(passMetadata.body.status).toBe('ACTIVE')
    expect(passMetadata.body.tokenHash).toBeUndefined()
    const repeatedMetadata = await api.get(prefix + '/student/bookings/' + a.bookingId + '/pass').set('Authorization', tokens[0]).expect(200)
    expect(repeatedMetadata.body).toMatchObject({ id: passMetadata.body.id, version: passMetadata.body.version, status: 'ACTIVE' })
    expect(repeatedMetadata.body.qrSvg).toBe(passMetadata.body.qrSvg)
    const routineIssue = await api.post(prefix + '/student/bookings/' + a.bookingId + '/pass/issue').set('Authorization', tokens[0]).send({}).expect(201)
    expect(routineIssue.body).toMatchObject({ id: passMetadata.body.id, version: passMetadata.body.version, status: 'ACTIVE' })
    expect(routineIssue.body.qrSvg).toBe(passMetadata.body.qrSvg)
    expect(await db.digitalAllotmentPass.count({ where: { bookingId: a.bookingId, status: 'ACTIVE' } })).toBe(1)
    const reissued = await api.post(prefix + '/student/bookings/' + a.bookingId + '/pass/issue').set('Authorization', tokens[0]).send({ reissue: true }).expect(201)
    expect(reissued.body.id).not.toBe(passMetadata.body.id)
    expect(reissued.body.version).toBe(passMetadata.body.version + 1)
    expect(await db.digitalAllotmentPass.findUniqueOrThrow({ where: { id: passMetadata.body.id }, select: { status: true } })).toEqual({ status: 'SUPERSEDED' })
    expect(await db.digitalAllotmentPass.count({ where: { bookingId: a.bookingId, status: 'ACTIVE' } })).toBe(1)
    const ownBookings = await api.get(prefix + '/student/bookings').set('Authorization', tokens[1]).expect(200)
    expect(ownBookings.body.items.some((item: { id: string }) => item.id === a.bookingId)).toBe(false)
    const foreignPass = await api.get(prefix + '/student/bookings/' + a.bookingId + '/pass').set('Authorization', tokens[1]).expect(200)
    expect(foreignPass.body).toBeNull()
    await api.post(prefix + '/student/bookings/' + a.bookingId + '/pass/issue').set('Authorization', tokens[1]).send({}).expect(404)
    await api.delete(prefix + '/student/events/' + eventId + '/bookings/' + a.bookingId).set('Authorization', tokens[1]).expect(404)
    expect(await db.studentBooking.findUniqueOrThrow({ where: { id: a.bookingId }, select: { status: true } })).toEqual({ status: 'CONFIRMED' })

    const fullRoomInvite = await api.post(prefix + '/student/bookings/' + a.bookingId + '/room-invitations').set('Authorization',tokens[0]).send({ type: 'LINK' }).expect(201)
    const full = await api.get(prefix + '/student/room-invitations/' + fullRoomInvite.body.token).set('Authorization',tokens[3]).expect(200)
    expect(full.body.availableBeds).toEqual([])
    expect(full.body.sameFloorAlternatives.length).toBeGreaterThan(0)
    await api.delete(prefix + '/student/room-invitations/' + fullRoomInvite.body.id).set('Authorization',tokens[0]).expect(200)
    await api.get(prefix + '/student/room-invitations/' + fullRoomInvite.body.token).set('Authorization',tokens[3]).expect(404)

    const expiring = await api.post(prefix + '/student/bookings/' + a.bookingId + '/room-invitations').set('Authorization',tokens[0]).send({ type: 'LINK' }).expect(201)
    await db.roomInvitation.update({ where: { id: expiring.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
    await api.get(prefix + '/student/room-invitations/' + expiring.body.token).set('Authorization',tokens[3]).expect(404)

    const staleHold = await api.post(prefix + '/student/phases/' + phaseId + '/bookings/hold').set('Authorization',tokens[3])
      .send({ bedId: adjacent.beds[0].id, idempotencyKey: randomUUID() }).expect(201)
    await db.studentBooking.update({ where: { id: staleHold.body.bookingId }, data: { holdExpiresAt: new Date(Date.now() - 1_000) } })
    const replacementHold = await api.post(prefix + '/student/phases/' + phaseId + '/bookings/hold').set('Authorization',tokens[4])
      .send({ bedId: adjacent.beds[0].id, idempotencyKey: randomUUID() }).expect(201)
    expect(await db.studentBooking.findUniqueOrThrow({ where: { id: staleHold.body.bookingId }, select: { status: true } })).toEqual({ status: 'EXPIRED' })
    expect(replacementHold.body.status).toBe('HOLD')
    const contest = await Promise.all([3,4].map(index => api.post(prefix + '/student/phases/' + phaseId + '/bookings/hold').set('Authorization',tokens[index])
      .send({ bedId: adjacent.beds[1].id, idempotencyKey: randomUUID() })))
    expect(contest.map(result => result.status).sort()).toEqual([201,409])
    await api.post(prefix + '/student/events/' + eventId + '/groups/any/proposals').set('Authorization',tokens[0]).send({}).expect(404)
    await api.post(prefix + '/student/events/' + eventId + '/groups/any/hold').set('Authorization',tokens[0]).send({}).expect(404)
    await api.post(prefix + '/student/events/' + eventId + '/groups/any/confirm').set('Authorization',tokens[0]).send({ acknowledged: true }).expect(404)

    await api.delete(prefix + '/student/events/' + eventId + '/bookings/' + b.bookingId).set('Authorization',tokens[1]).expect(200)
    expect(await db.studentBooking.findUniqueOrThrow({ where: { id: a.bookingId } })).toMatchObject({ status: 'CONFIRMED' })
    expect(await db.studentBooking.findUniqueOrThrow({ where: { id: c.bookingId } })).toMatchObject({ status: 'CONFIRMED' })
    expect(await db.studentBooking.findUniqueOrThrow({ where: { id: b.bookingId } })).toMatchObject({ status: 'CANCELLED' })
    expect(await db.roomInvitation.findUniqueOrThrow({ where: { id: invite.body.id } })).toMatchObject({ status: 'BOOKED' })
  })
})

