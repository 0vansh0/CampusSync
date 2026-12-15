import { randomBytes } from 'node:crypto'
import express, { Router, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Prisma, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { createAuth } from './auth.js'
import { ApiError } from '../middleware/errors.js'
import { canMoveSupportTicket } from './support-rules.js'
import { collectSupportImages, readSupportImage, removeSupportImage, storeSupportImage, takeSupportImages } from './support-attachments.js'

const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) }).strict()
const ticketId = z.string().min(1).max(80)
const categories = ['BOOKING', 'ROOM_CHANGE', 'ELECTRICITY', 'WATER', 'PLUMBING', 'CLEANLINESS', 'FURNITURE', 'INTERNET', 'KEY_ACCESS', 'ROOM_ACCESS', 'DAMAGED_KEY', 'MAINTENANCE', 'OTHER_ACCOMMODATION', 'ARRIVAL', 'DEPARTURE', 'ACCESSIBILITY', 'ROOMMATE', 'OTHER'] as const
const accommodationCategories = ['ELECTRICITY', 'WATER', 'PLUMBING', 'CLEANLINESS', 'FURNITURE', 'INTERNET', 'KEY_ACCESS', 'ROOM_ACCESS', 'DAMAGED_KEY', 'MAINTENANCE', 'OTHER_ACCOMMODATION'] as const
const departmentCategories = [...accommodationCategories, 'ROOM_CHANGE', 'OTHER'] as const
const createInput = z.object({ category: z.enum(categories), subject: z.string().trim().min(4).max(160), body: z.string().trim().min(10).max(4000), bookingId: ticketId.optional(), requestedPriority: z.coerce.number().int().min(1).max(4).default(2), locationType: z.enum(['ALLOCATED_ROOM','COMMON_AREA','OTHER']).optional(), locationDescription: z.string().trim().max(240).optional(), hostelId: ticketId.optional() }).strict()
const messageInput = z.object({ body: z.string().trim().min(1).max(4000), internal: z.boolean().default(false) }).strict()
const statusInput = z.object({ status: z.enum(['ASSIGNED','IN_PROGRESS','WAITING_FOR_STUDENT','ESCALATED','RESOLVED','CLOSED','REOPENED']), assignedStaffId: ticketId.nullable().optional(), departmentId: ticketId.nullable().optional(), priority: z.number().int().min(1).max(4).optional(), confidential: z.boolean().optional(), note: z.string().trim().min(4).max(500) }).strict()
const departmentInput = z.object({ instituteId: ticketId, code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_-]+$/), name: z.string().trim().min(2).max(100), categories: z.array(z.enum(departmentCategories)).max(20), active: z.boolean().default(true) }).strict()
const actor = (res: { locals: { user?: { id: string; role: 'STUDENT'|'STAFF'|'ADMIN'; instituteId?: string | null } } }) => {
  const user = res.locals.user
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.')
  return user
}
const problem = (status: number, code: string, message: string) => new ApiError(status, code, message)
const adminInstitute = (res: Parameters<typeof actor>[0]) => {
  const instituteId = actor(res).instituteId
  if (actor(res).role !== 'ADMIN' || !instituteId) throw problem(403, 'ADMIN_INSTITUTE_SCOPE_REQUIRED', 'This administrator account has no institute assignment.')
  return instituteId
}
const supportBooking = { select: {
  id: true, reference: true, status: true,
  bed: { select: { label: true, room: { select: { number: true, floor: { select: { label: true, block: { select: { name: true } }, hostel: { select: { id: true, name: true } } } } } } } },
  admission: { select: { state: true, checkedInAt: true } },
} } satisfies Prisma.StudentBookingDefaultArgs
const studentAccommodationInclude = {
  phase: { select: { accommodationStart: true, accommodationEnd: true } },
  bed: { select: { label: true, room: { select: { number: true, floor: { select: { label: true, block: { select: { name: true } }, hostelId: true, hostel: { select: { name: true } } } } } } } },
  admission: { select: { state: true, checkedInAt: true } },
} satisfies Prisma.StudentBookingInclude
const ticketInclude = {
  student: { select: { registrationNo: true, user: { select: { id: true, name: true } } } },
  hostel: { select: { id: true, name: true, instituteId: true } }, phase: { select: { id: true, name: true } },
  booking: supportBooking,
  assignedStaff: { select: { id: true, user: { select: { name: true } } } },
  department: { select: { id: true, instituteId: true, code: true, name: true } },
  maintenanceTask: { select: { id: true, status: true, priority: true, assignedStaffId: true, dueAt: true, resolvedAt: true } },
  attachments: { select: { id: true, mediaType: true, byteSize: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.SupportTicketInclude
const audit = (db: Prisma.TransactionClient, actorId: string, action: string, ticketId: string, detail?: Prisma.InputJsonValue) => db.auditLog.create({ data: { actorId, action, targetType: 'SUPPORT_TICKET', targetId: ticketId, detail } })

export function createSupport(db: PrismaClient, auth: ReturnType<typeof createAuth>) {
  const router = Router()
  router.use(auth.authenticate)
  router.use(express.json({ limit: '32kb', inflate: false }))
  router.use('/student', auth.authorize('STUDENT'))
  router.use('/staff', auth.authorize('STAFF'))
  router.use('/admin', auth.authorize('ADMIN'))
  router.use(requireJson())
  const limiter = rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false, handler: (_req,_res,next) => next(new ApiError(429,'RATE_LIMITED','Too many support requests. Please try again shortly.')) })

  router.get('/admin/command-centre', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const query = z.object({ phaseId: ticketId.optional(), hostelId: ticketId.optional() }).strict().parse(req.query)
    const hostelIds = query.hostelId
      ? (await db.hostel.findMany({ where: { id: query.hostelId, instituteId }, select: { id: true } })).map(item => item.id)
      : (await db.hostel.findMany({ where: { instituteId }, select: { id: true } })).map(item => item.id)
    if (query.hostelId && !hostelIds.length) throw problem(404,'HOSTEL_NOT_FOUND','The selected hostel is unavailable to this account.')
    const phase = query.phaseId ? await db.immersionPhase.findFirst({ where: { id: query.phaseId, event: { programme: { instituteId } } }, select: { id: true, eventId: true } }) : null
    if (query.phaseId && !phase) throw problem(404,'PHASE_NOT_FOUND','Immersion phase was not found.')
    const phaseIds = phase ? [phase.id] : (await db.immersionPhase.findMany({ where: { event: { programme: { instituteId } } }, select: { id: true } })).map(item => item.id)
    const phaseFilter = { in: phaseIds }
    const now = new Date()
    const allocationWhere: Prisma.PhaseBedAllocationWhereInput = { active: true, phaseId: phaseFilter, ...(query.hostelId ? { bed: { room: { floor: { hostelId: query.hostelId } } } } : { bed: { room: { floor: { hostelId: { in: hostelIds } } } } }) }
    const bookingWhere: Prisma.StudentBookingWhereInput = { status: { in: ['HOLD','CONFIRMED'] }, cancelledAt: null, phaseId: phaseFilter, ...(query.hostelId ? { bed: { room: { floor: { hostelId: query.hostelId } } } } : {}) }
    const admissionWhere: Prisma.PhysicalAdmissionWhereInput = { state: 'CHECKED_IN', booking: { phaseId: phaseFilter }, ...(query.hostelId ? { bed: { room: { floor: { hostelId: query.hostelId } } } } : {}) }
    const [eligibleRows, attendance, accommodationRequests, releasedBedRows, confirmed, holds, waitlisted, reserves, expectedArrivals, occupied, checkedIn, checkedOut, outstandingKeys, housekeepingTotal, housekeepingDone, readiness, maintenance, assistance, tickets, assignedStaff] = await Promise.all([
      db.phaseEligibility.findMany({ where: { state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] }, phaseId: phaseFilter }, distinct: ['studentId'], select: { studentId: true } }),
      db.phaseRegistration.count({ where: { attendance: 'ATTENDING', phaseId: phaseFilter } }),
      db.phaseRegistration.count({ where: { accommodation: true, phaseId: phaseFilter } }),
      db.phaseBedAllocation.findMany({ where: allocationWhere, distinct: ['bedId'], select: { bedId: true } }),
      db.studentBooking.count({ where: { ...bookingWhere, status: 'CONFIRMED' } }),
      db.studentBooking.count({ where: { ...bookingWhere, status: 'HOLD', holdExpiresAt: { gt: now } } }),
      db.bookingWaitlistEntry.count({ where: { removedAt: null, phaseId: phaseFilter } }),
      db.phaseBedAllocation.count({ where: { ...allocationWhere, pool: { not: 'GENERAL' } } }),
      db.arrivalSlotReservation.count({ where: { cancelledAt: null, slot: { startsAt: { gte: now }, phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } } }),
      db.physicalAdmission.count({ where: admissionWhere }),
      db.physicalAdmission.count({ where: { state: 'CHECKED_IN', checkedInAt: { not: null }, booking: { phaseId: phaseFilter } } }),
      db.checkoutRecord.count({ where: { phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } }),
      db.keyCustody.count({ where: { returnedAt: null, booking: { phaseId: phaseFilter }, keyAsset: { hostelId: query.hostelId ?? { in: hostelIds } } } }),
      db.housekeepingTask.count({ where: { status: { not: 'COMPLETED' }, phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } }),
      db.housekeepingTask.count({ where: { status: 'COMPLETED', phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } }),
      db.roomReadiness.count({ where: { status: 'READY', phaseId: phaseFilter, OR: [{ room: { floor: { hostelId: query.hostelId ?? { in: hostelIds } } } }, { bed: { room: { floor: { hostelId: query.hostelId ?? { in: hostelIds } } } } }] } }),
      db.maintenance.count({ where: { hostelId: query.hostelId ?? { in: hostelIds }, cancelledAt: null, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }),
      db.assistanceCase.count({ where: { status: { in: ['OPEN','IN_PROGRESS','ESCALATED'] }, phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } }),
      db.supportTicket.count({ where: { status: { notIn: ['RESOLVED','CLOSED'] }, phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } }),
      db.staffProfile.count({ where: { hostelId: query.hostelId ?? { in: hostelIds }, user: { role: 'STAFF' } } }),
    ])
    const openMaintenanceTasks = await db.maintenanceTask.count({ where: { status: { notIn: ['RESOLVED','CANCELLED'] }, ticket: { phaseId: phaseFilter, hostelId: query.hostelId ?? { in: hostelIds } } } })
    res.json({ scope: { phaseId: phase?.id ?? null, eventId: phase?.eventId ?? null, hostelId: query.hostelId ?? null },
      metrics: { eligibleStudents: eligibleRows.length, confirmedAttendance: attendance, accommodationRequests, releasedPhysicalBeds: releasedBedRows.length,
        confirmedReservations: confirmed, activeHolds: holds, waitlistedStudents: waitlisted, protectedReserveBeds: reserves,
        expectedArrivals: expectedArrivals, physicalOccupancy: occupied, completedCheckIns: checkedIn,
        completedCheckouts: checkedOut, outstandingKeyCustody: outstandingKeys, housekeepingOpen: housekeepingTotal, housekeepingCompleted: housekeepingDone,
        roomsMarkedReady: readiness, activeMaintenanceRestrictions: maintenance, maintenanceTasksOpen: openMaintenanceTasks, openAssistanceCases: assistance, openSupportTickets: tickets, assignedStaff },
      calculationNote: 'A selected phase is the authoritative unit. Institute-wide student counts are distinct across phases; registration and booking totals are phase records and can include the same student in multiple phases. Released physical beds are distinct within the selected scope.' })
  })

  router.get('/admin/phases/:id/closure-check', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const id = ticketId.parse(req.params.id)
    const phase = await db.immersionPhase.findFirst({ where: { id, event: { programme: { instituteId } } }, select: { id: true, name: true, status: true, archivedAt: true } })
    if (!phase) throw problem(404,'PHASE_NOT_FOUND','Immersion phase was not found.')
    const [occupancy, checkoutRequests, outstandingKeys, activeHolds, waitlistOffers, exceptions, tickets, housekeeping, maintenance] = await Promise.all([
      db.physicalAdmission.count({ where: { state: 'CHECKED_IN', booking: { phaseId: id } } }),
      db.checkoutRequest.count({ where: { phaseId: id, status: { notIn: ['COMPLETED','WITHDRAWN'] } } }),
      db.keyCustody.count({ where: { returnedAt: null, booking: { phaseId: id } } }),
      db.studentBooking.count({ where: { phaseId: id, status: 'HOLD', holdExpiresAt: { gt: new Date() } } }),
      db.bookingWaitlistEntry.count({ where: { phaseId: id, removedAt: null } }),
      db.phaseEligibility.count({ where: { phaseId: id, state: 'PENDING_VERIFICATION', manual: true } }),
      db.supportTicket.count({ where: { phaseId: id, status: { notIn: ['RESOLVED','CLOSED'] } } }),
      db.housekeepingTask.count({ where: { phaseId: id, status: { not: 'COMPLETED' } } }),
      db.maintenance.count({ where: { hostel: { instituteId }, cancelledAt: null, startsAt: { lte: new Date() }, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] } }),
    ])
    const blockers = [occupancy && { key:'PHYSICAL_OCCUPANCY', count:occupancy }, outstandingKeys && { key:'OUTSTANDING_KEYS', count:outstandingKeys }, activeHolds && { key:'ACTIVE_HOLDS', count:activeHolds }].filter(Boolean)
    const warnings = [checkoutRequests && { key:'OPEN_CHECKOUT_REQUESTS', count:checkoutRequests }, waitlistOffers && { key:'WAITLIST_OFFERS', count:waitlistOffers }, exceptions && { key:'ELIGIBILITY_EXCEPTIONS', count:exceptions }, tickets && { key:'OPEN_SUPPORT_TICKETS', count:tickets }, housekeeping && { key:'HOUSEKEEPING_TASKS', count:housekeeping }, maintenance && { key:'ACTIVE_MAINTENANCE', count:maintenance }].filter(Boolean)
    res.json({ phase, blockers, warnings, canClose: blockers.length === 0, note: 'Read-only validation. This endpoint does not clear occupancy, cancel claims, close cases, or archive the phase.' })
  })

  router.get('/admin/departments', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const query = z.object({ instituteId: ticketId.optional(), includeInactive: z.enum(['true','false']).default('false') }).strict().parse(req.query)
    const items = await db.maintenanceDepartment.findMany({ where: { instituteId, ...(query.includeInactive === 'true' ? {} : { active: true }) }, orderBy: [{ name: 'asc' },{ id: 'asc' }], include: { staff: { where: { hostel: { instituteId } }, select: { id: true, hostelId: true, user: { select: { name: true } } }, orderBy: { user: { name: 'asc' } } }, _count: { select: { staff: { where: { hostel: { instituteId } } }, tasks: { where: { status: { notIn: ['RESOLVED','CANCELLED'] } } } } } } })
    res.json({ items })
  })
  router.get('/admin/department-staff', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    z.object({ instituteId: ticketId.optional() }).strict().parse(req.query)
    const rows = await db.staffProfile.findMany({ where: { hostel: { instituteId }, user: { role: 'STAFF' } }, select: { id: true, hostelId: true, departmentId: true, hostel: { select: { instituteId: true } }, user: { select: { name: true } } }, orderBy: { user: { name: 'asc' } }, take: 500 })
    const items = rows.flatMap(({ hostel, ...staff }) => hostel ? [{ ...staff, instituteId: hostel.instituteId }] : [])
    res.json({ items })
  })
  router.post('/admin/departments', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const input = departmentInput.parse(req.body)
    if (input.instituteId !== instituteId) throw problem(403,'INSTITUTE_SCOPE_VIOLATION','A department can only be created for your assigned institute.')
    const item = await db.$transaction(async tx => {
      const institute = await tx.institute.findFirst({ where: { id: input.instituteId, archivedAt: null }, select: { id: true } })
      if (!institute) throw problem(404,'INSTITUTE_NOT_FOUND','An active institute was not found.')
      const department = await tx.maintenanceDepartment.create({ data: input })
      await tx.auditLog.create({ data: { actorId: actor(res).id, action: 'MAINTENANCE_DEPARTMENT_CREATED', targetType: 'MAINTENANCE_DEPARTMENT', targetId: department.id, detail: { code: department.code, categories: department.categories } } })
      return department
    })
    res.status(201).json(item)
  })
  router.patch('/admin/departments/:id', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const id = ticketId.parse(req.params.id)
    const input = z.object({ name: z.string().trim().min(2).max(100).optional(), categories: z.array(z.enum(departmentCategories)).max(20).optional(), active: z.boolean().optional() }).strict().refine(value => Object.keys(value).length > 0).parse(req.body)
    const item = await db.$transaction(async tx => {
      const before = await tx.maintenanceDepartment.findFirst({ where: { id, instituteId } })
      if (!before) throw problem(404,'DEPARTMENT_NOT_FOUND','Maintenance department was not found.')
      const saved = await tx.maintenanceDepartment.update({ where: { id }, data: input })
      await tx.auditLog.create({ data: { actorId: actor(res).id, action: 'MAINTENANCE_DEPARTMENT_UPDATED', targetType: 'MAINTENANCE_DEPARTMENT', targetId: id, detail: { before: { name: before.name, active: before.active, categories: before.categories }, after: input } } })
      return saved
    })
    res.json(item)
  })
  router.patch('/admin/departments/:id/staff/:staffId', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    const departmentId = ticketId.parse(req.params.id)
    const staffId = ticketId.parse(req.params.staffId)
    const input = z.object({ assigned: z.boolean() }).strict().parse(req.body)
    const saved = await db.$transaction(async tx => {
      const [department, staff] = await Promise.all([
        tx.maintenanceDepartment.findFirst({ where: { id: departmentId, instituteId }, select: { id: true, instituteId: true } }),
        tx.staffProfile.findFirst({ where: { id: staffId, hostel: { instituteId } }, select: { id: true, hostel: { select: { instituteId: true } } } }),
      ])
      if (!department || !staff || staff.hostel?.instituteId !== department.instituteId) throw problem(404,'STAFF_OR_DEPARTMENT_NOT_FOUND','The staff member and department must belong to the same institute.')
      const updated = await tx.staffProfile.update({ where: { id: staffId }, data: { departmentId: input.assigned ? department.id : null }, select: { id: true, departmentId: true } })
      await tx.auditLog.create({ data: { actorId: actor(res).id, action: input.assigned ? 'MAINTENANCE_STAFF_ASSIGNED' : 'MAINTENANCE_STAFF_UNASSIGNED', targetType: 'STAFF_PROFILE', targetId: staffId, detail: { departmentId } } })
      return updated
    })
    res.json(saved)
  })
  router.get('/admin/maintenance/analytics', auth.authorize('ADMIN'), async (req,res) => {
    const instituteId = adminInstitute(res)
    z.object({ instituteId: ticketId.optional() }).strict().parse(req.query)
    const departments = await db.maintenanceDepartment.findMany({ where: { instituteId, active: true }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } })
    const items = await Promise.all(departments.map(async department => {
      const [open, assigned, inProgress, escalated, resolved, overdue, tasks] = await Promise.all([
        db.maintenanceTask.count({ where: { departmentId: department.id, status: 'OPEN' } }),
        db.maintenanceTask.count({ where: { departmentId: department.id, status: 'ASSIGNED' } }),
        db.maintenanceTask.count({ where: { departmentId: department.id, status: 'IN_PROGRESS' } }),
        db.maintenanceTask.count({ where: { departmentId: department.id, status: 'ESCALATED' } }),
        db.maintenanceTask.count({ where: { departmentId: department.id, status: 'RESOLVED' } }),
        db.maintenanceTask.count({ where: { departmentId: department.id, status: { notIn: ['RESOLVED','CANCELLED'] }, dueAt: { lt: new Date() } } }),
        db.maintenanceTask.findMany({ where: { departmentId: department.id, status: 'RESOLVED', resolvedAt: { not: null } }, select: { createdAt: true, resolvedAt: true }, take: 5000 }),
      ])
      const resolutionHours = tasks.flatMap(task => task.resolvedAt ? [(task.resolvedAt.getTime() - task.createdAt.getTime()) / 3_600_000] : [])
      return { ...department, open, assigned, inProgress, escalated, resolved, overdue, resolutionSampleSize: resolutionHours.length, meanResolutionHours: resolutionHours.length ? resolutionHours.reduce((sum,value) => sum + value,0) / resolutionHours.length : null }
    }))
    const [unassigned, totalOpen] = await Promise.all([
      db.maintenanceTask.count({ where: { departmentId: null, status: { notIn: ['RESOLVED','CANCELLED'] }, ticket: { hostel: { instituteId } } } }),
      db.maintenanceTask.count({ where: { status: { notIn: ['RESOLVED','CANCELLED'] }, ticket: { hostel: { instituteId } } } }),
    ])
    res.json({ items, unassigned, totalOpen, calculation: 'Open excludes resolved and cancelled. Overdue means dueAt is before current server time and task is not terminal. Mean resolution hours uses resolved tasks created within the query sample (maximum 5,000 per department); null means no resolved sample.' })
  })

  router.get('/admin/maintenance/tasks', auth.authorize('ADMIN'), async (req,res) => listMaintenanceTasks(req,res,db,'ADMIN',adminInstitute(res)))
  router.get('/staff/maintenance/tasks', auth.authorize('STAFF'), async (req,res) => listMaintenanceTasks(req,res,db,'STAFF'))
  router.patch('/staff/maintenance/tasks/:id', auth.authorize('STAFF'), async (req,res) => {
    const user = actor(res)
    const id = ticketId.parse(req.params.id)
    const input = z.object({ status: z.enum(['IN_PROGRESS','WAITING_FOR_STUDENT','ESCALATED','RESOLVED']), note: z.string().trim().min(4).max(1000) }).strict().parse(req.body)
    const staff = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true, hostelId: true, departmentId: true } })
    if (!staff?.hostelId) throw problem(403,'FORBIDDEN','Staff must have an assigned hostel to manage maintenance tasks.')
    const task = await db.maintenanceTask.findFirst({ where: { id, assignedStaffId: staff.id, ticket: { hostelId: staff.hostelId } }, include: { ticket: true } })
    if (!task || (task.departmentId && staff.departmentId !== task.departmentId)) throw problem(404,'TASK_NOT_FOUND','Assigned maintenance task was not found.')
    const allowed: Record<string, string[]> = { OPEN: ['IN_PROGRESS','ESCALATED'], ASSIGNED: ['IN_PROGRESS','WAITING_FOR_STUDENT','ESCALATED','RESOLVED'], IN_PROGRESS: ['WAITING_FOR_STUDENT','ESCALATED','RESOLVED'], WAITING_FOR_STUDENT: ['IN_PROGRESS','ESCALATED','RESOLVED'], ESCALATED: ['IN_PROGRESS','RESOLVED'], RESOLVED: [], CANCELLED: [] }
    if (!allowed[task.status].includes(input.status)) throw problem(409,'INVALID_TASK_TRANSITION',`A task cannot move from ${task.status} to ${input.status}.`)
    const updated = await db.$transaction(async tx => {
      const changed = await tx.maintenanceTask.updateMany({ where: { id, status: task.status, assignedStaffId: staff.id }, data: { status: input.status, ...(input.status === 'IN_PROGRESS' && !task.startedAt ? { startedAt: new Date() } : {}), ...(input.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}) } })
      if (!changed.count) throw problem(409,'TASK_CHANGED','The task changed in another request. Refresh and retry.')
      await tx.supportMessage.create({ data: { ticketId: task.ticketId, authorId: user.id, body: input.note, internal: input.status !== 'WAITING_FOR_STUDENT' } })
      const targetTicketStatus = input.status === 'RESOLVED' ? 'RESOLVED' : input.status === 'ESCALATED' ? 'ESCALATED' : input.status
      if (targetTicketStatus !== task.ticket.status && canMoveSupportTicket(task.ticket.status,targetTicketStatus as typeof task.ticket.status)) {
        await tx.supportTicket.update({ where: { id: task.ticketId }, data: { status: targetTicketStatus as typeof task.ticket.status, ...(targetTicketStatus === 'RESOLVED' ? { resolvedAt: new Date() } : {}), updatedAt: new Date() } })
        await tx.supportTicketHistory.create({ data: { ticketId: task.ticketId, actorId: user.id, from: task.ticket.status, to: targetTicketStatus as typeof task.ticket.status, note: 'Maintenance task status changed.' } })
      }
      await tx.auditLog.create({ data: { actorId: user.id, action: 'MAINTENANCE_TASK_UPDATED', targetType: 'MAINTENANCE_TASK', targetId: id, detail: { from: task.status, to: input.status } } })
      return tx.maintenanceTask.findUniqueOrThrow({ where: { id }, include: { department: true, ticket: { include: ticketInclude } } })
    })
    res.json(updated)
  })

  router.get('/student/tickets', async (req, res) => {
    const user = actor(res)
    const page = pageSchema.parse(req.query)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    if (!student) throw problem(404,'STUDENT_PROFILE_NOT_FOUND','Student profile was not found.')
    const where = { studentId: student.id }
    const [items,total] = await db.$transaction([
      db.supportTicket.findMany({ where, skip: (page.page-1)*page.limit, take: page.limit, orderBy: [{ updatedAt: 'desc' },{ id:'asc' }], include: { hostel: true, phase: { select: { name: true } }, assignedStaff: { select: { user: { select: { name: true } } } }, _count: { select: { messages: { where: { internal: false } } } } } }),
      db.supportTicket.count({ where }),
    ])
    res.json({ items, total, ...page })
  })

  router.get('/student/issue-hostels', async (_req,res) => {
    const user = actor(res)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { batch: { select: { programme: { select: { instituteId: true } } } } } })
    if (!student) throw problem(404,'STUDENT_PROFILE_NOT_FOUND','Student profile was not found.')
    const items = await db.hostel.findMany({ where: { instituteId: student.batch.programme.instituteId, status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' }, take: 100 })
    res.json({ items })
  })

  router.post('/student/tickets', limiter, collectSupportImages, async (req,res) => {
    const user = actor(res)
    const input = createInput.parse(req.body)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true, batch: { select: { programme: { select: { instituteId: true } } } } } })
    if (!student) throw problem(404,'STUDENT_PROFILE_NOT_FOUND','Student profile was not found.')
    const accommodationIssue = accommodationCategories.includes(input.category as typeof accommodationCategories[number])
    const locationType = input.locationType ?? (accommodationIssue ? 'ALLOCATED_ROOM' : undefined)
    const booking = input.bookingId
      ? await db.studentBooking.findFirst({ where: { id: input.bookingId, studentId: student.id, status: 'CONFIRMED', cancelledAt: null }, include: studentAccommodationInclude })
      : accommodationIssue && locationType !== 'COMMON_AREA' ? await findStudentAccommodation(db, student.id) : null
    if (input.bookingId && !booking) throw problem(404,'BOOKING_NOT_FOUND','A confirmed booking belonging to you was not found.')
    if (locationType === 'ALLOCATED_ROOM' && !booking) throw problem(409,'CURRENT_ACCOMMODATION_REQUIRED','A current confirmed accommodation is required to report an allocated-room issue.')
    let commonHostel: { id: string; name: string } | null = null
    if (locationType === 'COMMON_AREA') {
      const hostelId = input.hostelId ?? booking?.bed.room.floor.hostelId
      if (!hostelId) throw problem(400,'HOSTEL_REQUIRED','Choose a configured hostel for a common-area issue.')
      commonHostel = await db.hostel.findFirst({ where: { id: hostelId, instituteId: student.batch.programme.instituteId, status: 'ACTIVE' }, select: { id: true, name: true } })
      if (!commonHostel) throw problem(404,'HOSTEL_NOT_FOUND','The selected common-area location is unavailable.')
    }
    if (locationType === 'COMMON_AREA' && input.bookingId) throw problem(400,'INVALID_ISSUE_LOCATION','Common-area reports must not include a room reservation identifier.')
    if (locationType === 'ALLOCATED_ROOM' && input.hostelId) throw problem(400,'INVALID_ISSUE_LOCATION','Allocated-room details are resolved from your reservation.')
    if (locationType === 'OTHER' && (input.hostelId || input.bookingId)) throw problem(400,'INVALID_ISSUE_LOCATION','A general location must not include a hostel or room identifier.')
    const reference = 'CS-' + randomBytes(5).toString('hex').toUpperCase()
    const uploads = takeSupportImages(req)
    const phaseContext = booking ? { eventId: booking.eventId, phaseId: booking.phaseId } : commonHostel ? await findEligibleIssuePhase(db, student.id) : null
    const reportHostelId = booking?.bed.room.floor.hostelId ?? commonHostel?.id
    const routedDepartments = accommodationIssue && reportHostelId ? await db.maintenanceDepartment.findMany({ where: { instituteId: student.batch.programme.instituteId, active: true, categories: { has: input.category } }, take: 2, select: { id: true } }) : []
    const departmentId = routedDepartments.length === 1 ? routedDepartments[0].id : null
    const stored = [] as Awaited<ReturnType<typeof storeSupportImage>>[]
    try {
      for (const image of uploads) stored.push(await storeSupportImage(image))
      const created = await db.$transaction(async tx => {
        const ticket = await tx.supportTicket.create({ data: { reference, studentId: student.id, category: input.category, subject: input.subject,
          studentRequestedPriority: input.requestedPriority, issueLocationType: locationType, issueLocationDescription: input.locationDescription,
          issueHostelName: booking?.bed.room.floor.hostel.name ?? commonHostel?.name, issueBlockName: booking?.bed.room.floor.block?.name,
          issueFloorLabel: booking?.bed.room.floor.label, issueRoomNumber: booking?.bed.room.number, issueBedLabel: booking?.bed.label,
          issueAdmissionState: booking?.admission?.state,
          departmentId,
          ...(phaseContext ? { eventId: phaseContext.eventId, phaseId: phaseContext.phaseId } : {}),
          ...(booking ? { bookingId: booking.id, hostelId: booking.bed.room.floor.hostelId } : commonHostel ? { hostelId: commonHostel.id } : {}),
          ...(accommodationIssue ? { maintenanceTask: { create: { departmentId, priority: 2 } } } : {}),
          ...(stored.length ? { attachments: { create: stored.map(image => ({ uploadedById: user.id, storageKey: image.storageKey, mediaType: image.mediaType, byteSize: image.byteSize })) } } : {}) }, include: ticketInclude })
        await tx.supportMessage.create({ data: { ticketId: ticket.id, authorId: user.id, body: input.body } })
        await tx.supportTicketHistory.create({ data: { ticketId: ticket.id, actorId: user.id, to: 'OPEN', note: 'Ticket submitted by student.' } })
        await audit(tx,user.id,'SUPPORT_TICKET_CREATED',ticket.id,{ category: input.category, attachmentCount: stored.length, locationType: locationType ?? null, routedDepartment: departmentId !== null })
        return ticket
      })
      res.status(201).json(created)
    } catch (error) {
      await Promise.all(stored.map(image => removeSupportImage(image.storageKey)))
      throw error
    }
  })

  router.get(['/student/tickets/:id/attachments/:attachmentId','/staff/tickets/:id/attachments/:attachmentId','/admin/tickets/:id/attachments/:attachmentId'], async (req,res) => {
    const user = actor(res)
    const ticket = await scopedTicket(db,user,ticketId.parse(req.params.id))
    const attachment = ticket && await db.supportAttachment.findFirst({ where: { id: ticketId.parse(req.params.attachmentId), ticketId: ticket.id }, select: { storageKey: true, mediaType: true } })
    if (!attachment) throw problem(404,'ATTACHMENT_NOT_FOUND','Photo not found.')
    const bytes = await readSupportImage(attachment.storageKey)
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Disposition',`inline; filename="support-photo.${attachment.mediaType === 'image/jpeg' ? 'jpg' : attachment.mediaType.split('/')[1]}"`)
    res.type(attachment.mediaType).send(bytes)
  })

  router.get('/student/tickets/:id', async (req,res) => {
    const user = actor(res)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    const item = student && await db.supportTicket.findFirst({ where: { id: ticketId.parse(req.params.id), studentId: student.id }, include: { ...ticketInclude, messages: { where: { internal: false }, orderBy: { createdAt: 'asc' }, include: { author: { select: { name: true, role: true } } } }, history: { orderBy: { createdAt: 'asc' }, select: { from: true, to: true, note: true, createdAt: true } } } })
    if (!item) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
    res.json(item)
  })

  router.post('/student/tickets/:id/messages', limiter, async (req,res) => {
    const user = actor(res)
    const input = messageInput.omit({ internal: true }).parse(req.body)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    if (!student) throw problem(404,'STUDENT_PROFILE_NOT_FOUND','Student profile was not found.')
    const result = await db.$transaction(async tx => {
      const ticket = await tx.supportTicket.findFirst({ where: { id: ticketId.parse(req.params.id), studentId: student.id } })
      if (!ticket) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
      if (ticket.status === 'CLOSED') throw problem(409,'TICKET_CLOSED','Reopen this ticket before replying.')
      const message = await tx.supportMessage.create({ data: { ticketId: ticket.id, authorId: user.id, body: input.body } })
      await tx.supportTicket.update({ where: { id: ticket.id }, data: { updatedAt: new Date() } })
      if (ticket.status === 'WAITING_FOR_STUDENT') {
        await tx.supportTicket.update({ where: { id: ticket.id }, data: { status: 'REOPENED' } })
        await tx.supportTicketHistory.create({ data: { ticketId: ticket.id, actorId: user.id, from: ticket.status, to: 'REOPENED', note: 'Student replied.' } })
        await tx.maintenanceTask.updateMany({ where: { ticketId: ticket.id, status: 'WAITING_FOR_STUDENT' }, data: { status: 'IN_PROGRESS' } })
      }
      await audit(tx,user.id,'SUPPORT_TICKET_MESSAGE_ADDED',ticket.id)
      return message
    })
    res.status(201).json(result)
  })

  router.post('/student/tickets/:id/reopen', limiter, async (req,res) => {
    const user = actor(res)
    const input = z.object({ reason: z.string().trim().min(4).max(500) }).strict().parse(req.body)
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    if (!student) throw problem(404,'STUDENT_PROFILE_NOT_FOUND','Student profile was not found.')
    const id = ticketId.parse(req.params.id)
    const updated = await db.$transaction(async tx => {
      const ticket = await tx.supportTicket.findFirst({ where: { id, studentId: student.id } })
      if (!ticket) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
      const closedAt = ticket.closedAt ?? ticket.resolvedAt
      if (!['CLOSED','RESOLVED'].includes(ticket.status) || !closedAt || Date.now() - closedAt.getTime() > 14 * 86_400_000) throw problem(409,'REOPEN_NOT_ALLOWED','This ticket is not eligible to reopen. Contact the support desk for further help.')
      if (!canMoveSupportTicket(ticket.status,'REOPENED')) throw problem(409,'INVALID_TICKET_TRANSITION','This ticket cannot be reopened.')
      const changed = await tx.supportTicket.updateMany({ where: { id, status: ticket.status }, data: { status: 'REOPENED', resolvedAt: null, closedAt: null } })
      if (!changed.count) throw problem(409,'TICKET_CHANGED','The ticket changed in another request. Refresh and retry.')
      await tx.supportTicketHistory.create({ data: { ticketId: id, actorId: user.id, from: ticket.status, to: 'REOPENED', note: input.reason } })
      await tx.maintenanceTask.updateMany({ where: { ticketId: id, status: 'RESOLVED' }, data: { status: 'IN_PROGRESS', resolvedAt: null } })
      await audit(tx,user.id,'SUPPORT_TICKET_REOPENED',id,{ reason: input.reason })
      return tx.supportTicket.findUniqueOrThrow({ where: { id }, include: ticketInclude })
    })
    res.json(updated)
  })

  router.get('/admin/tickets', async (req,res) => listTickets(req,res,db,'ADMIN',adminInstitute(res)))
  router.get('/staff/tickets', async (req,res) => listTickets(req,res,db,'STAFF'))
  router.get(['/admin/tickets/:id','/staff/tickets/:id'], async (req,res) => {
    const user = actor(res)
    const id = ticketId.parse(req.params.id)
    const item = await scopedTicket(db,user,id)
    if (!item) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
    const includeInternal = user.role === 'ADMIN' || (user.role === 'STAFF' && item.assignedStaffId === (await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true } }))?.id)
    res.json({ ...item, messages: await db.supportMessage.findMany({ where: { ticketId: id, ...(includeInternal ? {} : { internal: false }) }, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, name: true, role: true } } } }), history: user.role === 'STUDENT' ? undefined : await db.supportTicketHistory.findMany({ where: { ticketId: id }, orderBy: { createdAt: 'asc' } }) })
  })
  router.post(['/admin/tickets/:id/messages','/staff/tickets/:id/messages'], async (req,res) => {
    const user = actor(res)
    const input = messageInput.parse(req.body)
    const item = await scopedTicket(db,user,ticketId.parse(req.params.id))
    if (!item) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
    if (input.internal && user.role === 'STUDENT') throw problem(403,'FORBIDDEN','Internal notes are not available to students.')
    const message = await db.$transaction(async tx => {
      const saved = await tx.supportMessage.create({ data: { ticketId: item.id, authorId: user.id, body: input.body, internal: input.internal } })
      await tx.supportTicket.update({ where: { id: item.id }, data: { updatedAt: new Date(), ...(!input.internal && !item.firstResponseAt ? { firstResponseAt: new Date() } : {}) } })
      await audit(tx,user.id,input.internal ? 'SUPPORT_INTERNAL_NOTE_ADDED' : 'SUPPORT_REPLY_ADDED',item.id)
      return saved
    })
    res.status(201).json(message)
  })
  router.patch(['/admin/tickets/:id','/staff/tickets/:id'], async (req,res) => {
    const user = actor(res)
    const input = statusInput.parse(req.body)
    const id = ticketId.parse(req.params.id)
    const ticket = await scopedTicket(db,user,id)
    if (!ticket) throw problem(404,'TICKET_NOT_FOUND','Support ticket was not found.')
    if (user.role === 'STAFF' && input.assignedStaffId !== undefined) throw problem(403,'FORBIDDEN','Only administrators can reassign support tickets.')
    if (user.role === 'STAFF' && input.departmentId !== undefined) throw problem(403,'FORBIDDEN','Only administrators can route tickets to departments.')
    if (user.role === 'STAFF' && input.confidential !== undefined) throw problem(403,'FORBIDDEN','Only administrators can change confidential case access.')
    const departmentId = input.departmentId !== undefined ? input.departmentId : ticket.departmentId
    if (departmentId) {
      const studentContext = ticket.hostel ? null : await db.studentProfile.findUnique({ where: { id: ticket.studentId }, select: { batch: { select: { programme: { select: { instituteId: true } } } } } })
      const instituteId = ticket.hostel?.instituteId ?? studentContext?.batch.programme.instituteId
      const department = instituteId ? await db.maintenanceDepartment.findFirst({ where: { id: departmentId, instituteId, active: true }, select: { id: true, categories: true } }) : null
      if (!department || !department.categories.includes(ticket.category)) throw problem(400,'INVALID_DEPARTMENT','Choose an active department configured for this issue category and institute.')
    }
    const targetStaffId = input.assignedStaffId !== undefined ? input.assignedStaffId : ticket.assignedStaffId
    if (input.assignedStaffId) {
      const target = await db.staffProfile.findUnique({ where: { id: input.assignedStaffId }, select: { hostelId: true, departmentId: true } })
      if (!target || !ticket.hostelId || target.hostelId !== ticket.hostelId) throw problem(400,'INVALID_ASSIGNMENT','Assign staff with matching hostel scope.')
      if (departmentId && target.departmentId !== departmentId) throw problem(400,'INVALID_ASSIGNMENT','The staff member must be assigned to the selected department first.')
    }
    if (input.departmentId !== undefined && targetStaffId) {
      const target = await db.staffProfile.findUnique({ where: { id: targetStaffId }, select: { departmentId: true, hostelId: true } })
      if (!target || target.departmentId !== departmentId || !ticket.hostelId || target.hostelId !== ticket.hostelId) throw problem(400,'INVALID_ASSIGNMENT','The current staff assignment does not match the selected department and hostel.')
    }
    if (!canMoveSupportTicket(ticket.status,input.status)) throw problem(409,'INVALID_TICKET_TRANSITION',`A ticket cannot move from ${ticket.status} to ${input.status}.`)
    const updated = await db.$transaction(async tx => {
      const changed = await tx.supportTicket.updateMany({ where: { id, status: ticket.status }, data: {
        status: input.status, priority: input.priority, confidential: input.confidential,
        ...(input.assignedStaffId !== undefined ? { assignedStaffId: input.assignedStaffId } : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}), ...(input.status === 'CLOSED' ? { closedAt: new Date() } : {}),
      } })
      if (!changed.count) throw problem(409,'TICKET_CHANGED','The ticket changed in another request. Refresh and retry.')
      await tx.supportTicketHistory.create({ data: { ticketId: id, actorId: user.id, from: ticket.status, to: input.status, note: input.note } })
      const taskStatus = input.status === 'ASSIGNED' ? 'ASSIGNED' : ['IN_PROGRESS','REOPENED'].includes(input.status) ? 'IN_PROGRESS' : input.status === 'WAITING_FOR_STUDENT' ? 'WAITING_FOR_STUDENT' : input.status === 'ESCALATED' ? 'ESCALATED' : ['RESOLVED','CLOSED'].includes(input.status) ? 'RESOLVED' : undefined
      if (taskStatus) await tx.maintenanceTask.updateMany({ where: { ticketId: id, status: { not: 'CANCELLED' } }, data: { status: taskStatus, priority: input.priority ?? undefined, departmentId: departmentId ?? null, assignedStaffId: targetStaffId ?? null, ...(taskStatus === 'IN_PROGRESS' ? { startedAt: new Date() } : {}), ...(taskStatus === 'RESOLVED' ? { resolvedAt: new Date() } : {}) } })
      await audit(tx,user.id,'SUPPORT_TICKET_UPDATED',id,{ from: ticket.status, to: input.status, assignedStaffId: input.assignedStaffId ?? null, priority: input.priority ?? null })
      return tx.supportTicket.findUniqueOrThrow({ where: { id }, include: ticketInclude })
    })
    res.json(updated)
  })

  return router
}

async function listTickets(req: Request, res: Response, db: PrismaClient, role: 'ADMIN'|'STAFF', instituteId?: string) {
  const user = actor(res)
  const query = pageSchema.extend({ status: z.enum(['OPEN','ASSIGNED','IN_PROGRESS','WAITING_FOR_STUDENT','ESCALATED','RESOLVED','CLOSED','REOPENED']).optional(), hostelId: ticketId.optional(), phaseId: ticketId.optional(), q: z.string().trim().max(80).optional() }).strict().parse(req.query)
  const staff = role === 'STAFF' ? await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true, hostelId: true } }) : null
  if (role === 'STAFF' && (!staff || !staff.hostelId)) throw problem(403,'FORBIDDEN','Staff must have an assigned hostel to access support requests.')
  if (staff && query.hostelId && query.hostelId !== staff.hostelId) throw problem(403,'FORBIDDEN','This hostel is outside your assignment.')
  const filters: Prisma.SupportTicketWhereInput[] = []
  if (role === 'ADMIN' && instituteId) filters.push({ OR: [{ hostel: { instituteId } }, { phase: { event: { programme: { instituteId } } } }, { student: { batch: { programme: { instituteId } } } }] })
  if (query.q) filters.push({ OR: [{ reference: { contains: query.q, mode: 'insensitive' } }, { subject: { contains: query.q, mode: 'insensitive' } }] })
  const where: Prisma.SupportTicketWhereInput = {
    status: query.status, phaseId: query.phaseId, hostelId: staff ? staff.hostelId : query.hostelId,
    ...(staff ? { assignedStaffId: staff.id, confidential: false } : {}),
    ...(filters.length ? { AND: filters } : {}),
  }
  const [items,total] = await db.$transaction([
    db.supportTicket.findMany({ where, skip: (query.page-1)*query.limit, take: query.limit, orderBy: [{ priority:'desc' },{ createdAt:'asc' },{ id:'asc' }], include: { ...ticketInclude, _count: { select: { messages: { where: { internal: false } } } } } }),
    db.supportTicket.count({ where }),
  ])
  res.json({ items, total, page: query.page, limit: query.limit })
}

async function listMaintenanceTasks(req: Request, res: Response, db: PrismaClient, role: 'ADMIN'|'STAFF', instituteId?: string) {
  const user = actor(res)
  const query = pageSchema.extend({ status: z.enum(['OPEN','ASSIGNED','IN_PROGRESS','WAITING_FOR_STUDENT','ESCALATED','RESOLVED','CANCELLED']).optional(), departmentId: ticketId.optional(), hostelId: ticketId.optional(), phaseId: ticketId.optional(), q: z.string().trim().max(80).optional() }).strict().parse(req.query)
  const staff = role === 'STAFF' ? await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true, hostelId: true, departmentId: true } }) : null
  if (role === 'STAFF' && (!staff?.hostelId || !staff.departmentId)) throw problem(403,'FORBIDDEN','Staff must have an assigned hostel and maintenance department to access tasks.')
  if (staff && query.hostelId && query.hostelId !== staff.hostelId) throw problem(403,'FORBIDDEN','This hostel is outside your assignment.')
  if (staff && query.departmentId && query.departmentId !== staff.departmentId) throw problem(403,'FORBIDDEN','This department is outside your assignment.')
  const where: Prisma.MaintenanceTaskWhereInput = {
    status: query.status, departmentId: staff ? staff.departmentId : query.departmentId,
    ...(staff ? { assignedStaffId: staff.id, ticket: { hostelId: staff.hostelId } } : {
      ticket: { ...(instituteId ? { OR: [{ hostel: { instituteId } }, { phase: { event: { programme: { instituteId } } } }, { student: { batch: { programme: { instituteId } } } }] } : {}), ...(query.hostelId ? { hostelId: query.hostelId } : {}), ...(query.phaseId ? { phaseId: query.phaseId } : {}), ...(query.q ? { AND: [{ OR: [{ subject: { contains: query.q, mode: 'insensitive' } }, { reference: { contains: query.q, mode: 'insensitive' } }] }] } : {}) },
    }),
  }
  const [items,total] = await db.$transaction([
    db.maintenanceTask.findMany({ where, skip: (query.page-1)*query.limit, take: query.limit, orderBy: [{ priority: 'desc' },{ dueAt: 'asc' },{ createdAt: 'asc' },{ id: 'asc' }], include: {
      department: { select: { id: true, code: true, name: true } }, assignedStaff: { select: { id: true, user: { select: { name: true } } } },
      ticket: { select: { id: true, reference: true, subject: true, category: true, priority: true, studentRequestedPriority: true, issueLocationType: true, issueLocationDescription: true, issueHostelName: true, issueBlockName: true, issueFloorLabel: true, issueRoomNumber: true, issueBedLabel: true, issueAdmissionState: true, createdAt: true, updatedAt: true, hostel: { select: { id: true, name: true } }, phase: { select: { name: true } }, student: { select: { registrationNo: true, user: { select: { name: true } } } }, booking: { select: { reference: true } } } },
    } }),
    db.maintenanceTask.count({ where }),
  ])
  res.json({ items, total, page: query.page, limit: query.limit })
}

async function findStudentAccommodation(db: PrismaClient, studentId: string) {
  const rows = await db.studentBooking.findMany({
    where: { studentId, status: 'CONFIRMED', cancelledAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 20,
    include: studentAccommodationInclude,
  })
  const now = Date.now()
  rows.sort((a,b) => {
    const aCurrent = !!a.phase && now >= a.phase.accommodationStart.getTime() && now <= a.phase.accommodationEnd.getTime()
    const bCurrent = !!b.phase && now >= b.phase.accommodationStart.getTime() && now <= b.phase.accommodationEnd.getTime()
    return Number(b.admission?.state === 'CHECKED_IN') - Number(a.admission?.state === 'CHECKED_IN') || Number(bCurrent) - Number(aCurrent) || b.createdAt.getTime() - a.createdAt.getTime()
  })
  return rows[0] ?? null
}

async function findEligibleIssuePhase(db: PrismaClient, studentId: string) {
  const rows = await db.phaseEligibility.findMany({ where: { studentId, state: { in: ['ELIGIBLE','MANUALLY_APPROVED'] }, phase: { status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] } } }, select: { phaseId: true, phase: { select: { eventId: true, accommodationStart: true, accommodationEnd: true } } }, orderBy: [{ evaluatedAt: 'desc' }, { phaseId: 'asc' }], take: 30 })
  const now = Date.now()
  rows.sort((a,b) => {
    const aCurrent = now >= a.phase.accommodationStart.getTime() && now <= a.phase.accommodationEnd.getTime()
    const bCurrent = now >= b.phase.accommodationStart.getTime() && now <= b.phase.accommodationEnd.getTime()
    if (aCurrent !== bCurrent) return Number(bCurrent) - Number(aCurrent)
    const aFuture = a.phase.accommodationStart.getTime() >= now
    const bFuture = b.phase.accommodationStart.getTime() >= now
    if (aFuture !== bFuture) return Number(bFuture) - Number(aFuture)
    return aFuture ? a.phase.accommodationStart.getTime() - b.phase.accommodationStart.getTime() : b.phase.accommodationEnd.getTime() - a.phase.accommodationEnd.getTime()
  })
  return rows[0] ? { eventId: rows[0].phase.eventId, phaseId: rows[0].phaseId } : null
}

async function scopedTicket(db: PrismaClient, user: { id: string; role: 'STUDENT'|'STAFF'|'ADMIN'; instituteId?: string | null }, id: string) {
  const where: Prisma.SupportTicketWhereInput = { id }
  if (user.role === 'STUDENT') {
    const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    if (!student) return null
    where.studentId = student.id
  } else if (user.role === 'STAFF') {
    const staff = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true, hostelId: true } })
    if (!staff?.hostelId) return null
    where.assignedStaffId = staff.id
    where.hostelId = staff.hostelId
    where.confidential = false
  } else if (user.role === 'ADMIN') {
    if (!user.instituteId) return null
    where.OR = [
      { hostel: { instituteId: user.instituteId } },
      { phase: { event: { programme: { instituteId: user.instituteId } } } },
      { student: { batch: { programme: { instituteId: user.instituteId } } } },
    ]
  }
  return db.supportTicket.findFirst({ where, include: ticketInclude })
}

function requireJson() { return (req: Request, _res: Response, next: (error?: unknown) => void) => {
  if (req.method !== 'GET' && !req.is('application/json') && !(req.method === 'POST' && req.path === '/student/tickets' && req.is('multipart/form-data'))) return next(new ApiError(415,'UNSUPPORTED_MEDIA_TYPE','Send a JSON request body.'))
  next()
} }
