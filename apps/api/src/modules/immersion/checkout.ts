import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { Prisma, type HousekeepingStatus, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { createAuth } from '../auth.js'
import { ApiError } from '../../middleware/errors.js'
import { staffHostel } from '../inventory/read.js'
import type { Identity } from '@campussync/shared'
import { canTransitionHousekeeping } from './checkout-rules.js'
import { businessNow } from './business-clock.js'

type Actor = Identity
const actor = (res: { locals: { user?: Actor } }) => res.locals.user!
function fail(status: number, message: string): never { throw new ApiError(status, 'CHECKOUT_INVALID', message) }
function adminInstitute(res: { locals: { user?: Actor } }): string {
  const instituteId = actor(res).instituteId
  if (!instituteId) throw new ApiError(403, 'CHECKOUT_INVALID', 'An institute-scoped administrator account is required.')
  return instituteId
}
const idSchema = z.string().min(1).max(64)
const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(30) })
const requestSchema = z.object({ plannedDeparture: z.string().datetime({ offset: true }), slotId: idSchema.optional(), acknowledged: z.literal(true), notes: z.string().trim().max(1000).optional() }).strict()
const confirmSchema = z.object({ counterId: idSchema, bookingId: idSchema, identityConfirmed: z.literal(true), departureAt: z.string().datetime({ offset: true }), idempotencyKey: z.string().uuid(), exceptionalReason: z.string().trim().min(5).max(500).optional(), notes: z.string().trim().max(1000).optional() }).strict()
const keyReturnSchema = z.object({ counterId: idSchema, custodyId: idSchema, condition: z.enum(['GOOD','DAMAGED','MISSING','LOST']), returnedAt: z.string().datetime({ offset: true }), idempotencyKey: z.string().uuid(), notes: z.string().trim().max(1000).optional() }).strict()
const lateDepartureInput = z.object({ requestedDeparture: z.string().datetime({ offset: true }), reason: z.string().trim().min(10).max(1000), idempotencyKey: z.string().uuid() }).strict()

/** Individual checkout and key reconciliation workflows. A successful scan alone never releases occupancy. */
export function createCheckoutOperations(db: PrismaClient, auth: ReturnType<typeof createAuth>) {
  const router = Router()
  router.use(auth.authenticate)
  router.use((req, res, next) => {
    if (req.path.startsWith('/student')) return auth.authorize('STUDENT')(req, res, next)
    if (req.path.startsWith('/staff')) return auth.authorize('STAFF')(req, res, next)
    if (req.path.startsWith('/admin')) return auth.authorize('ADMIN')(req, res, next)
    return next()
  })
  const write = async <T,>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => {
    for (let attempt = 0; ; attempt++) {
      try { return await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(94750361)`
        return fn(tx)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }) }
      catch (error) {
        if (attempt >= 2 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034') throw error
      }
    }
  }

  router.get('/admin/departure-slots', async (_req, res) => {
    const instituteId = adminInstitute(res)
    res.json({ items: await db.departureSlot.findMany({ where: { active: true, hostel: { instituteId }, phase: { event: { programme: { instituteId } } } }, include: { phase: { select: { name: true } }, hostel: { select: { name: true } }, counter: { select: { name: true } } }, orderBy: { startsAt: 'asc' }, take: 300 }) })
  })
  router.post('/admin/departure-slots', async (req, res) => {
    const instituteId = adminInstitute(res)
    const input = z.object({ phaseId: idSchema, counterId: idSchema, hostelId: idSchema, startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }), capacity: z.number().int().min(1).max(500), instructions: z.string().trim().max(500).default('') }).strict().refine(value => new Date(value.startsAt) < new Date(value.endsAt), 'Slot end must follow start.').parse(req.body)
    const [phase, hostel, counter] = await Promise.all([
      db.immersionPhase.findFirst({ where: { id: input.phaseId, event: { programme: { instituteId } } }, select: { id: true } }),
      db.hostel.findFirst({ where: { id: input.hostelId, instituteId }, select: { id: true } }),
      db.checkInCounter.findFirst({ where: { id: input.counterId, OR: [{ hostel: { instituteId } }, { phase: { event: { programme: { instituteId } } } }] } }),
    ])
    if (!phase || !hostel || !counter) throw new ApiError(404, 'CHECKOUT_INVALID', 'Phase, hostel, or counter not found in your institute.')
    if (!counter || (counter.hostelId && counter.hostelId !== input.hostelId) || (counter.phaseId && counter.phaseId !== input.phaseId)) fail(400, 'Choose a counter configured for this hostel and phase.')
    const item = await write(async tx => {
      const created = await tx.departureSlot.create({ data: { ...input, startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, targetType: 'DEPARTURE_SLOT', targetId: created.id, action: 'DEPARTURE_SLOT_CREATED' } })
      return created
    })
    res.status(201).json(item)
  })
  router.post('/admin/turnover/plans', async (req, res) => {
    const instituteId = adminInstitute(res)
    const input = z.object({ fromPhaseId: idSchema, toPhaseId: idSchema }).strict().refine(value => value.fromPhaseId !== value.toPhaseId, 'Choose two different phases.').parse(req.body)
    const plan = await write(async tx => {
      const [from, to] = await Promise.all([
        tx.immersionPhase.findFirst({ where: { id: input.fromPhaseId, event: { programme: { instituteId } } } }),
        tx.immersionPhase.findFirst({ where: { id: input.toPhaseId, event: { programme: { instituteId } } } }),
      ])
      if (!from || !to || from.eventId !== to.eventId) fail(404, 'Both phases must belong to the same immersion.')
      if (from.accommodationEnd > to.accommodationStart) fail(409, 'Phase accommodation dates overlap; no turnover plan can be created.')
      const period = { startsAt: from.accommodationEnd, endsAt: to.accommodationStart }
      const saved = await tx.turnoverPlan.upsert({ where: { fromPhaseId_toPhaseId: { fromPhaseId: from.id, toPhaseId: to.id } }, create: { fromPhaseId: from.id, toPhaseId: to.id, ...period }, update: period })
      const [fromBeds, toBeds] = await Promise.all([
        tx.studentBooking.findMany({ where: { phaseId: from.id, status: 'CONFIRMED', cancelledAt: null }, select: { bedId: true } }),
        tx.studentBooking.findMany({ where: { phaseId: to.id, status: 'CONFIRMED', cancelledAt: null }, select: { bedId: true } }),
      ])
      const nextBeds = new Set(toBeds.map(row => row.bedId))
      const reused = [...new Set(fromBeds.map(row => row.bedId).filter(bedId => nextBeds.has(bedId)))]
      for (const bedId of reused) {
        let turnover = await tx.turnoverTask.findFirst({ where: { planId: saved.id, bedId } })
        if (!turnover) turnover = await tx.turnoverTask.create({ data: { planId: saved.id, bedId, state: 'CHECKOUT_PENDING' } })
      }
      await tx.auditLog.create({ data: { actorId: actor(res).id, immersionId: from.eventId, targetType: 'TURNOVER_PLAN', targetId: saved.id, action: 'TURNOVER_PLAN_GENERATED', detail: { reusedBeds: reused.length } } })
      return { ...saved, reusedBedCount: reused.length }
    })
    res.status(201).json(plan)
  })
  router.get('/admin/housekeeping/checklists', async (req, res) => {
    const instituteId = adminInstitute(res)
    const query = z.object({ hostelId: idSchema }).strict().parse(req.query)
    if (!await db.hostel.findFirst({ where: { id: query.hostelId, instituteId }, select: { id: true } })) throw new ApiError(404, 'CHECKOUT_INVALID', 'Hostel not found in your institute.')
    res.json({ items: await db.housekeepingChecklist.findMany({ where: { hostelId: query.hostelId, active: true }, orderBy: [{ roomType: 'asc' }, { updatedAt: 'desc' }] }) })
  })
  router.post('/admin/housekeeping/checklists', async (req, res) => {
    const instituteId = adminInstitute(res)
    const input = z.object({ hostelId: idSchema, roomType: z.string().trim().max(80).nullable().default(null), items: z.array(z.string().trim().min(2).max(120)).min(1).max(30) }).strict().parse(req.body)
    if (!await db.hostel.findFirst({ where: { id: input.hostelId, instituteId }, select: { id: true } })) throw new ApiError(404, 'CHECKOUT_INVALID', 'Hostel not found in your institute.')
    const checklist = await db.housekeepingChecklist.create({ data: { ...input, updatedById: actor(res).id } })
    await db.auditLog.create({ data: { actorId: actor(res).id, targetType: 'HOUSEKEEPING_CHECKLIST', targetId: checklist.id, action: 'HOUSEKEEPING_CHECKLIST_CONFIGURED' } })
    res.status(201).json(checklist)
  })

  router.get('/student/bookings/:bookingId/checkout', async (req, res) => {
    const bookingId = idSchema.parse(req.params.bookingId)
    const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: actor(res).id } }, select: {
      id: true, reference: true, status: true, phaseId: true, startsAt: true, endsAt: true,
      bed: { select: { label: true, room: { select: { number: true, floor: { select: { label: true, hostel: { select: { id: true, name: true } } } } } } } },
      phase: { select: { name: true, checkoutDeadline: true } }, admission: { select: { id: true, state: true, checkedInAt: true } },
      checkoutRequest: true, checkoutRecords: { select: { departureAt: true, unresolvedKeys: true } },
      lateDepartures: { orderBy: { createdAt: 'desc' }, take: 1 },
      keyCustodies: { where: { returnedAt: null }, select: { id: true, keyAsset: { select: { code: true, label: true, shared: true } } } },
    } })
    if (!booking) throw new ApiError(404, 'CHECKOUT_INVALID', 'Reservation not found.')
    const slots = booking.phaseId ? await db.departureSlot.findMany({ where: { phaseId: booking.phaseId, hostelId: booking.bed.room.floor.hostel.id, active: true, startsAt: { gte: businessNow() } }, orderBy: { startsAt: 'asc' }, take: 50 }) : []
    res.json({ booking, slots })
  })
  router.post('/student/bookings/:bookingId/checkout', async (req, res) => {
    const bookingId = idSchema.parse(req.params.bookingId)
    const input = requestSchema.parse(req.body)
    if (new Date(input.plannedDeparture) < businessNow()) fail(400, 'Planned departure must be in the future.')
    const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: actor(res).id }, status: 'CONFIRMED', cancelledAt: null }, include: { phase: true, bed: { include: { room: { include: { floor: true } } } }, admission: true } })
    if (!booking || !booking.admission || booking.admission.state !== 'CHECKED_IN' || !booking.phaseId || !booking.phase) throw new ApiError(409, 'CHECKOUT_INVALID', 'Only a student with a current physical admission can request checkout. Unused reservations require staff review.')
    if (booking.phase.checkoutDeadline && new Date(input.plannedDeparture) > booking.phase.checkoutDeadline) fail(409, 'The requested departure is after the phase checkout deadline. Contact hostel staff for an extension.')
    const saved = await write(async tx => {
      if (input.slotId) {
        const slot = await tx.departureSlot.findFirst({ where: { id: input.slotId, phaseId: booking.phaseId!, hostelId: booking.bed.room.floor.hostelId, active: true } })
        if (!slot || new Date(input.plannedDeparture) < slot.startsAt || new Date(input.plannedDeparture) >= slot.endsAt) fail(409, 'Choose an active departure slot for this hostel and phase.')
        const occupied = await tx.checkoutRequest.count({ where: { slotId: slot.id, status: { in: ['REQUESTED','UNDER_REVIEW','VERIFICATION_PENDING'] }, bookingId: { not: bookingId } } })
        if (occupied >= slot.capacity) fail(409, 'That departure slot is full.')
      }
      return tx.checkoutRequest.upsert({ where: { bookingId }, create: { bookingId, phaseId: booking.phaseId!, slotId: input.slotId, plannedDeparture: new Date(input.plannedDeparture), acknowledgedAt: businessNow(), notes: input.notes }, update: { slotId: input.slotId, plannedDeparture: new Date(input.plannedDeparture), acknowledgedAt: businessNow(), notes: input.notes, status: 'REQUESTED' } })
    })
    res.status(201).json(saved)
  })
  router.post('/student/bookings/:bookingId/late-departure', async (req, res) => {
    const bookingId = idSchema.parse(req.params.bookingId); const input = lateDepartureInput.parse(req.body)
    if (new Date(input.requestedDeparture) <= businessNow()) fail(400, 'Requested departure must be in the future.')
    const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: actor(res).id }, status: 'CONFIRMED', cancelledAt: null }, include: { phase: true, admission: true, bed: true } })
    if (!booking || !booking.phaseId || !booking.phase || booking.admission?.state !== 'CHECKED_IN') fail(409, 'A current physical admission is required to request late departure.')
    if (new Date(input.requestedDeparture) <= (booking.phase.checkoutDeadline ?? booking.endsAt)) fail(400, 'Choose a departure time after the configured deadline.')
    const next = await db.studentBooking.findFirst({ where: { bedId: booking.bedId, id: { not: booking.id }, status: 'CONFIRMED', cancelledAt: null,
      startsAt: { lt: new Date(input.requestedDeparture) }, endsAt: { gt: booking.endsAt } }, orderBy: { startsAt: 'asc' }, select: { reference: true, startsAt: true, phase: { select: { name: true } } } })
    if (next) fail(409, `This bed is assigned again at ${next.startsAt.toISOString()}${next.phase ? ' for '+next.phase.name : ''}; an extension would block the next confirmed resident.`)
    const saved = await write(async tx => {
      const prior = await tx.lateDepartureRequest.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
      if (prior) {
        if (prior.bookingId !== booking.id) fail(409, 'Idempotency key belongs to another request.')
        return prior
      }
      const pending = await tx.lateDepartureRequest.findFirst({ where: { bookingId, status: 'PENDING' } })
      if (pending) fail(409, 'A late-departure request is already awaiting review.')
      return tx.lateDepartureRequest.create({ data: { bookingId, phaseId: booking.phaseId!, requestedDeparture: new Date(input.requestedDeparture), reason: input.reason, idempotencyKey: input.idempotencyKey } })
    })
    res.status(201).json(saved)
  })
  router.get('/admin/late-departures', async (req, res) => {
    const instituteId = adminInstitute(res)
    const page = pageSchema.extend({ status: z.enum(['PENDING','APPROVED','REJECTED','CANCELLED']).optional() }).parse(req.query)
    const where: Prisma.LateDepartureRequestWhereInput = { phase: { event: { programme: { instituteId } } }, ...(page.status ? { status: page.status } : {}) }
    const [items,total] = await db.$transaction([db.lateDepartureRequest.findMany({ where, skip: (page.page-1)*page.limit, take: page.limit, orderBy: [{ status:'asc' },{ createdAt:'desc' }], include: {
      booking: { select: { reference:true, student:{select:{registrationNo:true,user:{select:{name:true}}}}, bed:{select:{label:true,room:{select:{number:true,floor:{select:{hostel:{select:{name:true}}}}}}}} } }, phase:{select:{name:true,checkoutDeadline:true}},
    } }), db.lateDepartureRequest.count({ where })])
    res.json({ items,total,page:page.page,limit:page.limit })
  })
  router.patch('/admin/late-departures/:id', async (req,res) => {
    const instituteId = adminInstitute(res)
    const requestId = idSchema.parse(req.params.id)
    const input = z.object({ decision: z.enum(['APPROVED','REJECTED']), reason: z.string().trim().min(5).max(1000) }).strict().parse(req.body)
    const saved = await write(async tx => {
      const request = await tx.lateDepartureRequest.findFirst({ where: { id: requestId, phase: { event: { programme: { instituteId } } } }, include: { booking:true } })
      if (!request) fail(404,'Late-departure request not found.')
      if (request.status !== 'PENDING') {
        if (request.status === input.decision) return request
        fail(409,'This late-departure request has already been decided.')
      }
      if (input.decision === 'APPROVED') {
        const conflict = await tx.studentBooking.findFirst({ where: { bedId: request.booking.bedId, id:{not:request.bookingId}, status:'CONFIRMED', cancelledAt:null,
          startsAt:{lt:request.requestedDeparture}, endsAt:{gt:request.booking.endsAt} }, select:{ reference:true,startsAt:true } })
        if (conflict) fail(409,`Approval would overlap confirmed reservation ${conflict.reference ?? conflict.startsAt.toISOString()}.`)
      }
      const updated = await tx.lateDepartureRequest.update({ where:{id:request.id}, data:{status:input.decision,reviewedById:actor(res).id,decisionReason:input.reason,reviewedAt:businessNow()} })
      await tx.auditLog.create({ data:{actorId:actor(res).id,immersionId:request.booking.eventId,targetType:'LATE_DEPARTURE',targetId:request.id,action:'LATE_DEPARTURE_'+input.decision,detail:{reason:input.reason}} })
      return updated
    })
    res.json(saved)
  })

  router.get('/staff/checkouts', async (req, res) => {
    const page = pageSchema.parse(req.query)
    const hostelId = await staffHostel(db, actor(res))
    if (!hostelId) return res.json({ items: [], total: 0, ...page })
    const where: Prisma.StudentBookingWhereInput = { bed: { room: { floor: { hostelId } } }, status: 'CONFIRMED', admission: { state: 'CHECKED_IN' }, checkoutRecords: { none: {} } }
    const [items, total] = await db.$transaction([
      db.studentBooking.findMany({ where, skip: (page.page - 1) * page.limit, take: page.limit, orderBy: [{ phase: { accommodationEnd: 'asc' } }, { id: 'asc' }], select: {
        id: true, reference: true, phaseId: true, endsAt: true, student: { select: { registrationNo: true, user: { select: { name: true } } } },
        phase: { select: { name: true, checkoutDeadline: true } }, bed: { select: { label: true, room: { select: { number: true, floor: { select: { label: true, hostel: { select: { name: true } } } } } } } },
        admission: { select: { id: true, checkedInAt: true } }, checkoutRequest: true,
        lateDepartures: { where: { status: 'APPROVED' }, orderBy: { reviewedAt: 'desc' }, take: 1, select: { requestedDeparture: true, decisionReason: true } },
        keyCustodies: { where: { returnedAt: null }, select: { id: true, keyAsset: { select: { code: true, label: true } } } },
      } }), db.studentBooking.count({ where }),
    ])
    res.json({ items, total, ...page })
  })
  router.post('/staff/checkouts/confirm', async (req, res) => {
    const input = confirmSchema.parse(req.body)
    const staffHostelId = await staffHostel(db, actor(res))
    const assignment = await db.counterStaffAssignment.findFirst({ where: { staff: { userId: actor(res).id }, counterId: input.counterId, canCheckIn: true }, include: { counter: true, staff: true } })
    if (!assignment || !staffHostelId) throw new ApiError(403, 'CHECKOUT_INVALID', 'A check-out capable counter assignment and hostel scope are required.')
    const saved = await write(async tx => {
      const prior = await tx.checkoutRecord.findFirst({ where: { OR: [{ idempotencyKey: input.idempotencyKey }, { bookingId: input.bookingId }] } })
      if (prior) {
        if (prior.bookingId !== input.bookingId || prior.idempotencyKey !== input.idempotencyKey) fail(409, 'An earlier checkout already exists for this reservation or idempotency key.')
        return prior
      }
      const booking = await tx.studentBooking.findUnique({ where: { id: input.bookingId }, include: { bed: { include: { room: { include: { floor: true } } } }, admission: true, phase: true } })
      if (!booking || booking.status !== 'CONFIRMED' || booking.cancelledAt || !booking.phaseId || !booking.admission || booking.admission.state !== 'CHECKED_IN') throw new ApiError(409, 'CHECKOUT_INVALID', 'A currently occupied confirmed reservation is required.')
      const hostelId = booking.bed.room.floor.hostelId
      if (hostelId !== staffHostelId || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || assignment.counter.phaseId !== booking.phaseId) fail(403, 'Reservation is outside your assigned hostel or phase.')
      if (new Date(input.departureAt) < booking.admission.checkedInAt!) fail(400, 'Departure time cannot precede physical admission.')
      const deadline = booking.phase?.checkoutDeadline ?? booking.endsAt
      if (new Date(input.departureAt) > deadline) {
        const approval = await tx.lateDepartureRequest.findFirst({ where: { bookingId: booking.id, status:'APPROVED', requestedDeparture:{gte:new Date(input.departureAt)} } })
        if (!approval) fail(409,'Departure is after the configured deadline and has no approved extension.')
        const future = await tx.studentBooking.findFirst({ where:{ bedId:booking.bedId,id:{not:booking.id},status:'CONFIRMED',cancelledAt:null,startsAt:{lt:new Date(input.departureAt)},endsAt:{gt:booking.endsAt} },select:{reference:true,startsAt:true} })
        if (future) fail(409,`Checkout cannot complete because the bed is allocated again at ${future.startsAt.toISOString()}.`)
      }
      const activeKeys = await tx.keyCustody.findMany({ where: { bookingId: booking.id, returnedAt: null }, select: { id: true, keyAsset: { select: { shared: true } } } })
      if (activeKeys.length && !input.exceptionalReason) fail(409, 'Reconcile all keys, or provide an authorized exception reason before recording departure.')
      if (input.exceptionalReason && !assignment.canVerify) fail(403, 'Your counter role cannot approve exceptional checkout.')
      const record = await tx.checkoutRecord.create({ data: { bookingId: booking.id, phaseId: booking.phaseId, admissionId: booking.admission.id, hostelId, bedId: booking.bedId,
        staffId: assignment.staffId, counterId: assignment.counterId, idempotencyKey: input.idempotencyKey, departureAt: new Date(input.departureAt), exceptionalReason: input.exceptionalReason,
        unresolvedKeys: activeKeys.length > 0, notes: input.notes } })
      await tx.physicalAdmission.update({ where: { id: booking.admission.id }, data: { state: 'CHECKED_OUT', notes: [booking.admission.notes, 'Physical departure recorded ' + input.departureAt].filter(Boolean).join('\n') } })
      await tx.checkoutRequest.updateMany({ where: { bookingId: booking.id }, data: { status: 'COMPLETED' } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, immersionId: booking.eventId, targetType: 'PHYSICAL_CHECKOUT', targetId: record.id, action: 'PHYSICAL_CHECKOUT_CONFIRMED', detail: { bookingId: booking.id, unresolvedKeys: activeKeys.length > 0 } } })
      const next = await tx.studentBooking.findFirst({ where: { bedId: booking.bedId, status: 'CONFIRMED', cancelledAt: null, startsAt: { gte: booking.endsAt }, id: { not: booking.id } }, orderBy: { startsAt: 'asc' }, select: { phaseId: true, phase: { select: { accommodationStart: true } } } })
      if (next?.phaseId && next.phase?.accommodationStart) {
        const plan = await tx.turnoverPlan.findFirst({ where: { fromPhaseId: booking.phaseId, toPhaseId: next.phaseId } })
        if (plan) {
          let task = await tx.turnoverTask.findFirst({ where: { planId: plan.id, bedId: booking.bedId } })
          if (!task) task = await tx.turnoverTask.create({ data: { planId: plan.id, bedId: booking.bedId, state: 'CLEANING_REQUIRED' } })
          else if (task.state === 'CHECKOUT_PENDING' || task.state === 'VACATED') task = await tx.turnoverTask.update({ where: { id: task.id }, data: { state: 'CLEANING_REQUIRED', updatedById: actor(res).id, reason: 'Physical departure verified.' } })
          const existingHousekeeping = await tx.housekeepingTask.findFirst({ where: { turnoverTaskId: task.id } })
          const configured = await tx.housekeepingChecklist.findFirst({ where: { hostelId, roomType: booking.bed.room.type, active: true }, orderBy: { updatedAt: 'desc' } })
            ?? await tx.housekeepingChecklist.findFirst({ where: { hostelId, roomType: null, active: true }, orderBy: { updatedAt: 'desc' } })
          if (!existingHousekeeping) await tx.housekeepingTask.create({ data: { phaseId: next.phaseId, hostelId, bedId: booking.bedId, turnoverTaskId: task.id, dueAt: next.phase.accommodationStart,
            requiredChecklist: configured?.items ?? ['Sweep floor','Remove waste','Inspect bed'], checklist: [] } })
        }
      }
      return record
    })
    res.status(201).json(saved)
  })
  router.post('/staff/key-returns', async (req, res) => {
    const input = keyReturnSchema.parse(req.body)
    const assignment = await db.counterStaffAssignment.findFirst({ where: { staff: { userId: actor(res).id }, counterId: input.counterId, canIssueKeys: true }, include: { counter: true, staff: true } })
    const hostelId = await staffHostel(db, actor(res))
    if (!assignment || !hostelId) throw new ApiError(403, 'CHECKOUT_INVALID', 'Key return requires an assigned key desk.')
    const saved = await write(async tx => {
      const prior = await tx.keyReturnEvent.findFirst({ where: { OR: [{ idempotencyKey: input.idempotencyKey }, { custodyId: input.custodyId }] } })
      if (prior) {
        if (prior.custodyId !== input.custodyId || prior.idempotencyKey !== input.idempotencyKey) fail(409, 'This key custody or idempotency key was already reconciled.')
        return prior
      }
      const custody = await tx.keyCustody.findUnique({
        where: { id: input.custodyId },
        include: {
          keyAsset: true,
          booking: { select: { phaseId: true, studentId: true, bed: { select: { room: { select: { floor: { select: { hostelId: true } } } } } } } },
        },
      })
      if (!custody || custody.returnedAt || custody.keyAsset.hostelId !== hostelId || custody.booking.bed.room.floor.hostelId !== hostelId || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || (assignment.counter.phaseId && custody.booking.phaseId !== assignment.counter.phaseId)) throw new ApiError(409, 'CHECKOUT_INVALID', 'Active key custody for this desk and hostel is required.')
      if (input.condition !== 'GOOD') {
        await tx.keyAsset.update({ where: { id: custody.keyAssetId }, data: { status: input.condition === 'LOST' ? 'LOST' : 'DAMAGED' } })
        await tx.assistanceCase.create({ data: { caseNumber: 'CS-' + randomUUID().slice(0,12).toUpperCase(), studentId: custody.booking.studentId, bookingId: custody.bookingId, phaseId: custody.booking.phaseId,
          hostelId, category: 'KEY_' + input.condition, priority: 2, summary: 'Key return exception: ' + input.condition, notes: input.notes } })
      } else await tx.keyAsset.update({ where: { id: custody.keyAssetId }, data: { status: 'AVAILABLE' } })
      const event = await tx.keyReturnEvent.create({ data: { custodyId: custody.id, staffId: assignment.staffId, counterId: assignment.counterId, condition: input.condition,
        returnedAt: new Date(input.returnedAt), idempotencyKey: input.idempotencyKey, notes: input.notes } })
      await tx.keyCustody.update({ where: { id: custody.id }, data: { ...(input.condition === 'MISSING' || input.condition === 'LOST' ? {} : { returnedAt: new Date(input.returnedAt) }), notes: [custody.notes, input.notes].filter(Boolean).join('\n') || null } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, targetType: 'KEY_CUSTODY', targetId: custody.id, action: 'KEY_RETURN_RECORDED', detail: { condition: input.condition } } })
      return event
    })
    res.status(201).json(saved)
  })
  router.post('/staff/key-transfers', async (req, res) => {
    const input = z.object({ counterId: idSchema, custodyId: idSchema, recipientBookingId: idSchema, acknowledged: z.literal(true), notes: z.string().trim().max(500).optional() }).strict().parse(req.body)
    const assignment = await db.counterStaffAssignment.findFirst({ where: { staff: { userId: actor(res).id }, counterId: input.counterId, canIssueKeys: true }, include: { counter: true, staff: true } })
    const hostelId = await staffHostel(db, actor(res))
    if (!assignment || !hostelId) throw new ApiError(403, 'CHECKOUT_INVALID', 'Key transfer requires an assigned key desk.')
    const transfer = await write(async tx => {
      const custody = await tx.keyCustody.findUnique({ where: { id: input.custodyId }, include: {
        keyAsset: true, booking: { select: { reference: true, phaseId: true, bed: { select: { roomId: true } } } },
      } })
      const recipient = await tx.studentBooking.findUnique({ where: { id: input.recipientBookingId }, include: {
        admission: true, bed: { include: { room: { include: { floor: true } } } },
      } })
      if (!custody || custody.returnedAt || !custody.keyAsset.shared || !recipient || recipient.status !== 'CONFIRMED' || recipient.admission?.state !== 'CHECKED_IN') fail(409, 'An active shared key and a physically admitted recipient are required.')
      if (custody.keyAsset.hostelId !== hostelId || recipient.bed.room.floor.hostelId !== hostelId || recipient.bed.roomId !== custody.booking.bed.roomId || recipient.phaseId !== custody.booking.phaseId || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || (assignment.counter.phaseId && assignment.counter.phaseId !== recipient.phaseId)) fail(403, 'The recipient must be a current occupant of this room and assigned phase.')
      const existing = await tx.keyCustody.findFirst({ where: { id: { not: custody.id }, keyAssetId: custody.keyAssetId, returnedAt: null } })
      if (existing) fail(409, 'This shared key already has another active custodian.')
      await tx.keyCustody.update({ where: { id: custody.id }, data: { returnedAt: businessNow(), notes: [custody.notes, 'Custody physically transferred to ' + recipient.reference, input.notes].filter(Boolean).join('\n') } })
      const next = await tx.keyCustody.create({ data: { keyAssetId: custody.keyAssetId, bookingId: recipient.id, admissionId: recipient.admission.id, studentId: recipient.studentId,
        issuedById: assignment.staffId, counterId: assignment.counterId, acknowledgedAt: businessNow(), notes: input.notes ?? 'Transferred from booking ' + custody.booking.reference } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, targetType: 'KEY_CUSTODY', targetId: next.id, action: 'SHARED_KEY_CUSTODY_TRANSFERRED', detail: { previousCustodyId: custody.id, recipientBookingId: recipient.id, acknowledged: true } } })
      return next
    })
    res.status(201).json(transfer)
  })

  router.get('/staff/housekeeping/tasks', async (req, res) => {
    const page = pageSchema.parse(req.query); const hostelId = await staffHostel(db, actor(res))
    if (!hostelId) return res.json({ items: [], total: 0, ...page })
    const where: Prisma.HousekeepingTaskWhereInput = { hostelId, ...(req.query.status ? { status: z.enum(['PENDING','ASSIGNED','IN_PROGRESS','PAUSED','SUBMITTED','INSPECTION_FAILED','COMPLETED','BLOCKED']).parse(req.query.status) } : {}) }
    const [items,total] = await db.$transaction([db.housekeepingTask.findMany({ where, skip: (page.page-1)*page.limit, take: page.limit, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }], include: { room: { select: { number: true } }, bed: { select: { label: true, room: { select: { number: true } } } }, phase: { select: { name: true } } } }), db.housekeepingTask.count({ where })])
    res.json({ items, total, ...page })
  })
  router.patch('/staff/housekeeping/tasks/:id', async (req, res) => {
    const taskId = idSchema.parse(req.params.id)
    const input = z.object({ action: z.enum(['accept','start','pause','submit','issue']), checklist: z.array(z.object({ label: z.string().min(1).max(120), done: z.boolean() })).optional(), reason: z.string().trim().min(3).max(1000).optional() }).strict().parse(req.body)
    const hostelId = await staffHostel(db, actor(res)); if (!hostelId) fail(403, 'No assigned hostel.')
    const staffProfile = await db.staffProfile.findUnique({ where: { userId: actor(res).id }, select: { id: true } })
    const task = await db.housekeepingTask.findFirst({ where: { id: taskId, hostelId } }); if (!task) throw new ApiError(404, 'CHECKOUT_INVALID', 'Housekeeping task not found.')
    const nextStatusByAction: Record<typeof input.action, HousekeepingStatus> = { accept: 'ASSIGNED', start: 'IN_PROGRESS', pause: 'PAUSED', submit: 'SUBMITTED', issue: 'BLOCKED' }
    const nextStatus = nextStatusByAction[input.action]
    if (!canTransitionHousekeeping(task.status, nextStatus)) fail(409, 'That housekeeping task transition is not allowed.')
    const checklist = input.checklist ?? task.checklist
    if (input.action === 'submit') {
      const required = task.requiredChecklist as string[]
      const checked = new Set((checklist as {label:string;done:boolean}[]).filter(item => item.done).map(item => item.label))
      if (required.some(label => !checked.has(label))) fail(409, 'Complete all required cleaning checklist items before submitting for inspection.')
    }
    const status = nextStatus
    const saved = await db.housekeepingTask.update({ where: { id: task.id }, data: { status, checklist: checklist as Prisma.InputJsonValue,
      assignedToId: input.action === 'accept' ? staffProfile?.id : task.assignedToId, startedAt: input.action === 'start' && !task.startedAt ? businessNow() : task.startedAt,
      completedAt: null, issue: input.action === 'pause' || input.action === 'issue' ? input.reason : task.issue } })
    await db.auditLog.create({ data: { actorId: actor(res).id, targetType: 'HOUSEKEEPING_TASK', targetId: task.id, action: 'HOUSEKEEPING_' + input.action.toUpperCase(), detail: { status } } })
    res.json(saved)
  })
  router.post('/staff/housekeeping/tasks/:id/inspect', async (req, res) => {
    const taskId = idSchema.parse(req.params.id)
    const input = z.object({ counterId: idSchema, approved: z.boolean(), reason: z.string().trim().min(3).max(500) }).strict().parse(req.body)
    const hostelId = await staffHostel(db, actor(res))
    const assignment = await db.counterStaffAssignment.findFirst({ where: { staff: { userId: actor(res).id }, counterId: input.counterId, canConfirmReadiness: true }, include: { counter: true, staff: true } })
    if (!hostelId || !assignment) fail(403, 'Inspection requires readiness approval permission at an assigned counter.')
    const saved = await write(async tx => {
      const task = await tx.housekeepingTask.findFirst({ where: { id: taskId, hostelId } })
      if (!task || task.status !== 'SUBMITTED') fail(409, 'Only submitted housekeeping tasks can be inspected.')
      if (!canTransitionHousekeeping(task.status, input.approved ? 'COMPLETED' : 'INSPECTION_FAILED')) fail(409, 'That inspection transition is not allowed.')
      if ((assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || (assignment.counter.phaseId && assignment.counter.phaseId !== task.phaseId)) fail(403, 'Task is outside your inspection scope.')
      const occupied = await tx.physicalAdmission.count({ where: { state: 'CHECKED_IN', ...(task.bedId ? { bedId: task.bedId } : { bed: { roomId: task.roomId! } }) } })
      if (occupied) fail(409, 'A current physical occupant prevents inspection approval.')
      const result = await tx.housekeepingTask.update({ where: { id: task.id }, data: { status: input.approved ? 'COMPLETED' : 'INSPECTION_FAILED', completedAt: input.approved ? businessNow() : null, issue: input.approved ? null : input.reason } })
      if (task.turnoverTaskId) await tx.turnoverTask.update({ where: { id: task.turnoverTaskId }, data: { state: input.approved ? 'READY' : 'MAINTENANCE_REQUIRED', reason: input.reason, updatedById: actor(res).id } })
      if (input.approved) await tx.roomReadiness.create({ data: { phaseId: task.phaseId, bedId: task.bedId, roomId: task.roomId, status: 'READY', reason: input.reason, confirmedById: assignment.staffId } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, targetType: 'HOUSEKEEPING_TASK', targetId: task.id, action: input.approved ? 'HOUSEKEEPING_INSPECTION_APPROVED' : 'HOUSEKEEPING_INSPECTION_FAILED', detail: { reason: input.reason } } })
      return result
    })
    res.json(saved)
  })
  router.post('/staff/room-condition', async (req, res) => {
    const input = z.object({ phaseId: idSchema, roomId: idSchema.optional(), bedId: idSchema.optional(), category: z.string().trim().min(2).max(80), severity: z.number().int().min(1).max(5).default(2), description: z.string().trim().min(5).max(2000) }).strict().refine(v => !!v.roomId !== !!v.bedId).parse(req.body)
    const hostelId = await staffHostel(db, actor(res)); if (!hostelId) fail(403, 'No assigned hostel.')
    const profile = await db.staffProfile.findUnique({ where: { userId: actor(res).id }, select: { id: true } })
    const roomId = input.roomId ?? (await db.bed.findFirst({ where: { id: input.bedId, room: { floor: { hostelId } } }, select: { roomId: true } }))?.roomId
    if (!roomId || !await db.room.findFirst({ where: { id: roomId, floor: { hostelId: hostelId! } } })) throw new ApiError(403, 'CHECKOUT_INVALID', 'Room is outside your assigned hostel.')
    const report = await write(async tx => {
      const saved = await tx.roomConditionReport.create({ data: { ...input, roomId, hostelId: hostelId!, reportedById: profile!.id } })
      if (input.severity >= 4) {
        const targetId = input.bedId ?? roomId!
        const kind = input.bedId ? 'BED' : 'ROOM'
        const open = await tx.maintenance.findFirst({ where: { kind, targetId, cancelledAt: null, OR: [{ endsAt: null }, { endsAt: { gt: businessNow() } }] } })
        if (!open) await tx.maintenance.create({ data: { kind, targetId, hostelId: hostelId!, ...(input.bedId ? { bedId: input.bedId } : { roomId }), state: 'MAINTENANCE', reason: input.category + ': ' + input.description, startsAt: businessNow() } })
      }
      await tx.auditLog.create({ data: { actorId: actor(res).id, targetType: 'ROOM_CONDITION', targetId: saved.id, action: 'ROOM_CONDITION_REPORTED', detail: { severity: input.severity } } })
      return saved
    })
    res.status(201).json(report)
  })
  return router
}
