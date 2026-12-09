import { Prisma, type InventoryKind } from '@prisma/client'
import type { z } from 'zod'
import { type Actor, type Db, locate, missing, protectedCount, states } from './core.js'
import type { listQuery } from './validation.js'

type Filters = z.output<typeof listQuery>
const contains = (value: string) => ({ contains: value.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const })
const blockLabel = { select: { code: true } } as const
const parents = { floor: { select: { id: true, label: true, hostelId: true, blockId: true, block: blockLabel } } } as const
const bedParent = { room: { select: { number: true, floor: parents.floor } } } as const

export async function staffHostel(db: Db, actor: Actor) {
  return actor.role === 'STAFF'
    ? (await db.staffProfile.findUnique({ where: { userId: actor.id }, select: { hostelId: true } }))?.hostelId ?? null
    : undefined
}

export async function listInventory(db: Db, kind: InventoryKind, filters: Filters, assigned?: string | null) {
  const { hostelId, blockId, floorId, roomId, instituteId, page, limit, sort, capacity, q, status } = filters
  if (assigned === null || (assigned && hostelId && hostelId !== assigned)) return { items: [], total: 0, page, limit }
  const scoped = assigned ?? hostelId
  const block = blockId === 'unblocked' ? null : blockId
  const limited = { skip: (page - 1) * limit, take: limit }
  const preferred = sort === 'name' ? undefined : { createdAt: sort === 'newest' ? 'desc' as const : 'asc' as const }
  const physical = status !== 'RETIRED' ? status : undefined
  let result: [{ id: string; notes?: string | null }[], number]
  switch (kind) {
    case 'HOSTEL': {
      const where: Prisma.HostelWhereInput = { id: scoped, instituteId, status: physical, OR: q ? [{ name: contains(q) }, { code: contains(q) }] : undefined }
      result = await Promise.all([
        db.hostel.findMany({ where, ...limited, orderBy: [preferred ?? { name: 'asc' }, { id: 'asc' }], include: { institute: { select: { name: true } }, _count: { select: { blocks: true, floors: true } } } }),
        db.hostel.count({ where }),
      ])
      break
    }
    case 'BLOCK': {
      const where: Prisma.HostelBlockWhereInput = { hostelId: scoped, id: block ?? undefined, status: physical, OR: q ? [{ name: contains(q) }, { code: contains(q) }] : undefined }
      result = await Promise.all([
        db.hostelBlock.findMany({ where, ...limited, orderBy: [preferred ?? { name: 'asc' }, { id: 'asc' }] }),
        db.hostelBlock.count({ where }),
      ])
      break
    }
    case 'FLOOR': {
      const where: Prisma.FloorWhereInput = { hostelId: scoped, blockId: block, id: floorId, status: physical, label: q ? contains(q) : undefined }
      result = await Promise.all([
        db.floor.findMany({ where, ...limited, orderBy: [preferred ?? { level: 'asc' }, { id: 'asc' }], include: { block: blockLabel } }),
        db.floor.count({ where }),
      ])
      break
    }
    case 'ROOM': {
      const effective = filters.effective
      const matching = effective ? await db.$queryRaw<Array<{ id: string }>>`
        SELECT e.id FROM "InventoryEffective" e JOIN "Room" r ON r.id = e.id
        WHERE e.kind = 'ROOM' AND e.effective = ${effective}
          AND (${scoped ?? null}::text IS NULL OR e."hostelId" = ${scoped ?? null})
          AND (${floorId ?? null}::text IS NULL OR r."floorId" = ${floorId ?? null})
      ` : undefined
      const where: Prisma.RoomWhereInput = {
        floorId, id: roomId, AND: matching ? [{ id: { in: matching.map(row => row.id) } }] : undefined,
        floor: { hostelId: scoped, blockId: block }, capacity, status: physical,
        OR: q ? [{ number: contains(q) }, { wing: contains(q) }, { type: contains(q) }] : undefined,
      }
      result = await Promise.all([
        db.room.findMany({ where, ...limited, orderBy: [preferred ?? { number: 'asc' }, { id: 'asc' }], include: parents }),
        db.room.count({ where }),
      ])
      break
    }
    case 'BED': {
      const bedStatus = status === 'ARCHIVED' ? 'RETIRED' : status
      const where: Prisma.BedWhereInput = {
        roomId, room: { floorId, floor: { hostelId: scoped, blockId: block } },
        label: q ? contains(q) : undefined,
        status: filters.current ? { not: 'RETIRED' } : bedStatus === 'TEMPORARILY_CLOSED' ? undefined : bedStatus,
      }
      result = await Promise.all([
        db.bed.findMany({ where, ...limited, orderBy: [preferred ?? { label: 'asc' }, { id: 'asc' }], include: bedParent }),
        db.bed.count({ where }),
      ])
      break
    }
  }
  const [items, total] = result
  const effective = await states(db, kind, items.map(item => item.id))
  return { items: items.map(({ notes, ...item }) => ({ ...item, ...(assigned === undefined ? { notes } : {}), effective: effective.get(item.id) })), total, page, limit }
}

export async function detail(db: Db, kind: InventoryKind, id: string, assigned?: string | null) {
  const record = await locate(db, kind, id)
  if (assigned !== undefined && record.hostelId !== assigned) throw missing()
  const where = { id }
  let item
  switch (kind) {
    case 'HOSTEL': item = await db.hostel.findUniqueOrThrow({ where, include: { institute: { select: { name: true } } } }); break
    case 'BLOCK': item = await db.hostelBlock.findUniqueOrThrow({ where }); break
    case 'FLOOR': item = await db.floor.findUniqueOrThrow({ where }); break
    case 'ROOM': item = await db.room.findUniqueOrThrow({ where, include: parents }); break
    case 'BED': item = await db.bed.findUniqueOrThrow({ where }); break
  }
  const [effective, protections] = await Promise.all([
    states(db, kind, [id]), assigned === undefined ? protectedCount(db, record) : null,
  ])
  if (assigned !== undefined && 'notes' in item) {
    const { notes: _, ...visible } = item
    return { ...visible, hostelId: record.hostelId, effective: effective.get(id) }
  }
  return { ...item, hostelId: record.hostelId, effective: effective.get(id), protectedBeds: protections }
}

export async function statistics(db: Db, hostelId?: string, instituteId?: string) {
  const scope = Prisma.sql`(${hostelId ?? null}::text IS NULL OR h.id = ${hostelId ?? null})
    AND (${instituteId ?? null}::text IS NULL OR h."instituteId" = ${instituteId ?? null})`
  const [totals, hostels, capacities, categories] = await Promise.all([
    db.$queryRaw<Array<{ kind: string; effective: string; count: number; hostelId: string }>>`
      SELECT e.kind,e.effective,e."hostelId",count(*)::int AS count FROM "InventoryEffective" e
      JOIN "Hostel" h ON h.id = e."hostelId" WHERE ${scope} GROUP BY e.kind,e.effective,e."hostelId"
    `,
    db.hostel.findMany({ where: { id: hostelId, instituteId }, select: { id: true, name: true, code: true, audience: true, status: true,
      _count: { select: { blocks: true, floors: true } }, floors: { select: { _count: { select: { rooms: true } } } } }, orderBy: { name: 'asc' } }),
    db.$queryRaw<Array<{ capacity: number; count: number }>>`
      SELECT r.capacity,count(*)::int AS count FROM "Room" r JOIN "Floor" f ON f.id=r."floorId"
      JOIN "Hostel" h ON h.id=f."hostelId" WHERE ${scope} GROUP BY r.capacity ORDER BY r.capacity
    `,
    db.$queryRaw<Array<{ audience: string; count: number }>>`
      SELECT h.audience,count(*)::int AS count FROM "Hostel" h WHERE ${scope} GROUP BY h.audience ORDER BY h.audience
    `,
  ])
  const count = (kind: string, effective?: string) => totals.filter(row => row.kind === kind && (!effective || row.effective === effective)).reduce((sum, row) => sum + row.count, 0)
  const bedCounts = new Map<string, { physical: number; operational: number }>()
  for (const row of totals) {
    if (row.kind !== 'BED' || row.effective === 'RETIRED') continue
    const counts = bedCounts.get(row.hostelId) ?? { physical: 0, operational: 0 }
    counts.physical += row.count
    if (row.effective === 'ACTIVE') counts.operational += row.count
    bedCounts.set(row.hostelId, counts)
  }
  return { totals: {
    hostels: count('HOSTEL'), activeHostels: count('HOSTEL', 'ACTIVE'), blocks: count('BLOCK'), floors: count('FLOOR'),
    rooms: count('ROOM'), physicalBeds: count('BED') - count('BED', 'RETIRED'), operationalBeds: count('BED', 'ACTIVE'),
    blockedBeds: count('BED', 'BLOCKED'), maintenanceBeds: count('BED', 'MAINTENANCE'),
    archivedInventory: totals.filter(row => ['ARCHIVED', 'RETIRED'].includes(row.effective)).reduce((sum, row) => sum + row.count, 0),
  }, hostels: hostels.map(hostel => ({ id: hostel.id, name: hostel.name, code: hostel.code, audience: hostel.audience, status: hostel.status,
    blocks: hostel._count.blocks, floors: hostel._count.floors, rooms: hostel.floors.reduce((sum, floor) => sum + floor._count.rooms, 0),
    ...(bedCounts.get(hostel.id) ?? { physical: 0, operational: 0 }) })), capacities, categories }
}
