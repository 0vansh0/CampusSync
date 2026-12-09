import { createHash } from 'node:crypto'
import { z } from 'zod'
import { ApiError } from '../../middleware/errors.js'
import { id, kinds } from '../inventory/validation.js'
import type { Db } from '../inventory/core.js'

export const text = (size: number) => z.string().trim().min(1).max(size)
export const instant = z.string().datetime({ offset: true })
export const timezone = text(80).refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
}, 'Choose a valid IANA timezone')
export const eligibleStates = ['ELIGIBLE', 'MANUALLY_APPROVED'] as const
export const terminal = ['COMPLETED', 'CANCELLED', 'ARCHIVED'] as const
export const pools = ['GENERAL','EMERGENCY_RESERVE','SPECIAL_ACCOMMODATION','STAFF_RESERVED','ADMIN_RESERVED'] as const
export const lifecycle = ['DRAFT','PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED','CHECK_IN_OPEN','IN_PROGRESS','COMPLETED','CANCELLED','ARCHIVED'] as const
export type Life = typeof lifecycle[number]
export const scope = z.object({ kind: z.enum(kinds), id, category: text(80).optional(), pool: z.enum(pools).optional(), exclude: z.boolean().optional() }).strict()
export const scheduleSchema = z.object({
  arrival: instant, departure: instant, accommodationStart: instant, accommodationEnd: instant, registrationDeadline: instant,
  bookingOpen: instant, bookingClose: instant, checkInOpen: instant, checkInClose: instant,
}).strict()
const rule = z.object({ count: z.number().int().min(0).max(30000).optional(), percent: z.number().min(0).max(100).optional() }).strict()
  .refine(value => (value.count === undefined) !== (value.percent === undefined), 'Specify exactly one count or percentage')
export const policySchema = z.object({
  mode: z.enum(['FIRST_COME','BATCH_PRIORITY','PREFERENCE']).default('FIRST_COME'),
  individual: z.boolean().default(true), groups: z.boolean().default(false),
  roommateInvitationsEnabled: z.boolean().default(true),
  invitationExpirationMinutes: z.number().int().min(5).max(10080).default(60),
  maxPendingInvitations: z.number().int().min(1).max(20).default(5),
  crossProgrammeRoommates: z.boolean().default(false),
  crossBatchRoommates: z.boolean().default(true),
  temporaryRoommatePriorityEnabled: z.boolean().default(false),
  priorityClaimMinutes: z.number().int().min(5).max(60).default(10),
  maxGroupSize: z.number().int().min(2).max(32).default(6),
  maxActive: z.number().int().min(1).max(5).default(1),
  roomCapacities: z.array(z.number().int().min(1).max(32)).max(32).default([]),
  hostelIds: z.array(id).max(100).default([]),
  holdMinutes: z.number().int().min(1).max(120).default(5), waitlist: z.boolean().default(false),
  waitlistOfferMinutes: z.number().int().min(5).max(1440).default(30),
  swapInvitationMinutes: z.number().int().min(5).max(10080).default(1440),
  cancellation: z.string().trim().max(1500).default(''), roomChanges: z.string().trim().max(1500).default(''),
  priority: z.string().trim().max(1500).default(''), specialRules: z.string().trim().max(1500).default(''),
}).strict()
export const draftSchema = z.object({
  wizardStep: z.number().int().min(0).max(4).optional(),
  name: text(140), programmeId: id, sessionId: id.optional(), semesterId: id.optional(), timezone: timezone.optional(),
  description: z.string().trim().max(4000).optional(), location: text(240).optional(), instructions: z.string().trim().max(5000).optional(),
  emergencyContact: z.string().trim().max(240).optional(), batchIds: z.array(id).max(150).optional(),
  schedule: scheduleSchema.partial().optional(), scopes: z.array(scope).max(600).optional(),
  reserves: z.array(z.object({ category: text(80), pool: z.enum(['EMERGENCY_RESERVE','SPECIAL_ACCOMMODATION','STAFF_RESERVED','ADMIN_RESERVED']), amount: rule }).strict()).max(100).optional(),
  expectedAttendance: z.number().int().min(0).max(50000).optional(), policy: policySchema.optional(),
}).strict()
export type Draft = z.output<typeof draftSchema>
export const pageSchema = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) })
export const pagination = ({ page, limit }: z.output<typeof pageSchema>) => ({ skip: (page - 1) * limit, take: limit })
export const problem = (message: string, status = 409) => new ApiError(status, status === 404 ? 'IMMERSION_NOT_FOUND' : status === 400 ? 'INVALID_IMMERSION' : 'IMMERSION_CONFLICT', message)
export const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const approval = z.object({ key: z.string().uuid(), token: z.string().regex(/^[a-f0-9]{64}$/), confirm: z.literal(true), reason: text(500).optional() }).strict()

export function validatedSchedule(raw: unknown) {
  const result = scheduleSchema.safeParse(raw)
  if (!result.success) throw problem('Enter all nine schedule timestamps.', 400)
  const dates = Object.fromEntries(Object.entries(result.data).map(([key, value]) => [key, new Date(value)])) as Record<keyof typeof result.data, Date>
  const d = dates
  if (d.arrival >= d.departure || d.accommodationStart >= d.accommodationEnd ||
      d.registrationDeadline > d.bookingOpen || d.bookingOpen >= d.bookingClose || d.bookingClose > d.checkInOpen ||
      d.checkInOpen >= d.checkInClose || d.checkInClose > d.departure || d.accommodationStart > d.arrival ||
      d.accommodationEnd < d.departure || d.checkInOpen < d.accommodationStart ||
      d.registrationDeadline >= d.arrival || d.bookingClose > d.arrival || d.checkInOpen > d.arrival || d.checkInClose < d.arrival) {
    throw problem('Check date order. Registration precedes booking, booking ends before check-in and arrival, and accommodation covers the campus stay.', 400)
  }
  return d
}

export async function eventById(db: Db, id: string) {
  const event = await db.immersionEvent.findFirst({ where: { id, managed: true } })
  if (!event) throw problem('Immersion not found.', 404)
  return event
}
export type Event = Awaited<ReturnType<typeof eventById>>

export async function auditEvent(db: Db, userId: string | null, eventId: string, action: string, reason?: string) {
  return db.auditLog.create({ data: { actorId: userId, immersionId: eventId, targetType: 'IMMERSION', targetId: eventId, action, detail: { reason: reason ?? null } } })
}
