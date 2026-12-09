import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { PrismaClient } from '@prisma/client'
import { listInventory, statistics } from '../apps/api/src/modules/inventory/read.js'
import { listQuery } from '../apps/api/src/modules/inventory/validation.js'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety.js'

assertQaEnvironment()
const db = new PrismaClient()
const tag = 'benchmark-' + randomUUID()
const unwind = new Error('Roll back benchmark fixture')
const sampleSize = 15

async function sample(label: string, run: () => Promise<unknown>) {
  await run()
  const durations: number[] = []
  for (let index = 0; index < sampleSize; index++) {
    const start = performance.now()
    await run()
    durations.push(performance.now() - start)
  }
  durations.sort((a, b) => a - b)
  console.log('%s | p50 %s ms | p95 %s ms (%d warm samples)', label, durations[7].toFixed(1), durations[14].toFixed(1), sampleSize)
}

try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  await db.$transaction(async tx => {
    const started = performance.now()
    await tx.institute.create({ data: { id: tag, code: tag, name: 'Synthetic inventory performance fixture', isDemo: true } })
    await tx.$executeRaw`
      INSERT INTO "Hostel" (id,"instituteId",name,code,audience,"isDemo","updatedAt")
      SELECT ${tag} || '-h' || h, ${tag}, 'Synthetic Hostel ' || h, 'B-' || h, 'Demo', true, now()
      FROM generate_series(1,50) h
    `
    await tx.$executeRaw`
      INSERT INTO "Floor" (id,"hostelId",level,label,"updatedAt")
      SELECT ${tag} || '-h' || h || '-f' || f,${tag} || '-h' || h,f,'Floor ' || f,now()
      FROM generate_series(1,50) h CROSS JOIN generate_series(1,5) f
    `
    await tx.$executeRaw`
      INSERT INTO "Room" (id,"floorId",number,capacity,"updatedAt")
      SELECT ${tag} || '-h' || h || '-f' || f || '-r' || r,${tag} || '-h' || h || '-f' || f,
        'R-' || lpad(r::text,2,'0'), 3,now()
      FROM generate_series(1,50) h CROSS JOIN generate_series(1,5) f CROSS JOIN generate_series(1,40) r
    `
    await tx.$executeRaw`
      INSERT INTO "Bed" (id,"roomId",label,"updatedAt")
      SELECT room.id || '-b' || b,room.id,'B' || b,now()
      FROM "Room" room JOIN "Floor" floor ON floor.id=room."floorId"
      CROSS JOIN generate_series(1,3) b WHERE floor."hostelId" LIKE ${tag + '-%'}
    `
    await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`
    console.log('Fixture insertion and deferred capacity checks: %s ms', (performance.now() - started).toFixed(1))
    const totals = await statistics(tx, undefined, tag)
    if (totals.totals.hostels !== 50 || totals.totals.rooms !== 10000 || totals.totals.physicalBeds !== 30000) throw new Error('Unexpected benchmark fixture counts')
    const hostelId = tag + '-h25'
    await sample('Institute-wide analytics', () => statistics(tx, undefined, tag))
    await sample('Hostel-specific analytics', () => statistics(tx, hostelId))
    await sample('Floor room browse, page of 24', () => listInventory(tx, 'ROOM', listQuery.parse({ hostelId, floorId: hostelId + '-f3', limit: 24 })))
    await sample('Room search and effective status filter', () => listInventory(tx, 'ROOM', listQuery.parse({ hostelId, q: 'R-03', effective: 'ACTIVE', limit: 24 })))
    await sample('Room bed list', () => listInventory(tx, 'BED', listQuery.parse({ roomId: hostelId + '-f3-r1', limit: 16 })))
    throw unwind
  }, { timeout: 120_000 })
} catch (error) {
  if (error !== unwind) throw error
  if (await db.institute.findUnique({ where: { id: tag } })) throw new Error('Benchmark fixture was not rolled back')
  console.log('Benchmark fixture rolled back.')
} finally {
  await db.$disconnect()
}
