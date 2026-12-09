import type { Actor, Db } from './core.js'
import { audit, conflict, locate, missing, requireAcknowledgment } from './core.js'
import { ApiError } from '../../middleware/errors.js'
import { maintenanceInput, parse } from './validation.js'

export async function schedule(db: Db, actor: Actor, input: unknown) {
  const { kind, targetId, state, reason, startsAt, endsAt, acknowledgeProtected } = parse(maintenanceInput, input)
  const target = await locate(db, kind, targetId)
  const start = new Date(startsAt)
  const end = endsAt ? new Date(endsAt) : null
  if (end && end <= new Date()) throw new ApiError(400, 'PAST_MAINTENANCE', 'The end must be in the future.')
  const existing = await db.maintenance.findFirst({ where: {
    kind, targetId, cancelledAt: null, ...(end ? { startsAt: { lt: end } } : {}),
    OR: [{ endsAt: null }, { endsAt: { gt: start } }],
  }, select: { id: true } })
  if (existing) throw conflict('This restriction overlaps an existing period on the same record.')
  const affected = await requireAcknowledgment(db, target, acknowledgeProtected)
  const restriction = await db.maintenance.create({ data: {
    kind, targetId, state, reason, startsAt: start, endsAt: end, hostelId: target.hostelId,
    blockId: kind === 'BLOCK' ? targetId : undefined, floorId: kind === 'FLOOR' ? targetId : undefined,
    roomId: kind === 'ROOM' ? targetId : undefined, bedId: kind === 'BED' ? targetId : undefined,
  } })
  await audit(db, actor, 'INVENTORY_RESTRICTION_SCHEDULED', target, { maintenanceId: restriction.id, state, affectedProtectedBeds: affected })
  return restriction
}

export async function cancel(db: Db, actor: Actor, id: string) {
  const record = await db.maintenance.findUnique({ where: { id } })
  if (!record) throw missing()
  if (record.cancelledAt) return record
  const result = await db.maintenance.update({ where: { id }, data: { cancelledAt: new Date() } })
  await audit(db, actor, 'INVENTORY_RESTRICTION_CANCELLED', { kind: record.kind, id: record.targetId, hostelId: record.hostelId }, { maintenanceId: id })
  return result
}
