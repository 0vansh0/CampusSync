import { Prisma, type InventoryKind, type PrismaClient } from '@prisma/client'
import type { Identity } from '@campussync/shared'
import { ApiError } from '../../middleware/errors.js'
import { createSchemas, editSchemas, parse } from './validation.js'

export type Db = Prisma.TransactionClient
type Target = { kind: InventoryKind; id: string; hostelId: string }
export type Actor = Identity

export function missing() { return new ApiError(404, 'INVENTORY_NOT_FOUND', 'Inventory record not found.') }
export function conflict(message: string) { return new ApiError(409, 'INVENTORY_CONFLICT', message) }

export function inventoryWrite<T>(db: PrismaClient, operation: (tx: Db) => Promise<T>, options: { maxWait?: number; timeout?: number } = {}) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(94750261)`
    return operation(tx)
  }, { maxWait: options.maxWait ?? 8000, timeout: options.timeout ?? 30000 })
}

export async function locate(db: Db, kind: InventoryKind, id: string): Promise<Target> {
  if (kind === 'HOSTEL') {
    if (!await db.hostel.findUnique({ where: { id }, select: { id: true } })) throw missing()
    return { kind, id, hostelId: id }
  }
  if (kind === 'BLOCK' || kind === 'FLOOR') {
    const record = kind === 'BLOCK'
      ? await db.hostelBlock.findUnique({ where: { id }, select: { hostelId: true } })
      : await db.floor.findUnique({ where: { id }, select: { hostelId: true } })
    if (!record) throw missing()
    return { kind, id, hostelId: record.hostelId }
  }
  if (kind === 'ROOM') {
    const record = await db.room.findUnique({ where: { id }, select: { floor: { select: { hostelId: true } } } })
    if (!record) throw missing()
    return { kind, id, hostelId: record.floor.hostelId }
  }
  const record = await db.bed.findUnique({ where: { id }, select: { room: { select: { floor: { select: { hostelId: true } } } } } })
  if (!record) throw missing()
  return { kind, id, hostelId: record.room.floor.hostelId }
}

export function bedScope(target: Target): Prisma.BedWhereInput {
  switch (target.kind) {
    case 'HOSTEL': return { room: { floor: { hostelId: target.id } } }
    case 'BLOCK': return { room: { floor: { blockId: target.id } } }
    case 'FLOOR': return { room: { floorId: target.id } }
    case 'ROOM': return { roomId: target.id }
    case 'BED': return { id: target.id }
  }
}

export function protectedCount(db: Db, target: Target) {
  return db.bed.count({ where: { ...bedScope(target), protections: { some: { releasedAt: null } } } })
}

export async function requireAcknowledgment(db: Db, target: Target, acknowledged?: boolean) {
  const count = await protectedCount(db, target)
  if (count && !acknowledged) throw conflict(count + ' protected bed(s) are affected. Review the restriction and explicitly acknowledge the impact.')
  return count
}

export function audit(db: Db, actor: Actor, action: string, target?: Target, detail?: Prisma.InputJsonValue) {
  return db.auditLog.create({ data: {
    actorId: actor.id, action, inventoryHostelId: target?.hostelId, targetType: target?.kind ?? 'INVENTORY',
    targetId: target?.id, detail,
  } })
}

export async function states(db: Db, kind: InventoryKind, ids: string[]) {
  if (!ids.length) return new Map<string, string>()
  const rows = await db.$queryRaw<Array<{ id: string; effective: string }>>`
    SELECT id, effective FROM "InventoryEffective" WHERE kind = ${kind} AND id IN (${Prisma.join(ids)})
  `
  return new Map(rows.map(row => [row.id, row.effective]))
}

export async function allowChildren(db: Db, kind: InventoryKind, id: string) {
  if ((await states(db, kind, [id])).get(id) === 'ARCHIVED') throw conflict('Restore the archived parent before adding inventory.')
}

export function checkLabels(labels: string[], expected: number) {
  if (labels.length !== expected || new Set(labels).size !== labels.length) {
    throw new ApiError(400, 'INVALID_BED_LABELS', 'Provide exactly one distinct label for each new bed.')
  }
}

export function defaultBedLabels(count: number, used: Iterable<string> = []) {
  const existing = new Set(used)
  const labels: string[] = []
  for (let index = 1; labels.length < count; index++) {
    const label = 'B' + index
    if (!existing.has(label)) labels.push(label)
  }
  return labels
}

export async function createItem(db: Db, actor: Actor, kind: InventoryKind, input: unknown) {
  let record: { id: string }
  let hostelId: string
  switch (kind) {
    case 'HOSTEL': {
      const { acknowledgeProtected: _, ...data } = parse(createSchemas.HOSTEL, input)
      const institute = await db.institute.findUnique({ where: { id: data.instituteId }, select: { isDemo: true } })
      if (!institute) throw missing()
      record = await db.hostel.create({ data: { ...data, isDemo: institute.isDemo } })
      hostelId = record.id
      break
    }
    case 'BLOCK': {
      const { acknowledgeProtected: _, ...data } = parse(createSchemas.BLOCK, input)
      hostelId = (await locate(db, 'HOSTEL', data.hostelId)).hostelId
      await allowChildren(db, 'HOSTEL', hostelId)
      record = await db.hostelBlock.create({ data })
      break
    }
    case 'FLOOR': {
      const { acknowledgeProtected: _, ...data } = parse(createSchemas.FLOOR, input)
      hostelId = (await locate(db, 'HOSTEL', data.hostelId)).hostelId
      const block = data.blockId ? await locate(db, 'BLOCK', data.blockId) : null
      if (block && block.hostelId !== hostelId) throw new ApiError(400, 'INVALID_PARENT', 'The block belongs to a different hostel.')
      await allowChildren(db, block ? 'BLOCK' : 'HOSTEL', block?.id ?? hostelId)
      record = await db.floor.create({ data })
      break
    }
    case 'ROOM': {
      const { acknowledgeProtected: _, bedLabels, ...data } = parse(createSchemas.ROOM, input)
      hostelId = (await locate(db, 'FLOOR', data.floorId)).hostelId
      await allowChildren(db, 'FLOOR', data.floorId)
      const labels = bedLabels ?? defaultBedLabels(data.capacity)
      checkLabels(labels, data.capacity)
      record = await db.room.create({ data: { ...data, beds: { create: labels.map(label => ({ label })) } } })
      break
    }
    case 'BED': {
      const { acknowledgeProtected: _, ...data } = parse(createSchemas.BED, input)
      hostelId = (await locate(db, 'ROOM', data.roomId)).hostelId
      await allowChildren(db, 'ROOM', data.roomId)
      if (data.status === 'RETIRED') throw conflict('Create a physical bed before retiring it.')
      const room = await db.room.findUniqueOrThrow({ where: { id: data.roomId }, select: { capacity: true } })
      if (room.capacity >= 32) throw conflict('Room capacity cannot exceed 32 beds.')
      record = await db.bed.create({ data })
      await db.room.update({ where: { id: data.roomId }, data: { capacity: { increment: 1 } } })
      break
    }
  }
  await audit(db, actor, 'INVENTORY_CREATED', { kind, id: record.id, hostelId })
  return record
}

export async function changeRoomCapacity(db: Db, id: string, desired: number, createLabels?: string[], retireIds?: string[]) {
  const room = await db.room.findUniqueOrThrow({ where: { id }, select: { capacity: true, beds: { select: { id: true, label: true, status: true, _count: { select: { protections: { where: { releasedAt: null } } } } } } } })
  const difference = desired - room.capacity
  if (difference > 0) {
    if (retireIds?.length) throw conflict('Retirement selections apply only when reducing capacity.')
    const taken = new Set(room.beds.map(bed => bed.label.toUpperCase()))
    const labels = createLabels ?? defaultBedLabels(difference, taken)
    checkLabels(labels, difference)
    if (labels.some(label => taken.has(label))) throw conflict('A new bed label is already in use in this room.')
    await db.bed.createMany({ data: labels.map(label => ({ roomId: id, label })) })
  } else if (difference < 0) {
    if (createLabels?.length) throw conflict('New labels apply only when increasing capacity.')
    const selected = room.beds.filter(bed => retireIds?.includes(bed.id) && bed.status !== 'RETIRED')
    if (selected.length !== -difference || new Set(retireIds).size !== -difference) throw conflict('Select exactly ' + -difference + ' current bed(s) to retire.')
    if (selected.some(bed => bed._count.protections)) throw conflict('A protected bed cannot be retired.')
    await db.bed.updateMany({ where: { id: { in: selected.map(bed => bed.id) } }, data: { status: 'RETIRED' } })
  } else if (createLabels?.length || retireIds?.length) {
    throw conflict('Bed labels and retirements require a capacity change.')
  }
}

export async function editItem(db: Db, actor: Actor, target: Target, input: unknown) {
  const { id, kind } = target
  const where = { id }
  let result: unknown
  let status: string | undefined
  let affected = 0
  async function check(next: string | undefined, acknowledge?: boolean) {
    status = next
    if (next && next !== 'ACTIVE' && next !== 'RETIRED') affected = await requireAcknowledgment(db, target, acknowledge)
  }
  switch (kind) {
    case 'HOSTEL': {
      const { acknowledgeProtected, ...data } = parse(editSchemas.HOSTEL, input)
      if (data.audience) await db.$queryRaw`SELECT id FROM "Hostel" WHERE id=${id} FOR UPDATE`
      const previous = await db.hostel.findUniqueOrThrow({ where, select: { audience: true } })
      if (data.audience && data.audience.toUpperCase() !== previous.audience.trim().toUpperCase()) {
        const now = new Date()
        const [bookings, admitted, phaseAllocations, eventAllocations] = await Promise.all([
          db.studentBooking.count({ where: { bed: { room: { floor: { hostelId: id } } }, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] } }),
          db.physicalAdmission.count({ where: { state: 'CHECKED_IN', booking: { bed: { room: { floor: { hostelId: id } } } } } }),
          db.phaseBedAllocation.count({ where: { active: true, bed: { room: { floor: { hostelId: id } } } } }),
          db.immersionBedAllocation.count({ where: { active: true, bed: { room: { floor: { hostelId: id } } } } }),
        ])
        if (bookings || admitted || phaseAllocations || eventAllocations) throw conflict('Hostel category cannot change while reservations, active holds, released inventory or physical occupancy depend on its current classification. Review and withdraw affected allocations before retrying.')
      }
      await check(data.status, acknowledgeProtected)
      result = await db.hostel.update({ where, data })
      if (data.audience && data.audience.toUpperCase() !== previous.audience.trim().toUpperCase()) {
        await audit(db, actor, 'HOSTEL_ACCOMMODATION_CATEGORY_CHANGED', target, { from: previous.audience, to: data.audience })
      }
      break
    }
    case 'BLOCK': {
      const { acknowledgeProtected, ...data } = parse(editSchemas.BLOCK, input)
      await check(data.status, acknowledgeProtected)
      result = await db.hostelBlock.update({ where, data })
      break
    }
    case 'FLOOR': {
      const { acknowledgeProtected, ...data } = parse(editSchemas.FLOOR, input)
      await check(data.status, acknowledgeProtected)
      result = await db.floor.update({ where, data })
      break
    }
    case 'ROOM': {
      const { bedLabels, retireBedIds, acknowledgeProtected, ...data } = parse(editSchemas.ROOM, input)
      await check(data.status, acknowledgeProtected)
      if (data.capacity !== undefined) await changeRoomCapacity(db, id, data.capacity, bedLabels, retireBedIds)
      else if (bedLabels?.length || retireBedIds?.length) throw conflict('Specify the new room capacity.')
      result = await db.room.update({ where, data })
      break
    }
    case 'BED': {
      const { acknowledgeProtected, ...data } = parse(editSchemas.BED, input)
      const previous = await db.bed.findUniqueOrThrow({ where, select: { status: true, room: { select: { id: true, capacity: true } } } })
      await check(data.status, acknowledgeProtected)
      if (data.status === 'RETIRED' && previous.status !== 'RETIRED') {
        if (await protectedCount(db, target)) throw conflict('A protected bed cannot be retired.')
        if (previous.room.capacity <= 1) throw conflict('Retain at least one physical bed or archive the room.')
        await db.room.update({ where: { id: previous.room.id }, data: { capacity: { decrement: 1 } } })
      } else if (data.status && data.status !== 'RETIRED' && previous.status === 'RETIRED') {
        if (previous.room.capacity >= 32) throw conflict('Room capacity cannot exceed 32 beds.')
        await db.room.update({ where: { id: previous.room.id }, data: { capacity: { increment: 1 } } })
      }
      result = await db.bed.update({ where, data })
      break
    }
  }
  await audit(db, actor, status === 'ARCHIVED' || status === 'RETIRED' ? 'INVENTORY_ARCHIVED' : 'INVENTORY_UPDATED', target, { status: status ?? null, affectedProtectedBeds: affected })
  return result
}
