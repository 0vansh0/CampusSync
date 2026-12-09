import { createHash, randomUUID } from 'node:crypto'
import { Prisma, type OperationKind } from '@prisma/client'
import { z } from 'zod'
import { ApiError } from '../../middleware/errors.js'
import { audit, conflict, defaultBedLabels, type Actor, type Db } from './core.js'
import { bedLabel, capacity, code, id, label, parse, roomNumber, statuses } from './validation.js'

const maxRows = 500
const activeStates = z.enum(statuses)
const optionalCode = z.union([code, z.literal('')]).default('')
const rowSchema = z.object({
  line: z.number().int().min(1).max(1000000),
  hostelCode: code, hostelName: z.string().trim().min(1).max(140), blockCode: optionalCode,
  floorLabel: label, level: z.number().int().min(-20).max(200).optional(),
  roomNumber, capacity: z.union([z.number(), z.string().trim().regex(/^\d+$/)]).pipe(z.coerce.number()).pipe(capacity), roomType: label,
  status: activeStates, bedLabels: z.array(bedLabel).min(1).max(32).optional(),
}).strict()
const modeSchema = z.enum(['CREATE', 'SKIP', 'UPDATE'])
const importSchema = z.object({
  instituteId: id, mode: modeSchema, rows: z.array(z.unknown()).min(1).max(maxRows),
}).strict()
const generationSchema = z.object({
  hostelId: id,
  floors: z.array(z.object({
    blockId: id.nullable(), label, level: z.number().int().min(-20).max(200),
    prefix: z.string().trim().max(20), suffix: z.string().trim().max(20),
    start: z.number().int().min(0).max(999999), digits: z.number().int().min(1).max(6),
    count: z.number().int().min(1).max(maxRows),
    capacities: z.array(capacity).min(1).max(32),
    bedLabels: z.array(bedLabel).min(1).max(32).optional(),
  }).strict()).min(1).max(50),
}).strict().refine(value => value.floors.reduce((sum, floor) => sum + floor.count, 0) <= maxRows, 'Generate at most 500 rooms per operation')
export const confirmSchema = z.object({
  input: z.unknown(), key: z.string().uuid(), token: z.string().regex(/^[a-f0-9]{64}$/),
}).strict()

type Row = z.output<typeof rowSchema>
type Issue = { line: number; message: string }
type HostelPlan = { id?: string; code: string; name: string; isDemo: boolean }
type BlockPlan = { id?: string; hostel: HostelPlan; code: string }
type FloorPlan = { id?: string; hostel: HostelPlan; block?: BlockPlan; label: string; level: number }
type RoomPlan = { action: 'CREATE' | 'SKIP' | 'UPDATE'; floor: FloorPlan; row: Row; id?: string; labels: string[]; version?: string }
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const composite = (...parts: string[]) => JSON.stringify(parts)
const lower = (value: string) => value.toLowerCase()
const generatedRoom = (pattern: z.output<typeof generationSchema>['floors'][number], offset: number) =>
  pattern.prefix + String(pattern.start + offset).padStart(pattern.digits, '0') + pattern.suffix

async function inputFor(db: Db, kind: OperationKind, input: unknown) {
  if (kind === 'IMPORT') {
    const data = parse(importSchema, input)
    return { ...data, hostelId: undefined }
  }
  const data = parse(generationSchema, input)
  const hostel = await db.hostel.findUnique({ where: { id: data.hostelId }, select: { id: true, code: true, name: true, instituteId: true, status: true } })
  if (!hostel) throw new ApiError(404, 'INVENTORY_NOT_FOUND', 'Hostel not found.')
  const blocks = await db.hostelBlock.findMany({ where: { hostelId: hostel.id, id: { in: data.floors.flatMap(floor => floor.blockId ? [floor.blockId] : []) } } })
  const byId = new Map(blocks.map(block => [block.id, block]))
  const rows: unknown[] = []
  for (const floor of data.floors) {
    const block = floor.blockId ? byId.get(floor.blockId) : undefined
    if (floor.blockId && !block) throw new ApiError(400, 'INVALID_PARENT', 'A selected block belongs to a different hostel or no longer exists.')
    for (let index = 0; index < floor.count; index++) {
      rows.push({
        line: rows.length + 1, hostelCode: hostel.code, hostelName: hostel.name, blockCode: block?.code ?? '',
        floorLabel: floor.label, level: floor.level, roomNumber: generatedRoom(floor, index),
        capacity: floor.capacities[index % floor.capacities.length], roomType: 'Standard', status: 'ACTIVE',
        bedLabels: floor.bedLabels?.slice(0, floor.capacities[index % floor.capacities.length]),
      })
    }
  }
  if (hostel.status === 'ARCHIVED') throw conflict('Restore the hostel before generating rooms.')
  return { rows, mode: 'CREATE' as const, instituteId: hostel.instituteId, hostelId: hostel.id }
}

async function plan(db: Db, kind: OperationKind, raw: unknown) {
  const input = await inputFor(db, kind, raw)
  const { instituteId, mode, hostelId } = input
  const institute = await db.institute.findUnique({ where: { id: instituteId }, select: { isDemo: true } })
  if (!institute) throw new ApiError(404, 'INVENTORY_NOT_FOUND', 'Institute not found.')
  const issues: Issue[] = []
  const rows: Row[] = []
  input.rows.forEach((raw, index) => {
    const parsed = rowSchema.safeParse(raw)
    if (parsed.success) rows.push(parsed.data)
    else issues.push({
      line: typeof raw === 'object' && raw && 'line' in raw && typeof raw.line === 'number' ? raw.line : index + 1,
      message: parsed.error.issues.map(issue => issue.path.join('.') + ': ' + issue.message).join('; '),
    })
  })
  const hostels = await db.hostel.findMany({
    where: { instituteId, OR: [{ code: { in: rows.map(row => row.hostelCode) } }, { name: { in: rows.map(row => row.hostelName) } }] },
    select: { id: true, code: true, name: true, isDemo: true, status: true },
  })
  const hostelIds = hostels.map(hostel => hostel.id)
  const blocks = await db.hostelBlock.findMany({ where: { hostelId: { in: hostelIds } }, select: { id: true, hostelId: true, code: true, name: true, status: true } })
  const floors = await db.floor.findMany({ where: { hostelId: { in: hostelIds } }, select: { id: true, hostelId: true, blockId: true, label: true, level: true, status: true } })
  const floorKeys = new Map(floors.map(floor => [composite(floor.hostelId, floor.blockId ?? '', lower(floor.label)), floor]))
  const hostByCode = new Map(hostels.map(hostel => [hostel.code, hostel]))
  const hostByName = new Map(hostels.map(hostel => [hostel.name, hostel.code]))
  const blockByCode = new Map(blocks.map(block => [composite(block.hostelId, block.code), block]))
  const blockByName = new Map(blocks.map(block => [composite(block.hostelId, block.name), block.code]))
  const roomKeys = new Map<string, Awaited<ReturnType<typeof existingRooms>>[number]>()
  const floorRoomNames = new Map<string, Set<string>>()
  for (const row of rows) {
    const host = hostByCode.get(row.hostelCode)
    const block = host && row.blockCode ? blockByCode.get(composite(host.id, row.blockCode)) : undefined
    if (!host || (row.blockCode && !block)) continue
    const floor = floorKeys.get(composite(host.id, block?.id ?? '', lower(row.floorLabel)))
    if (!floor) continue
    const names = floorRoomNames.get(floor.id) ?? new Set<string>()
    names.add(row.roomNumber)
    floorRoomNames.set(floor.id, names)
  }
  for (const room of await existingRooms(db, floorRoomNames)) roomKeys.set(composite(room.floorId, lower(room.number)), room)

  const createdHostels = new Map<string, HostelPlan>()
  const createdBlocks = new Map<string, BlockPlan>()
  const createdFloors = new Map<string, FloorPlan>()
  const createdNames = new Map<string, string>()
  const levels = new Map<string, Set<number>>()
  for (const floor of floors) {
    const host = hostels.find(hostel => hostel.id === floor.hostelId)!
    const block = blocks.find(block => block.id === floor.blockId)
    const key = composite(host.code, block?.code ?? '')
    const used = levels.get(key) ?? new Set<number>()
    used.add(floor.level)
    levels.set(key, used)
  }

  const rooms: RoomPlan[] = []
  const seen = new Map<string, number>()
  for (const row of rows) {
    const fail = (message: string) => issues.push({ line: row.line, message })
    const rowKey = composite(row.hostelCode, row.blockCode, lower(row.floorLabel), lower(row.roomNumber))
    const earlier = seen.get(rowKey)
    if (earlier !== undefined) { fail('Duplicate room in file or configuration (first appears on row ' + earlier + ').'); continue }
    seen.set(rowKey, row.line)
    const labels = row.bedLabels ?? defaultBedLabels(row.capacity)
    if (labels.length !== row.capacity || new Set(labels).size !== labels.length) {
      fail('Bed labels must be unique and match the room capacity.'); continue
    }

    const savedHostel = hostByCode.get(row.hostelCode)
    const matchingName = hostByName.get(row.hostelName) ?? createdNames.get(row.hostelName)
    if ((savedHostel && savedHostel.name !== row.hostelName) || (matchingName && matchingName !== row.hostelCode)) {
      fail('Hostel code and name refer to different records.'); continue
    }
    if (savedHostel?.status === 'ARCHIVED') { fail('Hostel is archived.'); continue }
    let hostel = savedHostel ?? createdHostels.get(row.hostelCode)
    if (!hostel) {
      hostel = { code: row.hostelCode, name: row.hostelName, isDemo: institute.isDemo }
      createdHostels.set(row.hostelCode, hostel)
      createdNames.set(row.hostelName, row.hostelCode)
    }
    if (hostel.name !== row.hostelName) { fail('Conflicting hostel name for the same code.'); continue }
    const blockKey = composite(row.hostelCode, row.blockCode)
    const savedBlock = hostel.id && row.blockCode ? blockByCode.get(composite(hostel.id, row.blockCode)) : undefined
    if (savedBlock?.status === 'ARCHIVED') { fail('Block is archived.'); continue }
    let block: BlockPlan | undefined = row.blockCode ? { hostel, code: row.blockCode, id: savedBlock?.id } : undefined
    if (block && !block.id) {
      if (hostel.id && blockByName.has(composite(hostel.id, row.blockCode))) { fail('Block code conflicts with an existing block name.'); continue }
      block = createdBlocks.get(blockKey) ?? block
      createdBlocks.set(blockKey, block)
    }

    const floorKey = composite(row.hostelCode, row.blockCode, lower(row.floorLabel))
    const savedFloor = hostel.id ? floorKeys.get(composite(hostel.id, block?.id ?? '', lower(row.floorLabel))) : undefined
    const actualFloor = block && !block.id ? undefined : savedFloor
    if (actualFloor?.status === 'ARCHIVED') { fail('Floor is archived.'); continue }
    let floor = actualFloor ? { ...actualFloor, hostel, block } : createdFloors.get(floorKey)
    if (floor && row.level !== undefined && floor.level !== row.level) { fail('Floor level conflicts with the existing or planned floor.'); continue }
    if (!floor) {
      const used = levels.get(blockKey) ?? new Set<number>()
      let level = row.level ?? 0
      if (row.level === undefined) while (used.has(level)) level++
      if (used.has(level) || level > 200) { fail('Floor level is already used in this location or exceeds the supported range.'); continue }
      used.add(level)
      levels.set(blockKey, used)
      floor = { hostel, block, label: row.floorLabel, level }
      createdFloors.set(floorKey, floor)
    }
    const existing = floor.id ? roomKeys.get(composite(floor.id, lower(row.roomNumber))) : undefined
    if (existing && mode === 'CREATE') {
      const duplicateBeds = existing.beds.filter(bed => labels.includes(bed.label.toUpperCase())).map(bed => bed.label)
      fail('Room already exists.' + (duplicateBeds.length ? ' Existing bed labels: ' + duplicateBeds.join(', ') + '.' : ''))
      continue
    }
    if (existing && mode === 'UPDATE') {
      if (existing.capacity !== row.capacity) { fail('Existing capacity differs. Change capacity explicitly in room management.'); continue }
      if (row.bedLabels) { fail('Existing bed labels cannot be changed by import.'); continue }
      if (row.status !== 'ACTIVE' && row.status !== existing.status && existing.beds.some(bed => bed.protections.length)) {
        fail('Protected beds prevent this status change through import.'); continue
      }
    }
    rooms.push({ action: !existing ? 'CREATE' : mode === 'SKIP' ? 'SKIP' : 'UPDATE', floor, row, id: existing?.id, labels, version: existing?.updatedAt.toISOString() })
  }

  const summary = {
    rooms: rooms.filter(room => room.action === 'CREATE').length,
    beds: rooms.reduce((sum, room) => sum + (room.action === 'CREATE' ? room.labels.length : 0), 0),
    updated: rooms.filter(room => room.action === 'UPDATE').length,
    skipped: rooms.filter(room => room.action === 'SKIP').length,
  }
  if (summary.beds > 8000) issues.push({ line: 0, message: 'Limit each operation to 8,000 new beds.' })
  return { instituteId, hostelId, rooms, summary, issues, token: hash({ rooms, issues, mode, instituteId }) }
}

function existingRooms(db: Db, rooms: Map<string, Set<string>>) {
  if (!rooms.size) return Promise.resolve([])
  const filters = Array.from(rooms, ([floorId, numbers]) =>
    Prisma.sql`("floorId" = ${floorId} AND lower(number) IN (${Prisma.join(Array.from(numbers, lower))}))`)
  return db.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Room" WHERE ${Prisma.join(filters, ' OR ')}`
    .then(ids => db.room.findMany({ where: { id: { in: ids.map(room => room.id) } }, select: {
      id: true, number: true, floorId: true, capacity: true, status: true, updatedAt: true,
      beds: { select: { label: true, protections: { where: { releasedAt: null }, select: { id: true }, take: 1 } } },
    } }))
}

export async function preview(db: Db, kind: OperationKind, input: unknown) {
  const prepared = await plan(db, kind, input)
  return {
    token: prepared.token, issues: prepared.issues, summary: prepared.summary,
    rows: prepared.rooms.map(({ row, action, labels }) => ({
      line: row.line, hostel: row.hostelName, block: row.blockCode, floor: row.floorLabel, number: row.roomNumber,
      capacity: row.capacity, labels: action === 'CREATE' ? labels : [], action,
    })),
  }
}

export type Progress = { phase: 'QUEUED' | 'VALIDATING' | 'WRITING' | 'COMMITTED' | 'FAILED'; stagedBeds?: number; totalBeds?: number }

export async function execute(db: Db, actor: Actor, kind: OperationKind, payload: unknown, progress: (progress: Progress) => void) {
  const { input, key, token } = parse(confirmSchema, payload)
  const inputHash = hash({ input, token })
  const previous = await db.inventoryOperation.findUnique({ where: { actorId_kind_key: { actorId: actor.id, kind, key } } })
  if (previous) {
    if (previous.inputHash !== inputHash) throw conflict('This operation key was used for a different request.')
    return { id: previous.id, summary: previous.summary, replayed: true }
  }
  progress({ phase: 'VALIDATING' })
  const prepared = await plan(db, kind, input)
  if (prepared.issues.length || prepared.token !== token) throw conflict('Inventory or validation results changed. Preview the operation again.')
  const newHostels: Prisma.HostelCreateManyInput[] = []
  const newBlocks: Prisma.HostelBlockCreateManyInput[] = []
  const newFloors: Prisma.FloorCreateManyInput[] = []
  const newRooms: Prisma.RoomCreateManyInput[] = []
  const newBeds: Prisma.BedCreateManyInput[] = []
  const affectedHostels = new Set<string>()
  progress({ phase: 'WRITING', stagedBeds: 0, totalBeds: prepared.summary.beds })
  for (const item of prepared.rooms) {
    if (item.action === 'SKIP') continue
    const { floor, row } = item
    const { hostel, block } = floor
    if (!hostel.id) {
      hostel.id = randomUUID()
      newHostels.push({ id: hostel.id, code: hostel.code, name: hostel.name, instituteId: prepared.instituteId, isDemo: hostel.isDemo, audience: 'Unspecified' })
    }
    affectedHostels.add(hostel.id)
    if (item.action === 'UPDATE') {
      await db.room.update({ where: { id: item.id }, data: { type: row.roomType, status: row.status } })
      continue
    }
    if (block && !block.id) {
      block.id = randomUUID()
      newBlocks.push({ id: block.id, hostelId: hostel.id, code: block.code, name: block.code })
    }
    if (!floor.id) {
      floor.id = randomUUID()
      newFloors.push({ id: floor.id, hostelId: hostel.id, blockId: block?.id, label: floor.label, level: floor.level })
    }
    const roomId = randomUUID()
    newRooms.push({ id: roomId, floorId: floor.id, number: row.roomNumber, capacity: row.capacity, type: row.roomType, status: row.status })
    newBeds.push(...item.labels.map(label => ({ roomId, label })))
  }
  if (newHostels.length) await db.hostel.createMany({ data: newHostels })
  if (newBlocks.length) await db.hostelBlock.createMany({ data: newBlocks })
  if (newFloors.length) await db.floor.createMany({ data: newFloors })
  if (newRooms.length) await db.room.createMany({ data: newRooms })
  for (let offset = 0; offset < newBeds.length; offset += 1000) {
    const batch = newBeds.slice(offset, offset + 1000)
    await db.bed.createMany({ data: batch })
    progress({ phase: 'WRITING', stagedBeds: offset + batch.length, totalBeds: newBeds.length })
  }
  const operation = await db.inventoryOperation.create({ data: { actorId: actor.id, kind, key, inputHash, summary: prepared.summary, hostelId: prepared.hostelId } })
  const action = kind === 'IMPORT' ? 'INVENTORY_IMPORTED' : 'INVENTORY_GENERATED'
  const detail = { operationId: operation.id, ...prepared.summary }
  if (!affectedHostels.size) await audit(db, actor, action, undefined, detail)
  for (const hostelId of affectedHostels) await audit(db, actor, action, { kind: 'HOSTEL', id: hostelId, hostelId }, detail)
  return { id: operation.id, summary: prepared.summary, replayed: false }
}
