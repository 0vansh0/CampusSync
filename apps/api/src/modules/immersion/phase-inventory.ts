import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { problem } from './model.js'
import { phaseIdSchema } from './phases.js'
import { businessNow } from './business-clock.js'

export const phaseInventoryInput = z.object({
  beds: z.array(z.object({ bedId: z.string().trim().min(1).max(80), pool: z.enum(['GENERAL','EMERGENCY_RESERVE','SPECIAL_ACCOMMODATION','STAFF_RESERVED','ADMIN_RESERVED']).default('GENERAL'), category: z.string().trim().min(1).max(80).optional() }).strict()).min(1).max(3000),
}).strict().superRefine((value, ctx) => {
  const ids = value.beds.map(bed => bed.bedId)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['beds'], message: 'Bed identifiers must be unique in a release request.' })
})

export async function phaseInventoryPreview(db: PrismaClient | Prisma.TransactionClient, phaseId: string, raw: unknown, options: { ignoreBookingIds?: string[] } = {}) {
  const input = phaseInventoryInput.parse(raw)
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, select: { id: true, eventId: true, accommodationStart: true, accommodationEnd: true } })
  if (!phase) throw problem('Phase not found.', 404)
  const startsAtUtc = phase.accommodationStart.toISOString()
  const endsAtUtc = phase.accommodationEnd.toISOString()
  const now = businessNow().toISOString()
  const ids = input.beds.map(bed => bed.bedId)
  const requested = new Map(input.beds.map(bed => [bed.bedId, bed]))
  const ignoredBookings = options.ignoreBookingIds?.length ? Prisma.sql`AND sb.id NOT IN (${Prisma.join(options.ignoreBookingIds)})` : Prisma.empty
  const rows = await db.$queryRaw<Array<{ bedId: string; category: string; conflict: string | null }>>`
    SELECT b.id AS "bedId",h.audience AS category,
      CASE
        WHEN h.status <> 'ACTIVE' OR f.status <> 'ACTIVE' OR r.status <> 'ACTIVE' OR b.status <> 'ACTIVE'
          OR coalesce(hb.status::text,'ACTIVE') <> 'ACTIVE' THEN 'Bed or ancestor is not operational'
        WHEN EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."cancelledAt" IS NULL AND m."startsAt" < (${endsAtUtc}::timestamptz AT TIME ZONE 'UTC')
          AND (m."endsAt" IS NULL OR m."endsAt" > (${startsAtUtc}::timestamptz AT TIME ZONE 'UTC'))
          AND ((m.kind='HOSTEL' AND m."targetId"=h.id) OR (m.kind='BLOCK' AND m."targetId"=hb.id)
            OR (m.kind='FLOOR' AND m."targetId"=f.id) OR (m.kind='ROOM' AND m."targetId"=r.id) OR (m.kind='BED' AND m."targetId"=b.id)))
          THEN 'Scheduled restriction overlaps this phase'
        WHEN EXISTS (SELECT 1 FROM "InventoryProtection" p WHERE p."bedId"=b.id AND p."releasedAt" IS NULL) THEN 'Bed has protected occupancy'
        WHEN EXISTS (SELECT 1 FROM "BedReservation" br WHERE br."bedId"=b.id AND br."cancelledAt" IS NULL
          AND br."startsAt" < (${endsAtUtc}::timestamptz AT TIME ZONE 'UTC') AND br."endsAt" > (${startsAtUtc}::timestamptz AT TIME ZONE 'UTC')) THEN 'Administrative reservation overlaps this phase'
        WHEN EXISTS (SELECT 1 FROM "StudentBooking" sb WHERE sb."bedId"=b.id AND sb.status IN ('HOLD','CONFIRMED')
          AND sb."startsAt" < (${endsAtUtc}::timestamptz AT TIME ZONE 'UTC') AND sb."endsAt" > (${startsAtUtc}::timestamptz AT TIME ZONE 'UTC')
          ${ignoredBookings}
          AND (sb.status='CONFIRMED' OR sb."holdExpiresAt" > ${now}::timestamptz)) THEN 'Student reservation overlaps this phase'
        WHEN EXISTS (SELECT 1 FROM "ImmersionBedAllocation" a WHERE a."bedId"=b.id AND a.active
          AND (a."eventId" <> ${phase.eventId} OR ${phaseId} <> ('legacy-phase-' || a."eventId"))
          AND a."startsAt" < (${endsAtUtc}::timestamptz AT TIME ZONE 'UTC') AND a."endsAt" > (${startsAtUtc}::timestamptz AT TIME ZONE 'UTC'))
          THEN 'Another immersion release overlaps this phase'
        WHEN EXISTS (SELECT 1 FROM "PhaseBedAllocation" a JOIN "ImmersionPhase" p ON p.id=a."phaseId" WHERE a."bedId"=b.id AND a.active
          AND p.id <> ${phaseId} AND a."startsAt" < ${phase.accommodationEnd} AND a."endsAt" > ${phase.accommodationStart})
          THEN 'Another phase release overlaps this phase'
        ELSE NULL
      END AS conflict
    FROM "Bed" b JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId"
    JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
    WHERE b.id IN (${Prisma.join(ids)})
  `
  const found = new Map(rows.map(row => [row.bedId, row]))
  const records = ids.map(bedId => {
    const row = found.get(bedId)
    const selected = requested.get(bedId)!
    const selectedCategory = selected.category?.trim().toUpperCase()
    const actualCategory = row?.category?.trim().toUpperCase()
    const categoryConflict = !actualCategory || !['MEN', 'WOMEN'].includes(actualCategory)
      ? 'Hostel has no verified accommodation category.'
      : selectedCategory && selectedCategory !== actualCategory
        ? 'Bed belongs to a hostel with an incompatible accommodation category.'
        : null
    return { bedId, pool: selected.pool, category: selected.category ?? row?.category ?? null,
      valid: !!row && !row.conflict && !categoryConflict, conflict: !row ? 'Bed not found.' : categoryConflict ?? row.conflict }
  })
  return { phaseId, interval: '[start, end)', startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd,
    selected: records.length, valid: records.filter(record => record.valid).length,
    beds: records, conflicts: records.filter(record => !record.valid) }
}

export async function releasePhaseInventory(db: Db, actorId: string, phaseId: string, raw: unknown) {
  const input = phaseInventoryInput.parse(raw)
  const preview = await phaseInventoryPreview(db, phaseId, raw)
  if (preview.conflicts.length) throw problem(`Resolve ${preview.conflicts.length} inventory conflicts before confirming the release.`, 409)
  const phase = await db.immersionPhase.findUniqueOrThrow({ where: { id: phaseId } })
  if (phase.status === 'CANCELLED' || phase.status === 'ARCHIVED' || phase.status === 'COMPLETED') throw problem('Inventory cannot be released to a closed phase.', 409)
  const categories = new Map(preview.beds.map(row => [row.bedId, row.category]))
  for (const bedId of input.beds.map(bed => bed.bedId).sort()) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bedId}, 5183))`
  }
  // Revalidate after acquiring per-bed transaction locks so concurrent release requests serialize.
  const lockedPreview = await phaseInventoryPreview(db, phaseId, raw)
  if (lockedPreview.conflicts.length) throw problem(`Resolve ${lockedPreview.conflicts.length} inventory conflicts before confirming the release.`, 409)
  let saved = 0
  for (const bed of input.beds) {
    const existing = await db.phaseBedAllocation.findUnique({ where: { phaseId_bedId: { phaseId, bedId: bed.bedId } } })
    if (existing?.active) {
      if (existing.pool !== bed.pool || existing.category !== (bed.category ?? categories.get(bed.bedId))) {
        throw problem('This phase already has a different allocation for one or more beds. Remove it before changing the pool.', 409)
      }
      continue
    }
    await db.phaseBedAllocation.upsert({
      where: { phaseId_bedId: { phaseId, bedId: bed.bedId } },
      create: { phaseId, bedId: bed.bedId, pool: bed.pool, category: bed.category ?? categories.get(bed.bedId) ?? 'UNSPECIFIED', startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd },
      update: { active: true, pool: bed.pool, category: bed.category ?? categories.get(bed.bedId) ?? 'UNSPECIFIED', startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd },
    })
    saved++
  }
  await db.auditLog.create({ data: { actorId, immersionId: phase.eventId, targetType: 'IMMERSION_PHASE', targetId: phaseId,
    action: 'PHASE_INVENTORY_RELEASED', detail: { selected: input.beds.length, inserted: saved } } })
  return { phaseId, selected: input.beds.length, inserted: saved, interval: '[start, end)' }
}

export const phaseInventoryPhaseId = phaseIdSchema
