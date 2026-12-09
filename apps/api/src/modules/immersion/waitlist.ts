import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import type { Db } from '../inventory/core.js'
import { problem } from './model.js'
import { phaseInventoryPreview } from './phase-inventory.js'
import { businessNow } from './business-clock.js'
import { category } from './release.js'
import { assertBedAccommodationCategory, requireAccommodationCategory } from './accommodation-eligibility.js'

type Preferences = { hostelId?: string; blockId?: string; floorId?: string; roomId?: string; roomCapacities?: number[]; allowAlternatives: boolean }

function readPreferences(raw: Prisma.JsonValue | null): Preferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { allowAlternatives: true }
  const value = raw as Record<string, unknown>
  return {
    ...(typeof value.hostelId === 'string' ? { hostelId: value.hostelId } : {}),
    ...(typeof value.blockId === 'string' ? { blockId: value.blockId } : {}),
    ...(typeof value.floorId === 'string' ? { floorId: value.floorId } : {}),
    ...(typeof value.roomId === 'string' ? { roomId: value.roomId } : {}),
    ...(Array.isArray(value.roomCapacities) ? { roomCapacities: value.roomCapacities.filter((item): item is number => Number.isInteger(item)) } : {}),
    allowAlternatives: value.allowAlternatives === true,
  }
}

async function availableBeds(db: Db, phaseId: string, entry: { id: string; category: string; preferences: Prisma.JsonValue | null }, now: Date) {
  const pref = readPreferences(entry.preferences)
  const previousOffers = await db.waitlistOffer.findMany({ where: { entryId: entry.id, status: { in: ['DECLINED','EXPIRED'] } }, select: { bedId: true } })
  const excludedBeds = previousOffers.map(offer => offer.bedId)
  const find = async (match: boolean) => db.$queryRaw<Array<{ bedId: string }>>`
    SELECT a."bedId"
    FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
    JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
    WHERE a."phaseId"=${phaseId} AND a.active AND a.pool='GENERAL' AND a.category=${entry.category} AND b.status='ACTIVE'
      AND (${!match || !pref.hostelId ? Prisma.sql`true` : Prisma.sql`h.id=${pref.hostelId}`})
      AND (${!match || !pref.blockId ? Prisma.sql`true` : Prisma.sql`f."blockId"=${pref.blockId}`})
      AND (${!match || !pref.floorId ? Prisma.sql`true` : Prisma.sql`f.id=${pref.floorId}`})
      AND (${!match || !pref.roomId ? Prisma.sql`true` : Prisma.sql`r.id=${pref.roomId}`})
      AND (${!match || !pref.roomCapacities?.length ? Prisma.sql`true` : Prisma.sql`r.capacity IN (${Prisma.join(pref.roomCapacities)})`})
      AND (${excludedBeds.length ? Prisma.sql`a."bedId" NOT IN (${Prisma.join(excludedBeds)})` : Prisma.sql`true`})
      AND NOT EXISTS (SELECT 1 FROM "StudentBooking" sb WHERE sb."bedId"=a."bedId" AND sb.status IN ('HOLD','CONFIRMED')
        AND sb."startsAt" < a."endsAt" AND sb."endsAt" > a."startsAt" AND (sb.status='CONFIRMED' OR sb."holdExpiresAt">${now}))
    ORDER BY a."createdAt", h.name, r.number, b.label LIMIT 300
  `
  let candidates = await find(true)
  if (!candidates.length && pref.allowAlternatives) candidates = await find(false)
  for (let offset = 0; offset < candidates.length; offset += 3000) {
    const chunk = candidates.slice(offset, offset + 3000)
    if (!chunk.length) continue
    const preview = await phaseInventoryPreview(db, phaseId, { beds: chunk.map(({ bedId }) => ({ bedId, pool: 'GENERAL', category: entry.category })) })
    const valid = new Set(preview.beds.filter(bed => bed.valid).map(bed => bed.bedId))
    const bedId = chunk.find(row => valid.has(row.bedId))?.bedId
    if (bedId) return bedId
  }
  return null
}

/** Runs inside the same serialized inventory transaction as the release/cancel/expiry event. */
export async function offerNextPhaseWaitlist(db: Db, phaseId: string, now = businessNow()) {
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, include: { event: { select: { id: true, status: true } } } })
  if (!phase || !phase.bookingOpen || !phase.bookingClose || now < phase.bookingOpen || now >= phase.bookingClose
    || ['DRAFT','CANCELLED','ARCHIVED','COMPLETED'].includes(phase.status) || ['DRAFT','CANCELLED','ARCHIVED','COMPLETED'].includes(phase.event.status)) return null

  const eventPolicy = await db.bookingPolicy.findUnique({ where: { eventId: phase.eventId }, select: { settings: true } })
  const settings = eventPolicy?.settings && typeof eventPolicy.settings === 'object' && !Array.isArray(eventPolicy.settings)
    ? eventPolicy.settings as Record<string, unknown> : {}
  if (settings.waitlist !== true) return null
  const durationMinutes = typeof settings.waitlistOfferMinutes === 'number' && Number.isInteger(settings.waitlistOfferMinutes)
    ? Math.min(1440, Math.max(5, settings.waitlistOfferMinutes)) : 30
  const entries = await db.bookingWaitlistEntry.findMany({ where: { phaseId, removedAt: null, status: 'WAITING' }, orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }], take: 100,
    include: { student: { select: { id: true, userId: true, verification: true, academicStatus: true, accommodationCategory: true,
      phaseEligibility: { where: { phaseId }, select: { state: true } }, phaseRegistrations: { where: { phaseId }, select: { attendance: true, accommodation: true } } } } } })

  for (const entry of entries) {
    const queueCategory = requireAccommodationCategory(entry.category)
    if (entry.student.accommodationCategory.trim().toUpperCase() !== queueCategory) {
      const updated = await db.bookingWaitlistEntry.update({ where: { id: entry.id }, data: { status: 'INELIGIBLE' } })
      await db.waitlistEntryHistory.create({ data: { entryId: entry.id, from: entry.status, to: updated.status, reason: 'Student accommodation category changed or no longer matches this queue.' } })
      continue
    }
    const eligibility = entry.student.phaseEligibility[0]?.state
    const registration = entry.student.phaseRegistrations[0]
    if (entry.student.verification !== 'VERIFIED' || entry.student.academicStatus !== 'ACTIVE'
      || !['ELIGIBLE','MANUALLY_APPROVED'].includes(eligibility ?? '') || registration?.attendance !== 'ATTENDING' || !registration.accommodation) {
      const updated = await db.bookingWaitlistEntry.update({ where: { id: entry.id }, data: { status: 'INELIGIBLE' } })
      await db.waitlistEntryHistory.create({ data: { entryId: entry.id, from: entry.status, to: updated.status, reason: 'Eligibility or attendance requirements no longer pass at offer time.' } })
      continue
    }
    const activeBooking = await db.studentBooking.count({ where: { studentId: entry.studentId, startsAt: { lt: phase.accommodationEnd }, endsAt: { gt: phase.accommodationStart }, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: now } }] } })
    if (activeBooking) {
      const updated = await db.bookingWaitlistEntry.update({ where: { id: entry.id }, data: { status: 'ALLOCATED' } })
      await db.waitlistEntryHistory.create({ data: { entryId: entry.id, from: entry.status, to: updated.status, reason: 'Student already has an active reservation.' } })
      continue
    }
    const bedId = await availableBeds(db, phaseId, entry, now)
    if (!bedId) continue
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bedId}, 5183))`
    const checked = await phaseInventoryPreview(db, phaseId, { beds: [{ bedId, pool: 'GENERAL', category: entry.category }] })
    if (!checked.beds[0]?.valid) continue
    await assertBedAccommodationCategory(db, bedId, queueCategory)
    const expiresAt = new Date(Math.min(now.getTime() + durationMinutes * 60_000, phase.bookingClose.getTime()))
    if (expiresAt <= now) return null
    const booking = await db.studentBooking.create({ data: { eventId: phase.eventId, phaseId, studentId: entry.studentId, bedId,
      startsAt: phase.accommodationStart, endsAt: phase.accommodationEnd, holdExpiresAt: expiresAt, idempotencyKey: randomUUID() } })
    const offer = await db.waitlistOffer.create({ data: { entryId: entry.id, phaseId, bedId, bookingId: booking.id, expiresAt } })
    const updated = await db.bookingWaitlistEntry.update({ where: { id: entry.id }, data: { status: 'OFFER_PENDING' } })
    await db.waitlistEntryHistory.create({ data: { entryId: entry.id, from: entry.status, to: updated.status, reason: 'Compatible general inventory became available.' } })
    await db.studentBookingHistory.create({ data: { bookingId: booking.id, to: 'HOLD', reason: 'Temporary canonical reservation hold for a waitlist offer.' } })
    await db.scheduledJob.create({ data: { eventId: phase.eventId, key: 'waitlist-offer:' + offer.id, runAt: expiresAt, payload: { kind: 'waitlist-offer-expire', offerId: offer.id } } })
    if (expiresAt.getTime() - now.getTime() > 5 * 60_000) await db.scheduledJob.create({ data: { eventId: phase.eventId, key: 'waitlist-offer-reminder:' + offer.id,
      runAt: new Date(expiresAt.getTime() - 5 * 60_000), payload: { kind: 'waitlist-offer-reminder', offerId: offer.id } } })
    await db.notification.createMany({ data: [{ eventId: phase.eventId, userId: entry.student.userId, key: 'waitlist-offer:' + offer.id,
      title: 'Accommodation offer available', body: `A temporary bed offer for ${phase.name} is available until ${expiresAt.toISOString()}. Sign in to review and respond.` }], skipDuplicates: true })
    await db.auditLog.create({ data: { actorId: null, immersionId: phase.eventId, targetType: 'WAITLIST_OFFER', targetId: offer.id,
      action: 'WAITLIST_OFFER_CREATED', detail: { entryId: entry.id, phaseId, bookingId: booking.id, bedId, expiresAt: expiresAt.toISOString() } } })
    return offer
  }
  return null
}

export async function resolveWaitlistOffer(db: Db, offerId: string, action: 'DECLINED'|'EXPIRED'|'CANCELLED', now = businessNow(), actorId?: string) {
  const offer = await db.waitlistOffer.findUnique({ where: { id: offerId }, include: { entry: { include: { student: { select: { userId: true } } } }, booking: true, phase: { select: { eventId: true } } } })
  if (!offer || offer.status !== 'PENDING') return null
  if (action === 'EXPIRED' && offer.expiresAt > now) return null
  const status = action === 'DECLINED' ? 'DECLINED' : action === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED'
  await db.waitlistOffer.update({ where: { id: offer.id }, data: { status, respondedAt: now } })
  if (offer.booking.status === 'HOLD') {
    await db.studentBooking.update({ where: { id: offer.bookingId }, data: { status: action === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED', holdExpiresAt: null, cancelledAt: action === 'EXPIRED' ? null : now } })
    await db.studentBookingHistory.create({ data: { bookingId: offer.bookingId, actorId, from: 'HOLD', to: action === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED', reason: `Waitlist offer ${action.toLowerCase()}.` } })
  }
  await db.scheduledJob.updateMany({ where: { eventId: offer.phase.eventId, key: { in: ['waitlist-offer:' + offer.id, 'waitlist-offer-reminder:' + offer.id] }, doneAt: null }, data: { doneAt: now } })
  const interim = action === 'DECLINED' ? 'OFFER_DECLINED' : action === 'EXPIRED' ? 'OFFER_EXPIRED' : 'CANCELLED'
  await db.bookingWaitlistEntry.update({ where: { id: offer.entryId }, data: { status: interim, ...(action === 'CANCELLED' ? { removedAt: now } : {}) } })
  await db.waitlistEntryHistory.create({ data: { entryId: offer.entryId, actorId, from: 'OFFER_PENDING', to: interim, reason: `Offer ${action.toLowerCase()}.` } })
  if (action !== 'CANCELLED') {
    await db.bookingWaitlistEntry.update({ where: { id: offer.entryId }, data: { status: 'WAITING' } })
    await db.waitlistEntryHistory.create({ data: { entryId: offer.entryId, actorId, from: interim, to: 'WAITING', reason: 'Retained at original queue position after offer resolution.' } })
  }
  await db.notification.createMany({ data: [{ eventId: offer.phase.eventId, userId: offer.entry.student.userId, key: `waitlist-${action.toLowerCase()}:${offer.id}`,
    title: action === 'DECLINED' ? 'Offer declined' : action === 'EXPIRED' ? 'Offer expired' : 'Waitlist entry cancelled',
    body: action === 'EXPIRED' ? 'The temporary accommodation offer expired. The bed has been released and the waitlist continues.' : 'Your accommodation offer was updated.' }], skipDuplicates: true })
  await offerNextPhaseWaitlist(db, offer.phaseId, now)
  return { status, offerId }
}

export async function setWaitlistEntryStatus(db: Db, entryId: string, status: 'CANCELLED'|'CLOSED', actorId: string, reason: string, now = businessNow()) {
  if (reason.trim().length < 3) throw problem('Provide a reason for closing this waitlist entry.', 400)
  const entry = await db.bookingWaitlistEntry.findUnique({ where: { id: entryId }, include: { offers: { where: { status: 'PENDING' } } } })
  if (!entry || entry.removedAt) throw problem('Active waitlist entry not found.', 404)
  for (const offer of entry.offers) await resolveWaitlistOffer(db, offer.id, 'CANCELLED', now, actorId)
  const updated = await db.bookingWaitlistEntry.update({ where: { id: entryId }, data: { status, removedAt: now } })
  await db.waitlistEntryHistory.create({ data: { entryId, actorId, from: entry.status, to: status, reason } })
  await db.auditLog.create({ data: { actorId, immersionId: entry.eventId, targetType: 'WAITLIST_ENTRY', targetId: entry.id, action: 'WAITLIST_ENTRY_' + status, detail: { reason } } })
  return updated
}

export async function setWaitlistPriority(db: Db, entryId: string, priority: number, actorId: string, reason: string) {
  if (reason.trim().length < 3) throw problem('Provide an audit reason for a queue priority change.', 400)
  const entry = await db.bookingWaitlistEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.removedAt || !['WAITING','OFFER_PENDING'].includes(entry.status)) throw problem('An active waitlist entry was not found.', 404)
  const updated = await db.bookingWaitlistEntry.update({ where: { id: entryId }, data: { priority } })
  await db.waitlistEntryHistory.create({ data: { entryId, actorId, from: entry.status, to: entry.status, reason: `Authorized priority ${entry.priority} → ${priority}: ${reason}` } })
  await db.auditLog.create({ data: { actorId, immersionId: entry.eventId, targetType: 'WAITLIST_ENTRY', targetId: entryId, action: 'WAITLIST_PRIORITY_CHANGED', detail: { oldPriority: entry.priority, priority, reason } } })
  return updated
}

export async function validateWaitlistPreference(db: Db, phaseId: string, categoryName: string, preferences: Preferences) {
  const compatibleCategory = requireAccommodationCategory(categoryName)
  if (!preferences || preferences.allowAlternatives !== true && !preferences.hostelId && !preferences.blockId && !preferences.floorId && !preferences.roomId && !preferences.roomCapacities?.length) return
  if (preferences.roomCapacities?.some(value => value < 1 || value > 32)) throw problem('Choose a supported room capacity.', 400)
  const phase = await db.immersionPhase.findUnique({ where: { id: phaseId }, select: { id: true } })
  if (!phase) throw problem('Phase not found.', 404)
  const count = await db.phaseBedAllocation.count({ where: { phaseId, active: true, pool: 'GENERAL', category: compatibleCategory, bed: { room: { floor: { hostel: { audience: { equals: compatibleCategory, mode: 'insensitive' } } } } },
    ...(preferences.hostelId || preferences.blockId || preferences.floorId || preferences.roomId || preferences.roomCapacities?.length ? { bed: { room: {
      ...(preferences.roomId ? { id: preferences.roomId } : {}),
      ...(preferences.roomCapacities?.length ? { capacity: { in: preferences.roomCapacities } } : {}),
      floor: { ...(preferences.floorId ? { id: preferences.floorId } : {}), ...(preferences.blockId ? { blockId: preferences.blockId } : {}),
        ...(preferences.hostelId ? { hostelId: preferences.hostelId } : {}) },
    } } } : {}) } })
  if (!count) throw problem('Those preferences do not match released general inventory for your phase and accommodation category.', 400)
}

export const waitlistCategory = category
