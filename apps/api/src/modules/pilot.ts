import { Router } from 'express'
import { z } from 'zod'
import type { PrismaClient, Role } from '@prisma/client'
import type { createAuth } from './auth.js'
import { ApiError } from '../middleware/errors.js'
import { observabilitySnapshot } from './observability/metrics.js'

export const pilotFlagKeys = ['campus_sync_assistant', 'self_service_slot_change', 'qr_fast_lane'] as const
type FlagKey = typeof pilotFlagKeys[number]
type FlagScope = { hostelId?: string | null; role?: Role | null }
const scopeKeyFor = (flagKey: string, scope: FlagScope) => `${flagKey}:${scope.hostelId ?? '*'}:${scope.role ?? '*'}`

export async function isFeatureEnabled(db: PrismaClient, flagKey: FlagKey, scope: FlagScope = {}) {
  const keys = [
    scopeKeyFor(flagKey, scope),
    scopeKeyFor(flagKey, { hostelId: scope.hostelId }),
    scopeKeyFor(flagKey, { role: scope.role }),
    scopeKeyFor(flagKey, {}),
  ].filter((key, index, all) => all.indexOf(key) === index)
  const rows = await db.featureFlag.findMany({ where: { scopeKey: { in: keys } }, select: { scopeKey: true, enabled: true } })
  const byKey = new Map(rows.map(row => [row.scopeKey, row.enabled]))
  for (const key of keys) if (byKey.has(key)) return byKey.get(key)!
  return false
}

function median(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return Math.round(sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2)
}

export function pilotReadiness(requestCount: number, databaseErrors: number, serverErrors: number) {
  const checks = [requestCount > 0, databaseErrors === 0, requestCount > 0 && serverErrors / requestCount < 0.05]
  return {
    passed: checks.filter(Boolean).length,
    total: checks.length,
    ticks: checks,
    basis: 'Three measured process-local checks: at least one observed HTTP request, zero recorded database errors, and an HTTP 5xx ratio below 5%. This is not an SLA or a production readiness certification.',
  }
}

export function createPilot(db: PrismaClient, auth: ReturnType<typeof createAuth>) {
  const router = Router()
  const telemetryRate = new Map<string, { count: number; resetAt: number }>()
  router.post('/telemetry', auth.authenticate, async (request, response) => {
    const input = z.object({ kind: z.enum(['booking_confirmation_ms', 'gate_queue_ms', 'client_error']), durationMs: z.number().int().min(0).max(86_400_000).optional(), hostelId: z.string().trim().min(1).max(64).nullable().optional() }).strict().safeParse(request.body)
    if (!input.success || (input.data.kind !== 'client_error' && input.data.durationMs === undefined)) throw new ApiError(400, 'INVALID_PILOT_TELEMETRY', 'The pilot measurement is invalid.')
    const user = response.locals.user as { id: string; role: Role; instituteId: string | null }
    const now = Date.now()
    const throttle = telemetryRate.get(user.id)
    if (throttle && throttle.resetAt > now && throttle.count >= 60) throw new ApiError(429, 'TELEMETRY_RATE_LIMIT', 'Too many telemetry events.')
    if (!throttle || throttle.resetAt <= now) telemetryRate.set(user.id, { count: 1, resetAt: now + 60_000 })
    else throttle.count++
    const hostelId: string | null = input.data.hostelId ?? null
    if (hostelId) {
      const hostel = await db.hostel.findUnique({ where: { id: hostelId }, select: { id: true, instituteId: true } })
      if (!hostel) throw new ApiError(404, 'HOSTEL_NOT_FOUND', 'The selected hostel is unavailable.')
      if (user.role === 'STUDENT') {
        const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { batch: { select: { programme: { select: { instituteId: true } } } } } })
        if (student?.batch.programme.instituteId !== hostel.instituteId) throw new ApiError(403, 'HOSTEL_SCOPE_FORBIDDEN', 'This telemetry scope is unavailable.')
      } else if (user.role === 'STAFF') {
        const staff = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { hostelId: true } })
        if (staff?.hostelId !== hostelId) throw new ApiError(403, 'HOSTEL_SCOPE_FORBIDDEN', 'This telemetry scope is unavailable.')
      } else if (user.instituteId !== hostel.instituteId) {
        throw new ApiError(403, 'HOSTEL_SCOPE_FORBIDDEN', 'This telemetry scope is unavailable.')
      }
    } else if (user.role === 'ADMIN') {
      throw new ApiError(400, 'HOSTEL_SCOPE_REQUIRED', 'Administrator telemetry must identify a hostel in the assigned institute.')
    }
    await db.pilotTelemetry.create({ data: { hostelId, kind: input.data.kind, durationMs: input.data.durationMs ?? null } })
    response.status(202).json({ recorded: true })
  })

  router.use('/admin', auth.authenticate, auth.authorize('ADMIN'))
  router.get('/admin/pilot', async (_request, response) => {
    const admin = response.locals.user as { instituteId: string | null }
    if (!admin.instituteId) throw new ApiError(403, 'ADMIN_INSTITUTE_SCOPE_REQUIRED', 'This administrator account has no institute assignment.')
    const since = new Date(Date.now() - 7 * 86_400_000)
    const hostels = await db.hostel.findMany({ where: { instituteId: admin.instituteId, status: 'ACTIVE' }, select: { id: true, name: true, instituteId: true }, orderBy: { name: 'asc' }, take: 200 })
    const hostelIds = hostels.map(hostel => hostel.id)
    const telemetryScope = { createdAt: { gte: since }, hostelId: { in: hostelIds } }
    const ticketScope = { OR: [{ hostelId: { in: hostelIds } }, { student: { batch: { programme: { instituteId: admin.instituteId } } } }] }
    const [bookDurations, gateDurations, errors, support, resolved, flags, eventMetrics] = await Promise.all([
      db.pilotTelemetry.findMany({ where: { ...telemetryScope, kind: 'booking_confirmation_ms' }, select: { durationMs: true }, take: 1000, orderBy: { createdAt: 'desc' } }),
      db.pilotTelemetry.findMany({ where: { ...telemetryScope, kind: 'gate_queue_ms' }, select: { durationMs: true }, take: 1000, orderBy: { createdAt: 'desc' } }),
      db.pilotTelemetry.count({ where: { ...telemetryScope, kind: 'client_error' } }),
      db.supportTicket.count({ where: { ...ticketScope, status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
      db.supportTicket.findMany({ where: { ...ticketScope, status: { in: ['RESOLVED', 'CLOSED'] }, resolvedAt: { not: null } }, select: { createdAt: true, resolvedAt: true }, take: 1000, orderBy: { resolvedAt: 'desc' } }),
      db.featureFlag.findMany({ where: { OR: [{ hostelId: null }, { hostelId: { in: hostelIds } }] }, select: { id: true, flagKey: true, enabled: true, role: true, hostelId: true, updatedAt: true } }),
      db.pilotTelemetry.groupBy({ by: ['hostelId', 'kind'], where: telemetryScope, _count: { _all: true } }),
    ])
    const resolvedDurations = resolved.flatMap(item => item.resolvedAt ? [item.resolvedAt.getTime() - item.createdAt.getTime()] : [])
    const snapshot = observabilitySnapshot()
    const requestCount = snapshot.http.reduce((sum, item) => sum + item.count, 0)
    const serverErrors = snapshot.http.reduce((sum, item) => sum + item.serverErrors, 0)
    const matrix = hostels.map(hostel => ({ ...hostel,
      flags: flags.filter(flag => flag.hostelId === hostel.id || flag.hostelId === null).map(({ flagKey, enabled, role, updatedAt }) => ({ flagKey, enabled, role, updatedAt })),
      telemetry: Object.fromEntries(eventMetrics.filter(metric => metric.hostelId === hostel.id).map(metric => [metric.kind, metric._count._all])),
    }))
    const readiness = pilotReadiness(requestCount, snapshot.database.errorCount, serverErrors)
    response.set('Cache-Control', 'no-store').json({ generatedAt: new Date().toISOString(), windowDays: 7,
      instituteId: admin.instituteId,
      metrics: { medianTimeToBookMs: median(bookDurations.flatMap(item => item.durationMs === null ? [] : [item.durationMs])), bookingSamples: bookDurations.length,
        apiUiErrorRate: requestCount ? serverErrors / requestCount : null, httpRequestCount: requestCount, clientErrorEvents: errors,
        averageGateQueueMs: gateDurations.length ? Math.round(gateDurations.reduce((sum, item) => sum + (item.durationMs ?? 0), 0) / gateDurations.length) : null,
        gateSamples: gateDurations.length, supportOpen: support, supportResolved: resolved.length, medianSupportResolutionMs: median(resolvedDurations),
        sampleLimit: 1000, telemetrySource: 'Database telemetry for hostels in this administrator institute; 7-day window; maximum 1,000 timing samples per metric.',
        processMetricsSource: 'This API process only; counters are not aggregated across instances.', instituteScope: admin.instituteId },
      hostels: matrix, flags: flags.map(({ id, flagKey, enabled, role, hostelId, updatedAt }) => ({ id, flagKey, enabled, role, hostelId, updatedAt })),
      readiness })
  })

  router.put('/admin/pilot/flags', async (request, response) => {
    const input = z.object({ flagKey: z.enum(pilotFlagKeys), enabled: z.boolean(), hostelId: z.string().trim().min(1).max(64).nullable().optional(), role: z.enum(['STUDENT', 'ADMIN', 'STAFF']).nullable().optional() }).strict().safeParse(request.body)
    if (!input.success) throw new ApiError(400, 'INVALID_FEATURE_FLAG', 'The feature flag change is invalid.')
    const user = response.locals.user as { id: string; instituteId: string | null }
    if (!user.instituteId) throw new ApiError(403, 'ADMIN_INSTITUTE_SCOPE_REQUIRED', 'This administrator account has no institute assignment.')
    if (!input.data.hostelId) throw new ApiError(400, 'HOSTEL_SCOPE_REQUIRED', 'Choose a hostel in your institute for this flag.')
    const hostel = await db.hostel.findFirst({ where: { id: input.data.hostelId, instituteId: user.instituteId }, select: { id: true } })
    if (!hostel) throw new ApiError(404, 'HOSTEL_NOT_FOUND', 'The selected hostel is unavailable.')
    const scopeKey = scopeKeyFor(input.data.flagKey, input.data)
    const flag = await db.$transaction(async tx => {
      const updated = await tx.featureFlag.upsert({ where: { scopeKey }, create: { scopeKey, flagKey: input.data.flagKey, enabled: input.data.enabled, hostelId: input.data.hostelId ?? null, role: input.data.role ?? null, updatedById: user.id }, update: { enabled: input.data.enabled, updatedById: user.id } })
      await tx.auditLog.create({ data: { actorId: user.id, action: 'PILOT_FEATURE_FLAG_UPDATED', targetType: 'FeatureFlag', targetId: updated.id, detail: { flagKey: updated.flagKey, enabled: updated.enabled, hostelId: updated.hostelId, role: updated.role } } })
      return updated
    })
    response.set('Cache-Control', 'no-store').json({ id: flag.id, flagKey: flag.flagKey, enabled: flag.enabled, hostelId: flag.hostelId, role: flag.role, updatedAt: flag.updatedAt })
  })
  return router
}
