import { z } from 'zod'
import { ApiError } from '../../middleware/errors.js'

export const kinds = ['HOSTEL', 'BLOCK', 'FLOOR', 'ROOM', 'BED'] as const
export const statuses = ['ACTIVE', 'TEMPORARILY_CLOSED', 'MAINTENANCE', 'BLOCKED', 'ARCHIVED'] as const
export const bedStatuses = ['ACTIVE', 'MAINTENANCE', 'BLOCKED', 'RETIRED'] as const
const clean = (max: number) => z.string().trim().min(1).max(max)
export const id = clean(120)
export const label = clean(80)
export const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,39}$/)
export const capacity = z.number().int().min(1).max(32)
const list = z.array(clean(120)).max(30)
const notes = clean(3000).nullable()
const https = z.string().url().max(1024).refine(value => value.startsWith('https://'), 'Use an HTTPS URL')
export const roomNumber = clean(60).transform(value => value.toUpperCase())
export const bedLabel = clean(60).transform(value => value.toUpperCase())
const audience = z.string().trim().toUpperCase().pipe(z.enum(['MEN', 'WOMEN']))
const common = { status: z.enum(statuses).optional(), acknowledgeProtected: z.boolean().optional() }

const hostel = z.object({
  instituteId: id, name: clean(140), code, audience, description: z.string().trim().max(3000).optional(),
  location: z.string().trim().max(240).optional(), coverImage: https.nullable().optional(), facilities: list.optional(),
  contact: clean(240).nullable().optional(), ...common,
}).strict().refine(value => value.status !== 'BLOCKED', { path: ['status'], message: 'Use Temporarily closed for hostels' })
const hostelEdit = z.object({
  name: clean(140), code, audience, description: z.string().trim().max(3000),
  location: z.string().trim().max(240), coverImage: https.nullable(), facilities: list, contact: clean(240).nullable(), ...common,
}).partial().strict().refine(value => value.status !== 'BLOCKED', { path: ['status'], message: 'Use Temporarily closed for hostels' })
const block = z.object({ hostelId: id, name: label, code, ...common }).strict()
const floor = z.object({ hostelId: id, blockId: id.nullable().optional(), level: z.number().int().min(-20).max(200), label, ...common }).strict()
const room = z.object({
  floorId: id, number: roomNumber, wing: label.nullable().optional(), capacity, type: label.optional(),
  facilities: list.optional(), accessibility: list.optional(), photos: z.array(https).max(8).optional(), notes: notes.optional(),
  bedLabels: z.array(bedLabel).max(32).optional(), ...common,
}).strict()
const bed = z.object({ roomId: id, label: bedLabel, status: z.enum(bedStatuses).optional(), notes: notes.optional(), acknowledgeProtected: z.boolean().optional() }).strict()

export const createSchemas = { HOSTEL: hostel, BLOCK: block, FLOOR: floor, ROOM: room, BED: bed }
export const editSchemas = {
  HOSTEL: hostelEdit,
  BLOCK: block.omit({ hostelId: true }).partial(),
  FLOOR: floor.omit({ hostelId: true, blockId: true }).partial(),
  ROOM: room.omit({ floorId: true }).extend({ retireBedIds: z.array(id).max(32).optional() }).partial(),
  BED: bed.omit({ roomId: true }).partial(),
}

export const listQuery = z.object({
  hostelId: id.optional(), instituteId: id.optional(), blockId: z.union([id, z.literal('unblocked')]).optional(),
  floorId: id.optional(), roomId: id.optional(), q: z.string().trim().max(80).optional(),
  status: z.enum([...statuses, 'RETIRED']).optional(), capacity: z.coerce.number().int().min(1).max(32).optional(),
  current: z.literal('true').optional(),
  effective: z.enum(['ACTIVE', 'MAINTENANCE', 'BLOCKED', 'ARCHIVED', 'RETIRED']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.enum(['name', 'newest', 'oldest']).default('name'),
}).strict()
export const archiveInput = z.object({ acknowledgeProtected: z.boolean().optional() }).strict().default({})
export const maintenanceInput = z.object({
  kind: z.enum(kinds), targetId: id, state: z.enum(['MAINTENANCE', 'BLOCKED']),
  reason: clean(500), startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }).nullable(),
  acknowledgeProtected: z.boolean().optional(),
}).strict().refine(value => value.endsAt === null || Date.parse(value.endsAt) > Date.parse(value.startsAt), { path: ['endsAt'], message: 'End must follow start' })

export function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  throw new ApiError(400, 'INVALID_INPUT', result.error.issues.map(issue => [issue.path.join('.'), issue.message].filter(Boolean).join(' — ')).join('; '))
}
