import { Prisma, PrismaClient, type Role } from '@prisma/client'
import { z } from 'zod'
import { hashPassword } from '../src/services/password.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../src/config/qa-safety.js'

const config = z.object({
  NODE_ENV: z.literal('development'),
  DEMO_SEED: z.literal('true'),
  DEMO_STUDENTS: z.coerce.number().int().min(1).max(5000).default(1000),
  DEMO_PASSWORD: z.string().min(12).max(128),
  DEMO_ROOMS_PER_FLOOR: z.coerce.number().int().min(2).max(100).default(40),
}).safeParse(process.env)

if (!config.success) {
  throw new Error('Demo seeding requires development mode, explicit opt-in and valid configuration.')
}
const { DEMO_STUDENTS, DEMO_PASSWORD, DEMO_ROOMS_PER_FLOOR } = config.data
const db = new PrismaClient()
assertQaEnvironment()

const instituteId = 'demo-institute'
const programmeId = 'demo-hybrid'
const hostels = [
  { id: 'demo-raman', code: 'RAMAN', name: 'CV Raman Hostel', audience: 'Men', block: 'A' },
  { id: 'demo-kalam', code: 'KALAM', name: 'Kalam Hostel', audience: 'Men', block: 'B' },
  { id: 'demo-girls', code: 'DEMO-GIRLS', name: 'Asima Girls Hostel · Synthetic QA inventory', audience: 'Women', block: null },
]
const pad = (number: number, length = 2) => String(number).padStart(length, '0')
const batches = ['Demo Cohort A', 'Demo Cohort B', 'Demo Cohort C'].map((name, index) => ({ id: 'demo-batch-' + index, name, programmeId }))

async function seed() {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const users: Array<Prisma.UserCreateManyInput> = []
  const students: Array<Prisma.StudentProfileCreateManyInput> = []
  const staff: Array<Prisma.StaffProfileCreateManyInput> = []
  const accounts = (role: Role, count: number) => Array.from({ length: count }, (_, index) => {
    const number = pad(index + 1, role === 'STUDENT' ? 4 : 2)
    const id = 'demo-' + role.toLowerCase() + '-' + number
    if (role === 'STUDENT') students.push({ id, userId: id, registrationNo: 'DEMO-' + number, batchId: batches[index % batches.length].id })
    if (role === 'STAFF') staff.push({ id, userId: id, title: 'Hostel Coordinator', hostelId: hostels[index % hostels.length].id })
    const email = role.toLowerCase() + number + '@campussync.example'
    const name = 'Demo ' + { STUDENT: 'Student', ADMIN: 'Administrator', STAFF: 'Staff' }[role] + ' ' + number
    return { id, name, email, role, isDemo: true, ...(role === 'ADMIN' ? { instituteId } : {}) }
  })
  const fixtures = [...accounts('STUDENT', DEMO_STUDENTS), ...accounts('ADMIN', 2), ...accounts('STAFF', 5)]
  const existing = new Set((await db.user.findMany({ where: { isDemo: true }, select: { id: true } })).map(user => user.id))
  const missing = fixtures.filter(user => !existing.has(user.id))
  for (let start = 0; start < missing.length; start += 16) {
    users.push(...await Promise.all(missing.slice(start, start + 16).map(async user => ({
      ...user,
      passwordHash: await hashPassword(DEMO_PASSWORD),
    }))))
  }

  const floors: Prisma.FloorCreateManyInput[] = []
  const rooms: Prisma.RoomCreateManyInput[] = []
  const beds: Prisma.BedCreateManyInput[] = []
  const blocks: Prisma.HostelBlockCreateManyInput[] = []
  for (const hostel of hostels) {
    const blockId = hostel.block ? hostel.id + '-block' : null
    if (blockId && hostel.block) blocks.push({ id: blockId, hostelId: hostel.id, code: hostel.block, name: hostel.block })
    for (let level = 0; level < 5; level++) {
      const floorId = hostel.id + '-floor-' + level
      floors.push({ id: floorId, hostelId: hostel.id, blockId, level, label: level === 0 ? 'Ground' : 'Floor ' + level })
      for (let index = 0; index < DEMO_ROOMS_PER_FLOOR; index++) {
        const number = level + '-' + pad(index + 1, 3)
        const id = floorId + '-room-' + number
        const capacity = index % 2 === 0 ? 2 : 3
        rooms.push({ id, floorId, number, capacity, status: id === 'demo-kalam-floor-0-room-0-001' ? 'BLOCKED' : 'ACTIVE', wing: hostel.block ? (index % 2 ? 'East' : 'West') : null })
        for (let bed = 1; bed <= capacity; bed++) {
          beds.push({ id: id + '-bed-' + bed, roomId: id, label: 'B' + bed })
        }
      }
    }
  }

  await db.$transaction(async transaction => {
    await transaction.institute.upsert({
      where: { id: instituteId },
      create: { id: instituteId, code: 'DEMO-IITP', name: 'IIT Patna', isDemo: true },
      update: {},
    })
    await transaction.programme.upsert({
      where: { id: programmeId },
      create: { id: programmeId, instituteId, code: 'DEMO-BSMS', name: 'BS–MS Hybrid' },
      update: {},
    })
    await transaction.batch.createMany({ data: batches, skipDuplicates: true })
    await transaction.hostel.createMany({
      data: hostels.map(({ id, code, name, audience }) => ({ id, code, name, audience, instituteId, isDemo: true })),
      skipDuplicates: true,
    })
    await transaction.hostelBlock.createMany({ data: blocks, skipDuplicates: true })
    await transaction.floor.createMany({ data: floors, skipDuplicates: true })
    await transaction.room.createMany({ data: rooms, skipDuplicates: true })
    await transaction.bed.createMany({ data: beds, skipDuplicates: true })
    await transaction.user.createMany({ data: users, skipDuplicates: true })
    await transaction.user.updateMany({ where: { id: { in: ['demo-admin-01', 'demo-admin-02'] }, role: 'ADMIN', isDemo: true }, data: { instituteId } })
    await transaction.studentProfile.createMany({ data: students, skipDuplicates: true })
    await transaction.staffProfile.createMany({ data: staff, skipDuplicates: true })
    await transaction.maintenance.createMany({ skipDuplicates: true, data: [
      { id: 'demo-maintenance-1', kind: 'BED', bedId: 'demo-raman-floor-0-room-0-001-bed-1', targetId: 'demo-raman-floor-0-room-0-001-bed-1', hostelId: 'demo-raman', state: 'MAINTENANCE', reason: 'Synthetic example · Fixture inspection', startsAt: new Date('2026-01-01T00:00Z') },
      { id: 'demo-maintenance-2', kind: 'ROOM', roomId: 'demo-kalam-floor-0-room-0-001', targetId: 'demo-kalam-floor-0-room-0-001', hostelId: 'demo-kalam', state: 'BLOCKED', reason: 'Synthetic example · Electrical inspection', startsAt: new Date('2026-01-01T00:00Z') },
    ] })
    for (const [index, name] of ['Campus Orientation', 'Applied Science Week', 'Project Intensive'].entries()) {
      const id = 'demo-event-' + index
      const startsAt = new Date(Date.now() + (21 + index * 35) * 86_400_000)
      startsAt.setUTCHours(4, 30, 0, 0)
      const endsAt = new Date(startsAt.getTime() + 2 * 86_400_000)
      await transaction.immersionEvent.upsert({
        where: { id },
        update: { startsAt, endsAt },
        create: { id, programmeId, name, location: 'IIT Patna demo campus', startsAt, endsAt, isDemo: true },
      })
    }
    const mismatches = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT r.id FROM "Room" r
      JOIN "Floor" f ON f.id = r."floorId"
      JOIN "Hostel" h ON h.id = f."hostelId"
      LEFT JOIN "Bed" b ON b."roomId" = r.id
      WHERE h."instituteId" = ${instituteId}
      GROUP BY r.id HAVING r.capacity <> count(b.id) FILTER (WHERE b.status <> 'RETIRED')
    `
    if (mismatches.length) throw new Error('Demo room capacities do not match their bed records.')
  }, { timeout: 30000 })
  console.log('Demo fixtures configured for %d rooms, %d beds and %d students.', rooms.length, beds.length, students.length)
}

try {
  await seed()
} finally {
  await db.$disconnect()
}
