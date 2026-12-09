import { PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety.js'
assertQaEnvironment()
const db = new PrismaClient()
try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const [students, admins, staff, hostels, rooms, beds, bookings, holds, invitations, waitlist, passes, admissions, custody, phases, migrations] = await Promise.all([
    db.studentProfile.count(), db.user.count({ where: { role: 'ADMIN' } }), db.user.count({ where: { role: 'STAFF' } }),
    db.hostel.groupBy({ by: ['audience'], _count: { _all: true } }), db.room.count(), db.bed.count(),
    db.studentBooking.count(), db.studentBooking.count({ where: { status: 'HOLD' } }), db.roomInvitation.count(),
    db.bookingWaitlistEntry.count(), db.digitalAllotmentPass.count(), db.physicalAdmission.count(), db.keyCustody.count(),
    db.immersionPhase.count({ where: { event: { isDemo: true } } }),
    db.$queryRaw<Array<{ count: bigint }>>`SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
  ])
  const constraints = await db.$queryRaw<Array<{ conname: string }>>`SELECT conname FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY conname`
  const integrityConstraints = constraints.map(row => row.conname).filter(name => /overlapping|capacity_bed_count|dates_check|no_overlapping/i.test(name))
  console.log(JSON.stringify({ database: 'campussync_qa', migrations: migrations[0]?.count, students, admins, staff, hostels, rooms, beds, bookings, holds, invitations, waitlist, passes, admissions, custody, demoPhases: phases, integrityConstraints }, (_key, value: unknown) => typeof value === 'bigint' ? value.toString() : value, 2))
} finally { await db.$disconnect() }
