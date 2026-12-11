import express, { Router } from 'express'
import Busboy from 'busboy'
import { randomUUID } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { createAuth } from '../auth.js'
import { ApiError } from '../../middleware/errors.js'
import { inventoryWrite, locate, type Actor, type Db } from '../inventory/core.js'
import { csv, csvType, maxFileSize, parseUpload, tableTemplate, xlsxType } from '../inventory/files.js'
import { staffHostel } from '../inventory/read.js'
import { id, parse } from '../inventory/validation.js'
import { academicList, academicResources, academicSave, studentSearch, studentValues, updateStudent } from './academic.js'
import { accommodationCategoryAudit } from './accommodation-category-audit.js'
import { auditEvent, draftSchema, eligibleStates, eventById, instant, lifecycle, pageSchema, pagination, policySchema, pools, problem, scope, terminal, text } from './model.js'
import { eligibilityCandidates, liveCapacity } from './release.js'
import { confirmStudents, planStudents, studentExample, studentHeaders } from './student-import.js'
import { allStudentBookings, availableBeds, bookingConfirmationInput, bookingIdSchema, cancelBooking, confirmHold, createHold, createPhaseBookingHold, confirmPhaseBooking, joinWaitlist, leaveWaitlist, joinPhaseWaitlist, leavePhaseWaitlist, mapBookingConflict, phaseAvailability, studentBookings } from './booking.js'
import { answerInvitation, createGroup, createJoinCode, currentGroup, groupRecommendations, inviteByRoll, pendingInvitations, setGroupPreferences } from './groups.js'
import { createWindow, lifecycleInput, notify, publicEvent, publish, register, registerInput, releasePreview, saveDraft, studentAccess, studentDetail, transition } from './service.js'
import { createPhase, evaluatePhaseRoster, listPhases, phaseTransition, phaseIdSchema, phaseRegistrationInput, recalculatePhaseRoster, recalculateStudentEligibility, registerPhase, setPhaseEligibility, studentPhase, studentPhases, transitionPhase, updatePhase } from './phases.js'
import { phaseInventoryPreview, releasePhaseInventory } from './phase-inventory.js'
import { businessNow, demoClockState, setDemoClock } from './business-clock.js'
import { authorizedCounter, checkInInput, counterInput, createPdf, delayInput, issueDigitalPass, keyIssueInput, passIdSchema, passMetadata, readinessInput, reportArrivalDelay, reserveArrivalSlot, revokeBookingPasses, slotInput, verifyPassToken, checkInReservation } from './arrival.js'
import { createCheckoutOperations } from './checkout.js'
import { acceptRoomInvitation, createRoomInvitation, listRoomCoordination, previewRoomInvitation, revokeRoomInvitation } from './roommates.js'
import { createRoomChangeRequest, createRoomSwap, decideRoomChange, decideRoomSwap, executeRoomChange, listAdminAccommodationRequests, listMyAccommodationRequests, previewRoomSwapInvitation, proposeRoomChange, respondToRoomChange, respondToRoomSwap, respondToRoomSwapInvitation } from './accommodation-requests.js'
import { offerNextPhaseWaitlist, resolveWaitlistOffer, setWaitlistEntryStatus, setWaitlistPriority } from './waitlist.js'
import { blockRoommate, discoverRoommates, feedbackComments, feedbackInput, feedbackSummary, getRoommatePreferences, listFeedbackStays, listRoommateConnections, reportRoommate, requestRoommateConnection, respondRoommateConnection, roommatePreferenceInput, saveRoommatePreferences, submitStayFeedback } from './roommate-social.js'

const actor = (locals: { user?: Actor }) => locals.user!
const studentNotificationWhere = (userId: string): Prisma.NotificationWhereInput => ({
  userId,
  OR: [
    { event: { eligibility: { some: { student: { userId }, state: { in: [...eligibleStates] } } } } },
    { event: { phases: { some: { eligibility: { some: { student: { userId }, state: { in: [...eligibleStates] } } } } } } },
  ],
})
const readPage = (query: unknown) => parse(pageSchema, query)
const file = express.raw({ type: [csvType, xlsxType], limit: maxFileSize, inflate: false })
const studentFile: express.RequestHandler = (req, res, next) => {
  const contentType = req.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (contentType === csvType || contentType === xlsxType) return file(req, res, next)
  if (!contentType?.startsWith('multipart/form-data')) return next(new ApiError(415, 'UNSUPPORTED_FILE_TYPE', 'Upload a CSV or XLSX file using its file content type or multipart form field named “file”.'))
  let parser: ReturnType<typeof Busboy>
  try { parser = Busboy({ headers: req.headers, limits: { fileSize: maxFileSize, files: 1, fields: 4, parts: 5, fieldSize: 2048 } }) }
  catch { return next(new ApiError(400, 'INVALID_FILE', 'The multipart upload is malformed or has no boundary.')) }
  let fileSeen = false
  let failed = false
  let uploadType: string | undefined
  let fileBytes = 0
  const chunks: Buffer[] = []
  const fail = (message: string) => {
    if (failed) return
    failed = true
    next(new ApiError(400, 'INVALID_FILE', message))
  }
  parser.on('file', (field, stream, info) => {
    if (fileSeen || field !== 'file') { stream.resume(); fail('Send exactly one file using the multipart field named “file”.'); return }
    fileSeen = true
    const extension = (info.filename ?? '').toLowerCase().split('.').pop()
    const declaredType = info.mimeType.toLowerCase()
    if (extension === 'csv' && [csvType, 'text/plain', 'application/octet-stream', 'application/vnd.ms-excel'].includes(declaredType)) uploadType = csvType
    else if (extension === 'xlsx' && [xlsxType, 'application/octet-stream', 'application/zip'].includes(declaredType)) uploadType = xlsxType
    else { stream.resume(); fail('The uploaded filename and content type must identify a .csv or .xlsx file.'); return }
    stream.on('data', (chunk: Buffer) => { fileBytes += chunk.length; if (fileBytes <= maxFileSize) chunks.push(chunk) })
    stream.on('limit', () => fail('The uploaded file exceeds the 1 MiB limit.'))
  })
  parser.on('filesLimit', () => fail('Upload one CSV or XLSX file at a time.'))
  parser.on('fieldsLimit', () => fail('The multipart upload contains too many form fields.'))
  parser.on('partsLimit', () => fail('The multipart upload contains too many parts.'))
  parser.on('error', () => fail('The multipart upload is incomplete or malformed.'))
  parser.on('close', () => {
    if (failed) return
    if (!fileSeen || !uploadType || !fileBytes) { fail('Choose a non-empty CSV or XLSX file in the “file” field.'); return }
    req.body = Buffer.concat(chunks, fileBytes)
    res.locals.studentImportFileType = uploadType
    next()
  })
  req.pipe(parser)
}
const pageResult = <T,>(items: T[], total: number, page: z.output<typeof pageSchema>) => ({ items, total, ...page })
const eventOrder = [{ startsAt: 'desc' as const }, { id: 'asc' as const }]
const studentView = { user: { select: { name: true, email: true, isDemo: true } }, batch: { include: { programme: true, cohort: true } }, semester: true } as const
const allocationView = { bed: { select: { label: true, room: { select: {
  number: true, floor: { select: { label: true, block: { select: { name: true } }, hostel: { select: { id: true, name: true } } } },
} } } } } as const
const groupBedSelect = { label: true, room: { select: { number: true, floor: { select: { label: true, hostel: { select: { id: true, name: true } } } } } } } as const

async function allocations(db: PrismaClient, eventId: string, page: z.output<typeof pageSchema>, hostelId?: string) {
  const where: Prisma.ImmersionBedAllocationWhereInput = { eventId, active: true, ...(hostelId ? { bed: { room: { floor: { hostelId } } } } : {}) }
  const [items, total] = await db.$transaction([
    db.immersionBedAllocation.findMany({ where, ...pagination(page), orderBy: [{ category: 'asc' }, { id: 'asc' }], include: allocationView }),
    db.immersionBedAllocation.count({ where }),
  ])
  return pageResult(items, total, page)
}

const eventQuery = pageSchema.extend({
  q: z.string().trim().max(80).optional(), programmeId: id.optional(), batchId: id.optional(), semesterId: id.optional(),
  status: z.enum(lifecycle).optional(), from: instant.optional(), to: instant.optional(),
  category: z.enum(['PRIMARY','HISTORICAL','TESTING','ALL']).default('PRIMARY'),
}).strict()
const eventCategory = z.enum(['PRIMARY','HISTORICAL','TESTING','ALL'])
const categoryWhere = (category: z.infer<typeof eventCategory>): Prisma.ImmersionEventWhereInput => category === 'HISTORICAL'
  ? { OR: [{ name: { startsWith: 'Synthetic Semester 1 · Historical immersion' } }, { name: { startsWith: 'Synthetic Semester 2 · Historical immersion' } }] }
  : category === 'TESTING'
    ? { AND: [{ name: { startsWith: 'Synthetic ' } }, { NOT: { OR: [
      { name: { startsWith: 'Synthetic Semester 1 · Historical immersion' } },
      { name: { startsWith: 'Synthetic Semester 2 · Historical immersion' } },
    ] } }] }
    : category === 'PRIMARY' ? { NOT: { name: { startsWith: 'Synthetic ' } } } : {}

export function createImmersions(db: PrismaClient, auth: ReturnType<typeof createAuth>, testMode = false, developmentMode = false) {
  const router = Router()
  router.use(auth.authenticate)
  router.use(express.json({ limit: '1mb', inflate: false }))
  router.use('/operations', createCheckoutOperations(db, auth))
  const admin = Router()
  admin.use(auth.authorize('ADMIN'))
  admin.get('/gate/operations/:idempotencyKey', async (req, res) => {
    const input = parse(z.object({ idempotencyKey: z.string().uuid(), counterId: id }).strict(), { idempotencyKey: req.params.idempotencyKey, counterId: req.query.counterId })
    const counter = await db.checkInCounter.findUnique({ where: { id: input.counterId }, select: { id: true, status: true } })
    if (!counter) throw problem('Operational counter not found.', 404)
    const [admission, checkout, custody, keyReturn] = await Promise.all([
      db.physicalAdmission.findFirst({ where: { idempotencyKey: input.idempotencyKey, counterId: input.counterId }, select: { state: true, checkedInAt: true, booking: { select: { reference: true } } } }),
      db.checkoutRecord.findFirst({ where: { idempotencyKey: input.idempotencyKey, counterId: input.counterId }, select: { departureAt: true, booking: { select: { reference: true } } } }),
      db.keyCustody.findFirst({ where: { idempotencyKey: input.idempotencyKey, counterId: input.counterId }, select: { acknowledgedAt: true, booking: { select: { reference: true } } } }),
      db.keyReturnEvent.findFirst({ where: { idempotencyKey: input.idempotencyKey, counterId: input.counterId }, select: { returnedAt: true, custody: { select: { booking: { select: { reference: true } } } } } }),
    ])
    const result = admission
      ? { operation: admission.state === 'CHECKED_IN' ? 'Physical admission' : 'Admission verification', reference: admission.booking.reference, committedAt: admission.checkedInAt }
      : checkout ? { operation: 'Physical departure', reference: checkout.booking.reference, committedAt: checkout.departureAt }
        : custody ? { operation: 'Key handover', reference: custody.booking.reference, committedAt: custody.acknowledgedAt }
          : keyReturn ? { operation: 'Key return', reference: keyReturn.custody.booking.reference, committedAt: keyReturn.returnedAt } : null
    await db.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'STAFF_OPERATION', targetId: input.idempotencyKey, action: 'STAFF_OPERATION_SUPERVISOR_RECONCILED', detail: { counterId: input.counterId, status: result ? 'COMMITTED' : 'NOT_COMMITTED' } } })
    res.json(result ? { status: 'COMMITTED', ...result } : { status: 'NOT_COMMITTED' })
  })
  admin.get('/accommodation-requests', async (req, res) => {
    const query = parse(z.object({ phaseId: id.optional(), requestId: id.optional(), type: z.enum(['waitlist','changes','swaps']).optional(), status: z.enum(['WAITING','OFFER_PENDING','OFFER_ACCEPTED','OFFER_DECLINED','OFFER_EXPIRED','ALLOCATED','CANCELLED','INELIGIBLE','CLOSED','PENDING','ACCEPTED','DECLINED','EXPIRED','SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','COMPLETED','REJECTED','CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','AWAITING_EXECUTION','CONFLICT_REVIEW']).optional(), hostelId: id.optional(), category: z.string().trim().max(40).optional(), q: z.string().trim().max(80).optional() }).strict(), req.query)
    res.json(await listAdminAccommodationRequests(db, query))
  })
  admin.get('/roommate-reports', async (req,res) => {
    const query=parse(z.object({status:z.enum(['OPEN','REVIEWING','CLOSED']).optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict(),req.query)
    const where=query.status?{status:query.status}:{}
    const [items,total]=await Promise.all([db.roommateReport.findMany({where,orderBy:{createdAt:'desc'},skip:(query.page-1)*query.limit,take:query.limit,select:{id:true,category:true,details:true,status:true,createdAt:true,reporter:{select:{user:{select:{name:true}}}},subject:{select:{user:{select:{name:true}}}}}}),db.roommateReport.count({where})])
    res.json({items,total,page:query.page,limit:query.limit})
  })
  admin.patch('/roommate-reports/:reportId',async(req,res)=>{
    const input=parse(z.object({status:z.enum(['REVIEWING','CLOSED'])}).strict(),req.body)
    const reportId=parse(id,req.params.reportId)
    const updated=await db.roommateReport.updateMany({where:{id:reportId,status:{in:['OPEN','REVIEWING']}},data:{status:input.status}})
    if(!updated.count) throw problem('Open roommate safety report not found.',404)
    await db.auditLog.create({data:{actorId:actor(res.locals).id,targetType:'ROOMMATE_REPORT',targetId:reportId,action:'ROOMMATE_REPORT_STATUS_UPDATED',detail:{status:input.status}}})
    res.json({id:reportId,status:input.status})
  })
  admin.get('/feedback/summary',async(req,res)=>{
    const query=parse(z.object({phaseId:id.optional(),hostelId:id.optional()}).strict(),req.query)
    res.json(await feedbackSummary(db,query))
  })
  admin.get('/feedback/comments',async(req,res)=>{
    const query=parse(z.object({phaseId:id.optional(),hostelId:id.optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict(),req.query)
    const summary=await feedbackSummary(db,query)
    if(summary.suppressed) return res.json({items:[],total:0,page:query.page,limit:query.limit,suppressed:true,minimumResponses:summary.minimumResponses})
    const [items,total]=await Promise.all([
      feedbackComments(db,query),
      db.stayFeedback.count({where:{comments:{not:null},...(query.phaseId?{phaseId:query.phaseId}:{}),...(query.hostelId?{hostelId:query.hostelId}:{})}}),
    ])
    res.json({items,total,page:query.page,limit:query.limit,suppressed:false,minimumResponses:summary.minimumResponses})
  })
  admin.get('/accommodation-requests/phases', async (_req, res) => {
    const items = await db.immersionPhase.findMany({ where: { event: { managed: true }, status: { notIn: ['DRAFT','CANCELLED','ARCHIVED'] } }, select: { id: true, name: true, accommodationStart: true, accommodationEnd: true, event: { select: { name: true } } }, orderBy: [{ accommodationStart: 'desc' }, { name: 'asc' }], take: 200 })
    res.json({ items })
  })
  admin.get('/accommodation-requests/stats', async (req, res) => {
    const query = parse(z.object({ phaseId: id.optional() }).strict(), req.query)
    const where = query.phaseId ? { phaseId: query.phaseId } : {}
    const activeStatuses = ['SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','CONFLICT_REVIEW'] as const
    const swapActive = ['CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','CONFLICT_REVIEW'] as const
    const [waiting, offers, pendingOffers, accepted, expired, allocated, changes, swaps, completedChanges, rejectedChanges] = await Promise.all([
      db.bookingWaitlistEntry.count({ where: { ...where, status: 'WAITING', removedAt: null } }),
      db.waitlistOffer.count({ where: query.phaseId ? { phaseId: query.phaseId } : {} }),
      db.waitlistOffer.count({ where: { ...(query.phaseId ? { phaseId: query.phaseId } : {}), status: 'PENDING' } }),
      db.waitlistOffer.count({ where: { ...(query.phaseId ? { phaseId: query.phaseId } : {}), status: 'ACCEPTED' } }),
      db.waitlistOffer.count({ where: { ...(query.phaseId ? { phaseId: query.phaseId } : {}), status: 'EXPIRED' } }),
      db.bookingWaitlistEntry.count({ where: { ...where, status: 'ALLOCATED' } }),
      db.roomChangeRequest.count({ where: { ...where, status: { in: [...activeStatuses] } } }),
      db.roomSwapRequest.count({ where: { ...where, status: { in: [...swapActive] } } }),
      db.roomChangeRequest.count({ where: { ...where, status: 'COMPLETED' } }),
      db.roomChangeRequest.count({ where: { ...where, status: 'REJECTED' } }),
    ])
    res.json({ waiting, pendingOffers, acceptedOffers: accepted, expiredOffers: expired, allocated, activeRoomChanges: changes, activeRoomSwaps: swaps, completedRoomChanges: completedChanges, rejectedRoomChanges: rejectedChanges,
      offerAcceptanceRate: offers ? accepted / offers : null })
  })
  admin.post('/accommodation-requests/room-changes/:requestId/decision', async (req, res) => {
    const input = parse(z.object({ status: z.enum(['UNDER_REVIEW','MORE_INFO_REQUIRED','APPROVED','REJECTED']), reason: text(500) }).strict(), req.body)
    res.json(await write(tx => decideRoomChange(tx, parse(id, req.params.requestId), actor(res.locals).id, input.status, input.reason)))
  })
  admin.post('/accommodation-requests/room-changes/:requestId/propose', async (req, res) => {
    const input = parse(z.object({ bedId: id, reason: text(500) }).strict(), req.body)
    res.json(await write(tx => proposeRoomChange(tx, parse(id, req.params.requestId), input.bedId, actor(res.locals).id, input.reason)))
  })
  admin.post('/accommodation-requests/room-changes/:requestId/execute', async (req, res) => {
    const input = parse(z.object({ reason: text(500) }).strict(), req.body)
    res.json(await write(tx => executeRoomChange(tx, parse(id, req.params.requestId), actor(res.locals).id, input.reason)))
  })
  admin.post('/accommodation-requests/room-swaps/:requestId/decision', async (req, res) => {
    const input = parse(z.object({ approve: z.boolean(), reason: text(500) }).strict(), req.body)
    res.json(await write(tx => decideRoomSwap(tx, parse(id, req.params.requestId), actor(res.locals).id, input.approve, input.reason)))
  })
  admin.post('/accommodation-requests/waitlist/:entryId/status', async (req, res) => {
    const input = parse(z.object({ status: z.enum(['CANCELLED','CLOSED']), reason: text(500) }).strict(), req.body)
    res.json(await write(tx => setWaitlistEntryStatus(tx, parse(id, req.params.entryId), input.status, actor(res.locals).id, input.reason)))
  })
  admin.post('/accommodation-requests/waitlist/:entryId/priority', async (req, res) => {
    const input = parse(z.object({ priority: z.number().int().min(-100).max(100), reason: text(500) }).strict(), req.body)
    res.json(await write(tx => setWaitlistPriority(tx, parse(id, req.params.entryId), input.priority, actor(res.locals).id, input.reason)))
  })
  admin.post('/phases/:phaseId/waitlist/offer-next', async (req, res) => {
    res.json(await write(tx => offerNextPhaseWaitlist(tx, parse(id, req.params.phaseId))))
  })
  const limited = rateLimit({ windowMs: 60_000, limit: testMode ? 500 : 45, standardHeaders: true, legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many immersion operations. Try again in a minute.')) })
  const groupLimited = rateLimit({ windowMs: 60_000, limit: testMode ? 500 : 30, standardHeaders: true, legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many roommate group operations. Try again in a minute.')) })
  router.use('/admin', admin)

  if (developmentMode) {
    admin.get('/demo-clock', (_req, res) => res.json(demoClockState()))
    admin.put('/demo-clock', async (req, res) => {
      const input = parse(z.object({ now: instant.nullable() }).strict(), req.body)
      const state = setDemoClock(input.now)
      await db.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'DEMO_BUSINESS_CLOCK', targetId: 'development-clock', action: 'DEMO_BUSINESS_CLOCK_CHANGED', detail: { now: input.now } } })
      res.json(state)
    })
  }
  const write = <T,>(fn: (transaction: Db) => Promise<T>) => inventoryWrite(db, fn)

  admin.get('/arrival/hostels', async (_req, res) => {
    res.json({ items: await db.hostel.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' }, take: 200 }) })
  })
  admin.get('/arrival/staff-directory', async (_req, res) => {
    const items = await db.staffProfile.findMany({ where: { user: { role: 'STAFF' } }, select: { id: true, hostelId: true, user: { select: { name: true, email: true } } }, orderBy: { user: { name: 'asc' } }, take: 500 })
    res.json({ items })
  })
  admin.get('/arrival/rooms', async (req, res) => {
    const query = parse(z.object({ hostelId: id }).strict(), req.query)
    const items = await db.room.findMany({ where: { floor: { hostelId: query.hostelId }, status: 'ACTIVE' }, select: { id: true, number: true, floor: { select: { label: true, hostel: { select: { name: true } } } } }, orderBy: [{ floor: { label: 'asc' } }, { number: 'asc' }], take: 500 })
    res.json({ items })
  })

  for (const resource of academicResources) {
    const path = '/academic/' + resource
    admin.get(path, async (req, res) => {
      const { q, archived, page, limit } = parse(pageSchema.extend({ q: z.string().max(80).optional(), archived: z.literal('true').optional() }).strict(), req.query)
      const records = await academicList(db, resource, q, (page - 1) * limit, limit + 1, archived === 'true')
      res.json({ items: records.slice(0, limit), page, limit, hasNext: records.length > limit })
    })
    for (const [method, status] of [['post', 201], ['patch', 200], ['delete', 200]] as const) {
      admin[method](path + (method === 'post' ? '' : '/:id'), async (req, res) => {
        const key = req.params.id === undefined ? undefined : parse(id, req.params.id)
        const record = await write(async tx => {
          const saved = await academicSave(tx, resource, req.body, key, method === 'delete')
          await tx.auditLog.create({ data: { actorId: actor(res.locals).id, action: 'ACADEMIC_' + method.toUpperCase(), targetType: resource, targetId: saved.id } })
          return saved
        })
        res.status(status).json(record)
      })
    }
  }

  admin.get('/students', async (req, res) => {
    const query = parse(pageSchema.extend({ q: z.string().max(80).optional(), batchId: id.optional() }).strict(), req.query)
    const where = { ...studentSearch(query.q), batchId: query.batchId }
    const [items, total] = await db.$transaction([
      db.studentProfile.findMany({ where, ...pagination(query), include: studentView, orderBy: [{ registrationNo: 'asc' }, { id: 'asc' }] }),
      db.studentProfile.count({ where }),
    ])
    res.json(pageResult(items, total, { page: query.page, limit: query.limit }))
  })
  admin.get('/accommodation/category-audit', async (_req, res) => {
    const report = await accommodationCategoryAudit(db)
    await db.auditLog.create({ data: { actorId: actor(res.locals).id, action: 'HOSTEL_CATEGORY_AUDIT_VIEWED', targetType: 'ACCOMMODATION_CATEGORY_AUDIT', detail: { counts: report.counts } } })
    res.json(report)
  })
  admin.patch('/students/:id', async (req, res) => {
    const key = parse(id, req.params.id)
    const data = parse(studentValues, req.body)
    res.json(await write(async tx => {
      const prior = await tx.studentProfile.findUnique({ where: { id: key }, select: { accommodationCategory: true } })
      const saved = await updateStudent(tx, key, data)
      const eligibility = await recalculateStudentEligibility(tx, key)
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, action: 'STUDENT_UPDATED', targetType: 'STUDENT', targetId: key, detail: eligibility } })
      if (prior && prior.accommodationCategory !== saved.accommodationCategory) await tx.auditLog.create({ data: { actorId: actor(res.locals).id,
        action: 'STUDENT_ACCOMMODATION_CATEGORY_CORRECTED', targetType: 'STUDENT', targetId: key,
        detail: { from: prior.accommodationCategory, to: saved.accommodationCategory, confidential: true } } })
      return saved
    }))
  })
  admin.get('/students/:id', async (req, res) => {
    const record = await db.studentProfile.findUnique({ where: { id: parse(id, req.params.id) }, include: studentView })
    if (!record) throw problem('Student not found.', 404)
    res.json(record)
  })
  admin.get('/students/:id/history', async (req, res) => {
    const page = readPage(req.query)
    const where = { studentId: parse(id, req.params.id) }
    const [items, total] = await db.$transaction([
      db.studentAcademicHistory.findMany({ where, ...pagination(page), include: { programme: true, batch: true, semester: true }, orderBy: { startedAt: 'desc' } }),
      db.studentAcademicHistory.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  admin.post('/student-imports/file', limited, studentFile, async (req, res) => {
    res.json(await parseUpload(req.body, res.locals.studentImportFileType ?? req.get('content-type')?.split(';')[0].toLowerCase()))
  })
  admin.get('/student-imports/template/:format', async (req, res) => {
    const format = parse(z.enum(['csv','xlsx']), req.params.format)
    res.attachment('campussync-students.' + format).type(format === 'csv' ? csvType : xlsxType).send(await tableTemplate(format, studentHeaders, studentExample, 'Students'))
  })
  admin.post('/student-imports/preview', limited, async (req, res) => {
    const { token, issues, summary, records } = await planStudents(db, req.body)
    res.json({ token, issues, summary, rows: records.slice(0, 100).map(({ row, existing }) => ({ ...row, action: existing ? 'UPDATE' : 'CREATE' })) })
  })
  admin.post('/student-imports/confirm', limited, async (req, res) => {
    try { res.json(await write(tx => confirmStudents(tx, actor(res.locals).id, req.body))) }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ApiError(409, 'DUPLICATE_STUDENT', 'A roll number or email address was imported by another request. Refresh the preview before confirming.')
      throw error
    }
  })
  admin.post('/student-imports/errors', async (req, res) => {
    const errors = parse(z.array(z.object({ line: z.number().int(), message: text(3000) }).strict()).max(500), req.body)
    res.attachment('campussync-student-errors.csv').type(csvType).send(csv([['row','error'], ...errors.map(row => [row.line, row.message])]))
  })
  admin.get('/student-imports/history', async (req, res) => {
    const page = readPage(req.query)
    const [items, total] = await db.$transaction([
      db.studentImport.findMany({ ...pagination(page), select: { id: true, summary: true, createdAt: true, actor: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
      db.studentImport.count(),
    ])
    res.json(pageResult(items, total, page))
  })

  admin.get('/dashboard', async (req, res) => {
    const category = eventCategory.default('PRIMARY').parse(req.query.category)
    const eventScope: Prisma.ImmersionEventWhereInput = { managed: true, ...categoryWhere(category) }
    const now = businessNow()
    const [statuses, registered, confirmed, legacyReleased, legacyReserves, phaseReleased, phaseReserves, legacyWindows, phaseWindows, capacity] = await Promise.all([
      db.immersionEvent.groupBy({ by: ['status'], where: eventScope, _count: true }),
      db.immersionRegistration.count({ where: { event: eventScope } }), db.immersionRegistration.count({ where: { event: eventScope, attendance: 'ATTENDING' } }),
      db.immersionBedAllocation.count({ where: { active: true, event: { ...eventScope, status: { notIn: [...terminal] } } } }),
      db.immersionBedAllocation.count({ where: { active: true, pool: { not: 'GENERAL' }, event: { ...eventScope, status: { notIn: [...terminal] } } } }),
      db.phaseBedAllocation.count({ where: { active: true, phase: { status: { notIn: [...terminal] }, event: { ...eventScope, status: { notIn: [...terminal] } } } } }),
      db.phaseBedAllocation.count({ where: { active: true, pool: { not: 'GENERAL' }, phase: { status: { notIn: [...terminal] }, event: { ...eventScope, status: { notIn: [...terminal] } } } } }),
      db.bookingWindow.count({ where: { endsAt: { gt: now }, event: { ...eventScope, status: { notIn: [...terminal] } } } }),
      db.immersionPhase.count({ where: { bookingOpen: { lte: now }, bookingClose: { gt: now }, status: { notIn: [...terminal] }, event: { ...eventScope, status: { notIn: [...terminal] } } } }),
      db.$queryRaw<Array<{ bookable: number; conflicts: number; shortages: number }>>`
        WITH active AS (SELECT e.id,"expectedAttendance" FROM "ImmersionEvent" e WHERE e.managed AND e."releasedAt" IS NOT NULL
          AND e.status NOT IN ('COMPLETED','ARCHIVED','CANCELLED')
          ${category === 'PRIMARY' ? Prisma.sql`AND e.name NOT LIKE 'Synthetic %'` : category === 'HISTORICAL' ? Prisma.sql`AND (e.name LIKE 'Synthetic Semester 1 · Historical immersion%' OR e.name LIKE 'Synthetic Semester 2 · Historical immersion%')` : category === 'TESTING' ? Prisma.sql`AND e.name LIKE 'Synthetic %' AND e.name NOT LIKE 'Synthetic Semester 1 · Historical immersion%' AND e.name NOT LIKE 'Synthetic Semester 2 · Historical immersion%'` : Prisma.empty}),
        legacy_beds AS (
          SELECT a."eventId",a.category,count(*) FILTER(WHERE a.pool='GENERAL' AND NOT a.conflicted)::int AS general,
            count(*) FILTER(WHERE a.conflicted)::int AS conflicts
          FROM "ImmersionAllocationOperational" a JOIN active e ON e.id=a."eventId" GROUP BY a."eventId",a.category
        ), legacy_demand AS (
          SELECT e.id AS "eventId",upper(s."accommodationCategory") AS category,
            count(*) FILTER (WHERE r.attendance='ATTENDING' AND r.accommodation)::int AS requests
          FROM active e JOIN "ImmersionEligibility" m ON m."eventId"=e.id AND m.state IN ('ELIGIBLE','MANUALLY_APPROVED')
          JOIN "StudentProfile" s ON s.id=m."studentId"
          LEFT JOIN "ImmersionRegistration" r ON r."eventId"=m."eventId" AND r."studentId"=m."studentId"
          WHERE NOT EXISTS (SELECT 1 FROM "ImmersionPhase" p WHERE p."eventId"=e.id)
          GROUP BY e.id,upper(s."accommodationCategory")
        ), phase_beds AS (
          SELECT p.id AS "phaseId",p."eventId",a.category,count(*) FILTER(WHERE a.active AND a.pool='GENERAL')::int AS general
          FROM "ImmersionPhase" p JOIN active e ON e.id=p."eventId" JOIN "PhaseBedAllocation" a ON a."phaseId"=p.id
          WHERE p.status NOT IN ('COMPLETED','ARCHIVED','CANCELLED') GROUP BY p.id,p."eventId",a.category
        ), phase_demand AS (
          SELECT p.id AS "phaseId",p."eventId",upper(s."accommodationCategory") AS category,
            count(*) FILTER(WHERE r.attendance='ATTENDING' AND r.accommodation)::int AS requests
          FROM "ImmersionPhase" p JOIN active e ON e.id=p."eventId"
          JOIN "PhaseEligibility" pe ON pe."phaseId"=p.id AND pe.state IN ('ELIGIBLE','MANUALLY_APPROVED')
          JOIN "StudentProfile" s ON s.id=pe."studentId" LEFT JOIN "PhaseRegistration" r ON r."phaseId"=p.id AND r."studentId"=pe."studentId"
          WHERE p.status NOT IN ('COMPLETED','ARCHIVED','CANCELLED') GROUP BY p.id,p."eventId",upper(s."accommodationCategory")
        ), legacy_health AS (
          SELECT coalesce(sum(b.general),0)::int AS bookable,coalesce(sum(b.conflicts),0)::int AS conflicts,
            coalesce(sum(greatest(0,coalesce(d.requests,0)-coalesce(b.general,0))),0)::int AS shortages
          FROM legacy_beds b FULL JOIN legacy_demand d USING ("eventId",category)
        ), phase_health AS (
          SELECT coalesce(sum(b.general),0)::int AS bookable,
            coalesce(sum(greatest(0,coalesce(d.requests,0)-coalesce(b.general,0))),0)::int AS shortages
          FROM phase_beds b FULL JOIN phase_demand d USING ("phaseId","eventId",category)
        )
        SELECT (l.bookable+p.bookable)::int AS bookable,l.conflicts::int AS conflicts,(l.shortages+p.shortages)::int AS shortages
        FROM legacy_health l CROSS JOIN phase_health p
      `,
    ])
    const windows = legacyWindows + phaseWindows
    res.json({ statuses: Object.fromEntries(statuses.map(row => [row.status, row._count])), registered, confirmed,
      released: legacyReleased + phaseReleased, reserves: legacyReserves + phaseReserves, windows, ...capacity[0] })
  })

  admin.get('/events', async (req, res) => {
    const query = parse(eventQuery, req.query)
    const categoryFilter = categoryWhere(query.category)
    const where: Prisma.ImmersionEventWhereInput = {
      AND: [categoryFilter], managed: true, programmeId: query.programmeId, semesterId: query.semesterId, status: query.status,
      name: query.q ? { contains: query.q, mode: 'insensitive' } : undefined,
      batches: query.batchId ? { some: { batchId: query.batchId } } : undefined,
      startsAt: query.to ? { lt: new Date(query.to) } : undefined, endsAt: query.from ? { gte: new Date(query.from) } : undefined,
    }
    const [items, total] = await db.$transaction([
      db.immersionEvent.findMany({ where, ...pagination(query), select: { id: true, name: true, status: true, startsAt: true, endsAt: true, timezone: true, expectedAttendance: true,
        programme: { select: { name: true } }, semester: { select: { name: true } },
        phases: { select: { id: true, name: true, number: true, status: true, accommodationStart: true, accommodationEnd: true, turnoverBufferMinutes: true,
          rules: true, bookingOpen: true, bookingClose: true, registrationOpen: true, registrationDeadline: true,
          registrations: { select: { attendance: true } } }, orderBy: { number: 'asc' } },
        _count: { select: { eligibility: true, registrations: true, allocations: { where: { active: true } } } } }, orderBy: eventOrder }),
      db.immersionEvent.count({ where }),
    ])
    const phaseIds = items.flatMap(item => item.phases.map(phase => phase.id))
    const now = businessNow()
    const phaseStats = phaseIds.length ? await db.$queryRaw<Array<{ phaseId: string; eligible: number; registrations: number; attending: number; released: number; available: number; confirmed: number; groups: number; waitlisted: number }>>`
      SELECT p.id AS "phaseId",
        (SELECT count(*)::int FROM "PhaseEligibility" e WHERE e."phaseId"=p.id AND e.state IN ('ELIGIBLE','MANUALLY_APPROVED')) AS eligible,
        (SELECT count(*)::int FROM "PhaseRegistration" r WHERE r."phaseId"=p.id) AS registrations,
        (SELECT count(*)::int FROM "PhaseRegistration" r WHERE r."phaseId"=p.id AND r.attendance='ATTENDING') AS attending,
        (SELECT count(*)::int FROM "PhaseBedAllocation" a WHERE a."phaseId"=p.id AND a.active) AS released,
        (SELECT count(*)::int FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId" JOIN "Room" r ON r.id=b."roomId"
          JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" hb ON hb.id=f."blockId"
          WHERE a."phaseId"=p.id AND a.active AND a.pool='GENERAL' AND b.status='ACTIVE' AND r.status='ACTIVE' AND f.status='ACTIVE' AND h.status='ACTIVE'
            AND coalesce(hb.status::text,'ACTIVE')='ACTIVE'
            AND NOT EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."cancelledAt" IS NULL AND m."startsAt"<p."accommodationEnd"
              AND (m."endsAt" IS NULL OR m."endsAt">p."accommodationStart")
              AND ((m.kind='HOSTEL' AND m."targetId"=h.id) OR (m.kind='BLOCK' AND m."targetId"=hb.id) OR (m.kind='FLOOR' AND m."targetId"=f.id) OR (m.kind='ROOM' AND m."targetId"=r.id) OR (m.kind='BED' AND m."targetId"=b.id)))
            AND NOT EXISTS (SELECT 1 FROM "StudentBooking" sb WHERE sb."bedId"=b.id AND sb."startsAt"<p."accommodationEnd" AND sb."endsAt">p."accommodationStart"
              AND (sb.status='CONFIRMED' OR (sb.status='HOLD' AND sb."holdExpiresAt">${now})))
            AND NOT EXISTS (SELECT 1 FROM "BedReservation" br WHERE br."bedId"=b.id AND br."cancelledAt" IS NULL AND br."startsAt"<p."accommodationEnd" AND br."endsAt">p."accommodationStart")) AS available,
        (SELECT count(*)::int FROM "StudentBooking" b WHERE b."phaseId"=p.id AND b.status='CONFIRMED') AS confirmed,
        (SELECT count(*)::int FROM "RoommateGroup" g WHERE g."phaseId"=p.id AND g.status IN ('FORMING','READY','BOOKING_IN_PROGRESS','BOOKED','WAITLISTED')) AS groups,
        (SELECT count(*)::int FROM "BookingWaitlistEntry" w WHERE w."phaseId"=p.id AND w."removedAt" IS NULL) AS waitlisted
      FROM "ImmersionPhase" p WHERE p.id IN (${Prisma.join(phaseIds)})
    ` : []
    const statsById = new Map(phaseStats.map(row => [row.phaseId, row]))
    const phases = items.flatMap(item => item.phases)
    const programmeCodes = [...new Set(phases.flatMap(phase => Array.isArray(phase.rules) ? phase.rules.flatMap(rule =>
      rule && typeof rule === 'object' && 'programmeCode' in rule && typeof rule.programmeCode === 'string' ? [rule.programmeCode] : []) : []))]
    const programmes = programmeCodes.length ? await db.programme.findMany({ where: { code: { in: programmeCodes } }, select: { code: true, name: true } }) : []
    const programmeNames = new Map(programmes.map(programme => [programme.code, programme.name]))
    const withStats = items.map(item => {
      const itemPhases = item.phases.map(phase => {
        const rules = Array.isArray(phase.rules) ? phase.rules as Array<Record<string, unknown>> : []
        const eligibility = rules.map(rule => ({
          programme: programmeNames.get(String(rule.programmeCode)) ?? String(rule.programmeCode ?? 'Programme'),
          specialization: rule.specializationMode === 'SELECTED' ? (Array.isArray(rule.specializationCodes) ? rule.specializationCodes.join('/') : '') : rule.specializationMode === 'ANY' ? 'AICS / CSDA' : 'All specializations',
          semesters: Array.isArray(rule.semesterOrdinals) ? rule.semesterOrdinals.filter((value): value is number => typeof value === 'number') : [],
        }))
        return { ...phase, eligibility, summary: statsById.get(phase.id) ?? { phaseId: phase.id, eligible: 0, registrations: 0, attending: 0, released: 0, available: 0, confirmed: 0, groups: 0, waitlisted: 0 },
          registrationStatus: phase.registrationDeadline && now < phase.registrationDeadline ? 'OPEN' : 'CLOSED',
          bookingStatus: phase.bookingOpen && phase.bookingClose && now >= phase.bookingOpen && now < phase.bookingClose ? 'OPEN'
            : phase.bookingOpen && now < phase.bookingOpen ? 'UPCOMING' : 'CLOSED' }
      })
      const phaseReleased = itemPhases.reduce((sum, phase) => sum + phase.summary.released, 0)
      const phaseRegistrations = itemPhases.reduce((sum, phase) => sum + phase.summary.registrations, 0)
      return { ...item, phases: itemPhases, _count: { ...item._count,
        allocations: itemPhases.length ? phaseReleased + item._count.allocations : item._count.allocations,
        registrations: itemPhases.length ? phaseRegistrations : item._count.registrations } }
    })
    res.json(pageResult(withStats, total, { page: query.page, limit: query.limit }))
  })
  admin.post('/events', async (req, res) => {
    res.status(201).json(await write(tx => saveDraft(tx, actor(res.locals).id, req.body)))
  })

  const eventRouter = Router({ mergeParams: true })
  admin.use('/events/:eventId', eventRouter)
  const eventId = (params: Record<string, string | string[] | undefined>) => parse(id, params.eventId)
  eventRouter.get('/phases', async (req, res) => res.json({ items: await listPhases(db, eventId(req.params)) }))
  eventRouter.post('/phases', limited, async (req, res) => {
    const phase = await write(async tx => {
      const record = await createPhase(tx, eventId(req.params), req.body)
      await recalculatePhaseRoster(tx, record.id, actor(res.locals).id, true)
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: record.eventId, targetType: 'IMMERSION_PHASE', targetId: record.id, action: 'IMMERSION_PHASE_CREATED' } })
      return record
    })
    res.status(201).json(phase)
  })
  eventRouter.patch('/phases/:phaseId', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    res.json(await write(async tx => {
      const phase = await tx.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) } })
      if (!phase) throw problem('Phase not found.', 404)
      const saved = await updatePhase(tx, phaseId, req.body)
      await recalculatePhaseRoster(tx, phaseId, actor(res.locals).id, true)
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: phase.eventId, targetType: 'IMMERSION_PHASE', targetId: phaseId, action: 'IMMERSION_PHASE_UPDATED' } })
      return saved
    }))
  })
  eventRouter.post('/phases/:phaseId/eligibility/preview', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const phase = await db.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true } })
    if (!phase) throw problem('Phase not found.', 404)
    res.json(await evaluatePhaseRoster(db, phaseId))
  })
  eventRouter.post('/phases/:phaseId/eligibility/recalculate', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const phase = await db.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true } })
    if (!phase) throw problem('Phase not found.', 404)
    res.json(await write(tx => recalculatePhaseRoster(tx, phaseId, actor(res.locals).id)))
  })
  eventRouter.put('/phases/:phaseId/eligibility/:studentId', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const studentId = parse(id, req.params.studentId)
    const input = parse(z.object({ state: z.enum(['MANUALLY_APPROVED','EXCLUDED','PENDING_VERIFICATION']), reason: text(500) }).strict(), req.body)
    res.json(await write(async tx => {
      const phase = await tx.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true } })
      if (!phase) throw problem('Phase not found.', 404)
      return setPhaseEligibility(tx, phaseId, studentId, actor(res.locals).id, input.state, input.reason)
    }))
  })
  eventRouter.post('/phases/:phaseId/inventory/preview', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const phase = await db.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true } })
    if (!phase) throw problem('Phase not found.', 404)
    res.json(await phaseInventoryPreview(db, phaseId, req.body))
  })
  eventRouter.post('/phases/:phaseId/inventory/release', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const result = await write(async tx => {
      const phase = await tx.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true } })
      if (!phase) throw problem('Phase not found.', 404)
      const released = await releasePhaseInventory(tx, actor(res.locals).id, phaseId, req.body)
      const offer = await offerNextPhaseWaitlist(tx, phaseId)
      return { ...released, waitlistOfferCreated: !!offer }
    })
    res.status(201).json(result)
  })
  eventRouter.post('/phases/:phaseId/transition', limited, async (req, res) => {
    const phaseId = parse(phaseIdSchema, req.params.phaseId)
    const input = parse(phaseTransition, req.body)
    res.json(await write(async tx => {
      const phase = await tx.immersionPhase.findFirst({ where: { id: phaseId, eventId: eventId(req.params) }, select: { id: true, eventId: true } })
      if (!phase) throw problem('Phase not found.', 404)
      return transitionPhase(tx, phaseId, actor(res.locals).id, input.status, input.reason)
    }))
  })
  eventRouter.get('/', async (req, res) => {
    const event = await eventById(db, eventId(req.params))
    const [policy, registered, allocations, releasedHostels] = await Promise.all([
      db.bookingPolicy.findUnique({ where: { eventId: event.id } }),
      db.immersionRegistration.count({ where: { eventId: event.id } }),
      db.immersionBedAllocation.count({ where: { eventId: event.id, active: true } }),
      db.hostel.findMany({ where: { floors: { some: { rooms: { some: { beds: { some: { immersionAllocations: { some: { eventId: event.id, active: true } } } } } } } } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ])
    res.json({ ...event, policy, registered, allocations, releasedHostels })
  })
  eventRouter.patch('/', async (req, res) => {
    res.json(await write(async tx => saveDraft(tx, actor(res.locals).id, req.body, await eventById(tx, eventId(req.params)))))
  })
  eventRouter.patch('/metadata', async (req, res) => {
    const { reason, ...data } = parse(z.object({
      location: text(240), description: z.string().trim().max(4000), instructions: z.string().trim().max(5000),
      emergencyContact: z.string().trim().max(240), reason: text(500),
    }).strict(), req.body)
    res.json(await write(async tx => {
      const event = await eventById(tx, eventId(req.params))
      if (!event.releasedAt || terminal.some(status => status === event.status)) throw problem('Operational instructions can only be updated for a current published immersion.')
      const draft = { ...parse(draftSchema, event.draft), ...data }
      const saved = await tx.immersionEvent.update({ where: { id: event.id }, data: { ...data, draft } })
      await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_INSTRUCTIONS_UPDATED', reason)
      await notify(tx, event.id, 'instructions:' + crypto.randomUUID(), 'Campus instructions updated', saved.name)
      return saved
    }))
  })
  eventRouter.post('/lifecycle', async (req, res) => {
    const data = parse(lifecycleInput, req.body)
    res.json(await write(async tx => transition(tx, await eventById(tx, eventId(req.params)), data.status, actor(res.locals).id, data.reason)))
  })
  eventRouter.post('/release/preview', limited, async (req, res) => res.json(await releasePreview(db, await eventById(db, eventId(req.params)))))
  eventRouter.post('/release/confirm', limited, async (req, res) => {
    res.json(await write(async tx => publish(tx, await eventById(tx, eventId(req.params)), actor(res.locals).id, req.body)))
  })
  eventRouter.post('/release/file', limited, file, async (req, res) => {
    await eventById(db, eventId(req.params))
    const parsed = await parseUpload(req.body, req.get('content-type')?.split(';')[0].toLowerCase())
    const index = (name: string) => parsed.headers.findIndex(header => header.toLowerCase() === name)
    if (index('bed_id') < 0) throw problem('Include a bed_id column.', 400)
    const scopes = parsed.rows.map(({ values, line }) => {
      const entry = scope.safeParse({ kind: 'BED', id: values[index('bed_id')], category: values[index('category')] || undefined, pool: values[index('pool')] || undefined })
      if (!entry.success) throw problem('Invalid bed selection at row ' + line + '.', 400)
      return entry.data
    })
    res.json({ scopes })
  })
  eventRouter.post('/release/filter', limited, async (req, res) => {
    const event = await eventById(db, eventId(req.params))
    const input = parse(z.object({ hostelId: id, blockId: id.optional(), floorId: id.optional(),
      capacity: z.number().int().min(1).max(32).optional(), q: text(80).optional(),
      category: text(80).optional(), pool: z.enum(pools).default('GENERAL'),
    }).strict(), req.body)
    const programme = await db.programme.findUniqueOrThrow({ where: { id: event.programmeId }, select: { instituteId: true } })
    const found = await db.bed.findMany({ where: { status: 'ACTIVE', room: {
      status: 'ACTIVE', capacity: input.capacity, number: input.q ? { contains: input.q, mode: 'insensitive' } : undefined,
      floor: { id: input.floorId, blockId: input.blockId, hostelId: input.hostelId, status: 'ACTIVE',
        hostel: { instituteId: programme.instituteId, status: 'ACTIVE' }, OR: [{ blockId: null }, { block: { status: 'ACTIVE' } }] },
    } }, select: { id: true }, take: 501, orderBy: { id: 'asc' } })
    if (found.length > 500) throw problem('The filter matched more than 500 beds. Narrow it by room, floor or block.', 400)
    res.json({ scopes: found.map(({ id }) => ({ kind: 'BED', id, category: input.category, pool: input.pool })) })
  })

  eventRouter.get('/capacity', async (req, res) => {
    const query = parse(z.object({ hostelId: id.optional(), phaseId: id.optional() }).strict(), req.query)
    const event = await eventById(db, eventId(req.params))
    if (query.phaseId && !await db.immersionPhase.findFirst({ where: { id: query.phaseId, eventId: event.id }, select: { id: true } })) {
      throw problem('The selected phase does not belong to this immersion.', 404)
    }
    res.json(await liveCapacity(db, event, query.hostelId, query.phaseId))
  })
  eventRouter.get('/allocations', async (req, res) => {
    const page = readPage(req.query)
    const event = await eventById(db, eventId(req.params))
    res.json(await allocations(db, event.id, page))
  })
  eventRouter.patch('/allocations/:id/pool', async (req, res) => {
    const data = parse(z.object({ pool: z.enum(pools), reason: text(500) }).strict(), req.body)
    const key = parse(id, req.params.id)
    res.json(await write(async tx => {
      const event = await eventById(tx, eventId(req.params))
      if (terminal.some(value => value === event.status)) throw problem('This immersion no longer accepts pool changes.')
      const entry = await tx.immersionBedAllocation.findFirst({ where: { id: key, eventId: event.id, active: true }, include: { bed: { select: { protections: { where: { releasedAt: null }, select: { id: true }, take: 1 } } } } })
      if (!entry) throw problem('Released bed not found.', 404)
      if (entry.bed.protections.length && entry.pool !== data.pool) throw problem('A protected bed cannot change pools.')
      const saved = await tx.immersionBedAllocation.update({ where: { id: key }, data: { pool: data.pool } })
      const summary = await liveCapacity(tx, event)
      if (entry.pool === 'GENERAL' && data.pool !== 'GENERAL' && summary.some(row => row.category === entry.category && row.shortage)) throw problem('This change would leave a category short of general capacity.')
      await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_POOL_CHANGED', data.reason)
      await notify(tx, event.id, 'pool:' + crypto.randomUUID(), 'Accommodation options updated', event.name)
      return saved
    }))
  })

  eventRouter.get('/eligibility', async (req, res) => {
    const page = readPage(req.query)
    const where = { eventId: (await eventById(db, eventId(req.params))).id }
    const [items, total] = await db.$transaction([
      db.immersionEligibility.findMany({ where, ...pagination(page), include: { student: { include: studentView } }, orderBy: { studentId: 'asc' } }),
      db.immersionEligibility.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  eventRouter.get('/eligibility-preview', async (req, res) => {
    const event = await eventById(db, eventId(req.params))
    const rows = await eligibilityCandidates(db, event.id, parse(draftSchema, event.draft))
    const groups = new Map<string, { category: string; eligible: number; pending: number }>()
    for (const row of rows) {
      const counts = groups.get(row.category) ?? { category: row.category, eligible: 0, pending: 0 }
      if (eligibleStates.some(state => state === row.state)) counts.eligible++
      if (row.state === 'PENDING_VERIFICATION') counts.pending++
      groups.set(row.category, counts)
    }
    res.json({ categories: [...groups.values()] })
  })
  eventRouter.put('/eligibility/:studentId', async (req, res) => {
    const data = parse(z.object({ state: z.enum(['MANUALLY_APPROVED','EXCLUDED','PENDING_VERIFICATION','INELIGIBLE']), reason: text(500) }).strict(), req.body)
    const studentId = parse(id, req.params.studentId)
    res.json(await write(async tx => {
      const event = await eventById(tx, eventId(req.params))
      const student = await tx.studentProfile.findFirst({ where: { id: studentId, batch: { programmeId: event.programmeId } } })
      if (!student || terminal.some(state => state === event.status)) throw problem('Choose a student in the immersion programme.', 404)
      if (data.state !== 'MANUALLY_APPROVED' && await tx.immersionRegistration.findFirst({ where: { eventId: event.id, studentId, attendance: 'ATTENDING' } })) throw problem('Resolve the attending registration before excluding this student.')
      const saved = await tx.immersionEligibility.upsert({ where: { eventId_studentId: { eventId: event.id, studentId } }, create: { eventId: event.id, studentId, ...data, manual: true }, update: { ...data, manual: true } })
      await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_ELIGIBILITY_OVERRIDDEN', data.reason)
      return saved
    }))
  })

  eventRouter.get('/attendance', async (req, res) => {
    const page = readPage(req.query)
    const where = { eventId: (await eventById(db, eventId(req.params))).id }
    const [items, total] = await db.$transaction([
      db.immersionRegistration.findMany({ where, ...pagination(page), include: { student: { include: studentView } }, orderBy: { updatedAt: 'desc' } }),
      db.immersionRegistration.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  eventRouter.put('/attendance/:studentId', async (req, res) => {
    const data = parse(z.object({ reason: text(500), response: registerInput }).strict(), req.body)
    res.json(await write(async tx => register(tx, await eventById(tx, eventId(req.params)), parse(id, req.params.studentId), data.response, { actor: actor(res.locals).id, reason: data.reason })))
  })

  eventRouter.get('/windows', async (req, res) => {
    const page = readPage(req.query)
    const where = { eventId: (await eventById(db, eventId(req.params))).id }
    const [items, total] = await db.$transaction([
      db.bookingWindow.findMany({ where, ...pagination(page), orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] }),
      db.bookingWindow.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  eventRouter.post('/windows', async (req, res) => res.status(201).json(await write(async tx => createWindow(tx, actor(res.locals).id, await eventById(tx, eventId(req.params)), req.body))))
  eventRouter.delete('/windows/:id', async (req, res) => {
    const key = parse(id, req.params.id)
    await write(async tx => {
      const event = await eventById(tx, eventId(req.params))
      const saved = await tx.bookingWindow.findFirst({ where: { id: key, eventId: event.id } })
      if (!saved) throw problem('Booking window not found.', 404)
      await tx.bookingWindow.delete({ where: { id: key } })
      await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_BOOKING_WINDOW_REMOVED')
      await notify(tx, event.id, 'window-removed:' + key, 'Booking schedule updated', event.name, saved.batchId, saved.studentId ? [saved.studentId] : undefined)
    })
    res.status(204).end()
  })
  eventRouter.get('/policy', async (req, res) => {
    const event = await eventById(db, eventId(req.params))
    res.json(await db.bookingPolicy.findUnique({ where: { eventId: event.id } }))
  })
  eventRouter.put('/policy', async (req, res) => {
    const settings = parse(policySchema, req.body)
    res.json(await write(async tx => {
      const event = await eventById(tx, eventId(req.params))
      if (!event.releasedAt || terminal.some(status => status === event.status)) throw problem('Use the release wizard to configure draft policy.')
      if (settings.hostelIds.length || settings.roomCapacities.length) {
        const incompatible = await tx.immersionBedAllocation.count({ where: { eventId: event.id, active: true, bed: { room: { OR: [
          ...(settings.hostelIds.length ? [{ floor: { hostelId: { notIn: settings.hostelIds } } }] : []),
          ...(settings.roomCapacities.length ? [{ capacity: { notIn: settings.roomCapacities } }] : []),
        ] } } } })
        if (incompatible) throw problem('Use the release wizard for policy restrictions that change released inventory.')
      }
      const data = { mode: settings.mode, settings }
      const saved = await tx.bookingPolicy.upsert({ where: { eventId: event.id }, create: { eventId: event.id, ...data }, update: data })
      await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_POLICY_UPDATED')
      return saved
    }))
  })

  eventRouter.get('/announcements', async (req, res) => {
    const page = readPage(req.query)
    const where = { eventId: (await eventById(db, eventId(req.params))).id }
    const [items, total] = await db.$transaction([
      db.announcement.findMany({ where, ...pagination(page), orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }), db.announcement.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  for (const method of ['post','patch'] as const) {
    eventRouter[method]('/announcements' + (method === 'patch' ? '/:id' : ''), async (req, res) => {
      const data = parse(z.object({ title: text(140), body: text(4000), priority: z.number().int().min(0).max(3).default(0), batchId: id.nullable().optional(),
        status: z.enum(['DRAFT','PUBLISHED','SCHEDULED','ARCHIVED']), publishAt: instant.nullable().optional() }).strict(), req.body)
      const key = req.params.id ? parse(id, req.params.id) : undefined
      res.status(method === 'post' ? 201 : 200).json(await write(async tx => {
        const event = await eventById(tx, eventId(req.params))
        const stored = key ? await tx.announcement.findFirst({ where: { id: key, eventId: event.id } }) : null
        if (key && !stored) throw problem('Announcement not found.', 404)
        if (['PUBLISHED','SCHEDULED'].includes(data.status) && (!event.releasedAt || ['CANCELLED','ARCHIVED'].includes(event.status))) throw problem('Publish the immersion before distributing announcements.')
        if (data.batchId && !await tx.batch.findFirst({ where: { id: data.batchId, programmeId: event.programmeId, archivedAt: null } })) throw problem('Choose a batch in the immersion programme.', 400)
        const publishAt = data.status === 'PUBLISHED' ? stored?.publishAt ?? new Date() : data.publishAt ? new Date(data.publishAt) : null
        if (data.status === 'SCHEDULED' && (!publishAt || publishAt <= new Date())) throw problem('Choose a future publication time.', 400)
        const payload = { ...data, publishAt }
        const record = key ? await tx.announcement.update({ where: { id: key }, data: payload }) : await tx.announcement.create({ data: { eventId: event.id, ...payload } })
        if (record.status === 'SCHEDULED' && publishAt) await tx.scheduledJob.upsert({
          where: { eventId_key: { eventId: event.id, key: 'announcement:' + record.id } },
          create: { eventId: event.id, key: 'announcement:' + record.id, runAt: publishAt, payload: { kind: 'announcement', announcementId: record.id } },
          update: { runAt: publishAt, doneAt: null },
        })
        if (record.status === 'PUBLISHED') await notify(tx, event.id, 'announcement:' + record.id, record.title, record.body, record.batchId)
        await auditEvent(tx, actor(res.locals).id, event.id, 'IMMERSION_ANNOUNCEMENT_' + record.status, record.title)
        return record
      }))
    })
  }
  eventRouter.get('/activity', async (req, res) => {
    const page = readPage(req.query)
    const where = { immersionId: (await eventById(db, eventId(req.params))).id }
    const [items, total] = await db.$transaction([
      db.auditLog.findMany({ where, ...pagination(page), include: { actor: { select: { name: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }), db.auditLog.count({ where }),
    ])
    res.json(pageResult(items, total, page))
  })
  admin.post('/bed-reservations', async (req, res) => {
    const data = parse(z.object({ bedId: id, startsAt: instant, endsAt: instant, reason: text(500) }).strict(), req.body)
    const start = new Date(data.startsAt), end = new Date(data.endsAt)
    if (start >= end) throw problem('Reservation end must follow its start.', 400)
    res.status(201).json(await write(async tx => {
      await locate(tx, 'BED', data.bedId)
      const overlaps = { bedId: data.bedId, startsAt: { lt: end }, endsAt: { gt: start } }
      if (await tx.immersionBedAllocation.count({ where: { ...overlaps, active: true } })
        || await tx.bedReservation.count({ where: { ...overlaps, cancelledAt: null } })) throw problem('The bed already has an overlapping release or reservation.')
      const record = await tx.bedReservation.create({ data: { ...data, startsAt: start, endsAt: end } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'BED_RESERVATION', targetId: record.id, action: 'BED_ADMINISTRATIVELY_RESERVED' } })
      return record
    }))
  })

  admin.get('/bookings', async (req, res) => {
    const query = parse(pageSchema.extend({ eventId: id.optional(), bookingId: id.optional(), status: z.enum(['HOLD','CONFIRMED','CANCELLED','EXPIRED']).optional(), hostelId: id.optional(), q: z.string().trim().max(80).optional() }).strict(), req.query)
    const where: Prisma.StudentBookingWhereInput = {
      ...(query.bookingId ? { id: query.bookingId } : {}),
      ...(query.eventId ? { eventId: query.eventId } : {}), ...(query.status ? { status: query.status } : {}),
      ...(query.hostelId ? { bed: { room: { floor: { hostelId: query.hostelId } } } } : {}),
      ...(query.q ? { OR: [{ student: { registrationNo: { contains: query.q, mode: 'insensitive' } } }, { reference: { contains: query.q, mode: 'insensitive' } }] } : {}),
    }
    const [items,total] = await db.$transaction([
      db.studentBooking.findMany({ where, ...pagination(query), orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], select: {
        ...({ id: true, reference: true, status: true, startsAt: true, endsAt: true, holdExpiresAt: true, createdAt: true, cancelledAt: true } as const),
        event: { select: { id: true, name: true } }, student: { select: { registrationNo: true, accommodationCategory: true, user: { select: { name: true, email: true } } } },
        bed: { select: {
          label: true,
          room: { select: { number: true, floor: { select: {
            label: true, hostel: { select: { id: true, name: true } }, block: { select: { name: true } },
          } } } },
        } },
      } }), db.studentBooking.count({ where }),
    ])
    res.json(pageResult(items,total,{ page: query.page, limit: query.limit }))
  })
  admin.get('/bookings/stats', async (req, res) => {
    const query = parse(z.object({ eventId: id }).strict(), req.query)
    const event = await eventById(db, query.eventId)
    const now = businessNow()
    const [eligible, accommodation, confirmed, holds, cancelled, waitlisted, reserves, available, hostels] = await Promise.all([
      db.immersionEligibility.count({ where: { eventId: event.id, state: { in: [...eligibleStates] } } }),
      db.immersionRegistration.count({ where: { eventId: event.id, attendance: 'ATTENDING', accommodation: true } }),
      db.studentBooking.count({ where: { eventId: event.id, status: 'CONFIRMED' } }),
      db.studentBooking.count({ where: { eventId: event.id, status: 'HOLD', holdExpiresAt: { gt: now } } }),
      db.studentBooking.count({ where: { eventId: event.id, status: 'CANCELLED' } }),
      db.bookingWaitlistEntry.count({ where: { eventId: event.id, removedAt: null } }),
      db.immersionBedAllocation.groupBy({ by: ['pool'], where: { eventId: event.id, active: true }, _count: { _all: true } }),
      db.$queryRaw<Array<{ count: bigint }>>`SELECT count(*)::bigint AS count FROM "ImmersionBedAllocation" a JOIN "ImmersionAllocationOperational" op ON op.id=a.id
        WHERE a."eventId"=${event.id} AND a.pool='GENERAL' AND NOT op.conflicted
          AND NOT EXISTS (SELECT 1 FROM "StudentBooking" b WHERE b."bedId"=a."bedId" AND b."startsAt"<a."endsAt" AND b."endsAt">a."startsAt"
            AND (b.status='CONFIRMED' OR (b.status='HOLD' AND b."holdExpiresAt">${now})))`,
      db.$queryRaw<Array<{ hostelId: string; hostel: string; reservations: bigint }>>`SELECT h.id AS "hostelId",h.name AS hostel,count(b.id)::bigint AS reservations
        FROM "StudentBooking" b JOIN "Bed" d ON d.id=b."bedId" JOIN "Room" r ON r.id=d."roomId" JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
        WHERE b."eventId"=${event.id} AND b.status='CONFIRMED' GROUP BY h.id,h.name ORDER BY h.name`,
    ])
    res.json({ eventId: event.id, eligible, accommodationRequests: accommodation, confirmed, activeHolds: holds,
      cancelled, waitlisted, remainingBookableBeds: Number(available[0]?.count ?? 0),
      reservedPools: reserves.map(row => ({ pool: row.pool, beds: row._count._all })), hostelDistribution: hostels.map(row => ({ ...row, reservations: Number(row.reservations) })) })
  })
  admin.post('/bookings/:id/cancel', async (req, res) => {
    const bookingId = parse(id, req.params.id)
    const input = parse(z.object({ reason: text(500) }).strict(), req.body)
    const result = await write(async tx => {
      const booking = await tx.studentBooking.findUnique({ where: { id: bookingId } })
      if (!booking) throw problem('Booking not found.', 404)
      if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') return tx.studentBooking.findUniqueOrThrow({ where: { id: booking.id }, select: { id: true, status: true, reference: true } })
      const updated = await tx.studentBooking.update({ where: { id: booking.id }, data: { status: 'CANCELLED', cancelledAt: businessNow() } })
      await revokeBookingPasses(tx, booking.id, input.reason)
      await tx.studentBookingHistory.create({ data: { bookingId, actorId: actor(res.locals).id, from: booking.status, to: 'CANCELLED', reason: input.reason } })
      await auditEvent(tx, actor(res.locals).id, booking.eventId, 'ADMIN_BOOKING_CANCELLED', input.reason)
      await tx.notification.createMany({ data: [{ eventId: booking.eventId, userId: (await tx.studentProfile.findUniqueOrThrow({ where: { id: booking.studentId }, select: { userId: true } })).userId,
        key: 'admin-booking-cancelled:' + booking.id, title: 'Accommodation booking cancelled', body: input.reason }], skipDuplicates: true })
      await tx.scheduledJob.updateMany({ where: { eventId: booking.eventId, key: 'booking-hold:' + booking.id, doneAt: null }, data: { doneAt: businessNow() } })
      return { id: updated.id, status: updated.status, reference: updated.reference }
    })
    res.json(result)
  })

  admin.get('/groups', async (req, res) => {
    const query = parse(pageSchema.extend({ eventId: id.optional(), status: z.enum(['FORMING','READY','BOOKING_IN_PROGRESS','BOOKED','WAITLISTED','REALLOCATION_REQUIRED','DISSOLVED','ARCHIVED']).optional() }).strict(), req.query)
    const where: Prisma.RoommateGroupWhereInput = { ...(query.eventId ? { eventId: query.eventId } : {}), ...(query.status ? { status: query.status } : {}) }
    const [items,total] = await db.$transaction([
      db.roommateGroup.findMany({ where, ...pagination(query), orderBy: [{ lastActivityAt: 'desc' }, { id: 'asc' }], select: {
        id: true, eventId: true, name: true, targetSize: true, category: true, status: true, createdAt: true, lastActivityAt: true,
        event: { select: { name: true } }, leader: { select: { registrationNo: true, user: { select: { name: true } } } },
        members: { where: { status: 'ACTIVE' }, select: { studentId: true, student: { select: { registrationNo: true, user: { select: { name: true } } } } } },
        proposals: { orderBy: { version: 'desc' }, take: 1, select: { id: true, version: true, status: true, consents: { select: { decision: true } } } },
        bookings: { select: { id: true, status: true, reference: true, bed: { select: groupBedSelect } } },
      } }), db.roommateGroup.count({ where }),
    ])
    res.json(pageResult(items,total,query))
  })
  admin.post('/groups/:id/cancel', async (req, res) => {
    const groupId = parse(id, req.params.id)
    const input = parse(z.object({ reason: text(500) }).strict(), req.body)
    const result = await write(async tx => {
      const group = await tx.roommateGroup.findUnique({ where: { id: groupId }, include: {
        members: { where: { status: 'ACTIVE' }, select: { student: { select: { userId: true } } } },
        invitations: { where: { status: 'PENDING' }, select: { id: true } },
      } })
      if (!group) throw problem('Roommate group not found.', 404)
      if (group.status === 'DISSOLVED') return { groupId, status: group.status, cancelled: 0 }
      const claims = await tx.studentBooking.findMany({ where: { groupId, status: { in: ['HOLD','CONFIRMED'] } }, select: { id: true, eventId: true, studentId: true, status: true } })
      if (claims.length) {
        await tx.studentBooking.updateMany({ where: { id: { in: claims.map(claim => claim.id) } }, data: { status: 'CANCELLED', cancelledAt: businessNow(), holdExpiresAt: null } })
        for (const claim of claims) await revokeBookingPasses(tx, claim.id, input.reason)
        await tx.studentBookingHistory.createMany({ data: claims.map(claim => ({ bookingId: claim.id, actorId: actor(res.locals).id, from: claim.status, to: 'CANCELLED' as const, reason: input.reason })) })
        await tx.scheduledJob.updateMany({ where: { eventId: group.eventId, key: { in: claims.map(claim => 'booking-hold:' + claim.id) }, doneAt: null }, data: { doneAt: businessNow() } })
      }
      await tx.groupBookingProposal.updateMany({ where: { groupId, status: { notIn: ['CANCELLED','EXPIRED','REJECTED'] } }, data: { status: 'CANCELLED' } })
      if (group.invitations.length) {
        await tx.groupInvitation.updateMany({ where: { id: { in: group.invitations.map(item => item.id) }, status: 'PENDING' }, data: { status: 'CANCELLED', respondedAt: businessNow() } })
        await tx.scheduledJob.updateMany({ where: { eventId: group.eventId, key: { in: group.invitations.map(item => 'group-invitation:' + item.id) }, doneAt: null }, data: { doneAt: businessNow() } })
      }
      await tx.roommateGroup.update({ where: { id: groupId }, data: { status: 'DISSOLVED', lastActivityAt: businessNow() } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: group.eventId, action: 'ADMIN_ROOMMATE_GROUP_CANCELLED', targetType: 'ROOMMATE_GROUP', targetId: groupId, detail: { reason: input.reason } } })
      await tx.notification.createMany({ data: group.members.map(member => ({ eventId: group.eventId, userId: member.student.userId, key: 'admin-group-cancelled:' + groupId,
        title: 'Roommate group cancelled', body: input.reason })), skipDuplicates: true })
      return { groupId, status: 'DISSOLVED', cancelled: claims.length }
    })
    res.json(result)
  })

  admin.get('/arrival/counters', async (req, res) => {
    const query = parse(pageSchema.extend({ phaseId: id.optional(), hostelId: id.optional() }).strict(), req.query)
    const where = { ...(query.phaseId ? { phaseId: query.phaseId } : {}), ...(query.hostelId ? { hostelId: query.hostelId } : {}) }
    const [items,total] = await db.$transaction([
      db.checkInCounter.findMany({ where, ...pagination(query), include: { hostel: { select: { name: true } }, phase: { select: { id: true, name: true } }, assignments: { include: { staff: { include: { user: { select: { name: true, email: true } } } } } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      db.checkInCounter.count({ where }),
    ])
    res.json(pageResult(items,total,query))
  })
  admin.post('/arrival/counters', limited, async (req, res) => {
    const input = parse(counterInput, req.body)
    const result = await write(async tx => {
      if (input.hostelId && !await tx.hostel.findUnique({ where: { id: input.hostelId }, select: { id: true } })) throw problem('Hostel not found.',404)
      if (input.phaseId && !await tx.immersionPhase.findUnique({ where: { id: input.phaseId }, select: { id: true } })) throw problem('Phase not found.',404)
      const record = await tx.checkInCounter.create({ data: input })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'CHECK_IN_COUNTER', targetId: record.id, action: 'COUNTER_CREATED' } })
      return record
    })
    res.status(201).json(result)
  })
  admin.patch('/arrival/counters/:id', limited, async (req, res) => {
    const key = parse(id, req.params.id)
    const input = parse(counterInput.partial().strict(), req.body)
    res.json(await write(async tx => {
      const current = await tx.checkInCounter.findUnique({ where: { id: key } })
      if (!current) throw problem('Check-in counter not found.',404)
      const saved = await tx.checkInCounter.update({ where: { id: key }, data: input })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'CHECK_IN_COUNTER', targetId: key, action: 'COUNTER_UPDATED' } })
      return saved
    }))
  })
  admin.post('/arrival/counters/:id/staff', limited, async (req, res) => {
    const counterId = parse(id, req.params.id)
    const input = parse(z.object({ staffId: id, canVerify: z.boolean().default(true), canCheckIn: z.boolean().default(true), canIssueKeys: z.boolean().default(false), canConfirmReadiness: z.boolean().default(false) }).strict(), req.body)
    res.status(201).json(await write(async tx => {
      const counter = await tx.checkInCounter.findUnique({ where: { id: counterId }, select: { id: true, hostelId: true } })
      if (!counter) throw problem('Check-in counter not found.',404)
      const assignedStaff = await tx.staffProfile.findUnique({ where: { id: input.staffId }, select: { id: true, hostelId: true, user: { select: { role: true } } } })
      if (!assignedStaff || assignedStaff.user.role !== 'STAFF' || (counter.hostelId && assignedStaff.hostelId !== counter.hostelId)) throw problem('Choose a staff profile authorized for this counter’s hostel.',400)
      const saved = await tx.counterStaffAssignment.upsert({ where: { counterId_staffId: { counterId, staffId: input.staffId } }, create: { counterId, ...input }, update: {
        canVerify: input.canVerify, canCheckIn: input.canCheckIn, canIssueKeys: input.canIssueKeys, canConfirmReadiness: input.canConfirmReadiness,
      } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'COUNTER_STAFF_ASSIGNMENT', targetId: counterId, action: 'COUNTER_STAFF_ASSIGNED', detail: { staffId: input.staffId, canVerify: input.canVerify, canCheckIn: input.canCheckIn, canIssueKeys: input.canIssueKeys, canConfirmReadiness: input.canConfirmReadiness } } })
      return saved
    }))
  })
  admin.get('/arrival/slots', async (req, res) => {
    const query = parse(pageSchema.extend({ phaseId: id.optional(), hostelId: id.optional() }).strict(), req.query)
    const where = { ...(query.phaseId ? { phaseId: query.phaseId } : {}), ...(query.hostelId ? { hostelId: query.hostelId } : {}) }
    const [items,total] = await db.$transaction([
      db.arrivalSlot.findMany({ where, ...pagination(query), include: { phase: { select: { id: true, name: true } }, hostel: { select: { name: true } }, counter: { select: { name: true } }, _count: { select: { reservations: { where: { cancelledAt: null } } } } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] }),
      db.arrivalSlot.count({ where }),
    ])
    res.json(pageResult(items,total,query))
  })
  admin.post('/arrival/slots', limited, async (req, res) => {
    const input = parse(slotInput, req.body)
    const result = await write(async tx => {
      const phase = await tx.immersionPhase.findUnique({ where: { id: input.phaseId } })
      if (!phase || phase.status === 'CANCELLED' || phase.status === 'ARCHIVED') throw problem('Active phase not found.',404)
      const startsAt = new Date(input.startsAt), endsAt = new Date(input.endsAt)
      if (startsAt < phase.accommodationStart || endsAt > phase.accommodationEnd || (phase.checkInOpen && startsAt < phase.checkInOpen) || (phase.checkInClose && endsAt > phase.checkInClose)) throw problem('The slot must fit within the phase accommodation and check-in windows.',400)
      if (input.counterId) {
        const counter = await tx.checkInCounter.findUnique({ where: { id: input.counterId } })
        if (!counter || counter.status !== 'ACTIVE' || (counter.phaseId && counter.phaseId !== phase.id) || (input.hostelId && counter.hostelId && counter.hostelId !== input.hostelId)) throw problem('The selected counter does not match this phase and hostel.',409)
      }
      const counter = input.counterId ? await tx.checkInCounter.findUnique({ where: { id: input.counterId }, select: { hostelId: true } }) : null
      const hostelId = input.hostelId ?? counter?.hostelId ?? null
      const saved = await tx.arrivalSlot.create({ data: { ...input, hostelId, startsAt, endsAt } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: phase.eventId, targetType: 'ARRIVAL_SLOT', targetId: saved.id, action: 'ARRIVAL_SLOT_CREATED' } })
      const minutes = (endsAt.getTime()-startsAt.getTime())/60_000
      const estimatedCapacity = input.counterId ? Math.floor(minutes/60 * (await tx.checkInCounter.findUniqueOrThrow({where:{id:input.counterId},select:{capacityPerHour:true}})).capacityPerHour) : null
      return { ...saved, planningWarning: estimatedCapacity !== null && input.capacity > estimatedCapacity ? `Configured capacity exceeds the counter planning estimate (${estimatedCapacity}).` : null }
    })
    res.status(201).json(result)
  })
  admin.patch('/arrival/slots/:id/status', limited, async (req, res) => {
    const slotId = parse(id, req.params.id)
    const input = parse(z.object({ status: z.enum(['ACTIVE','PAUSED','CANCELLED']), reason: text(500) }).strict(), req.body)
    res.json(await write(async tx => {
      const slot = await tx.arrivalSlot.findUnique({ where: { id: slotId }, include: { _count: { select: { reservations: { where: { cancelledAt: null } } } } } })
      if (!slot) throw problem('Arrival slot not found.',404)
      if (input.status === 'CANCELLED' && slot._count.reservations) throw problem('Move or cancel active student appointments before cancelling this slot.',409)
      const saved = await tx.arrivalSlot.update({ where: { id: slotId }, data: { status: input.status } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'ARRIVAL_SLOT', targetId: slotId, action: 'ARRIVAL_SLOT_STATUS_CHANGED', detail: { status: input.status, reason: input.reason } } })
      return saved
    }))
  })
  admin.post('/arrival/keys', limited, async (req, res) => {
    const input = parse(z.object({ code: text(60), label: text(100), hostelId: id, roomId: id, bedId: id.nullable().optional(), shared: z.boolean().default(false) }).strict(), req.body)
    res.status(201).json(await write(async tx => {
      const room = await tx.room.findFirst({ where: { id: input.roomId, floor: { hostelId: input.hostelId } }, select: { id: true } })
      if (!room) throw problem('Room does not belong to this hostel.',400)
      if (input.bedId && !await tx.bed.findFirst({ where: { id: input.bedId, roomId: input.roomId }, select: { id: true } })) throw problem('Bed does not belong to this room.',400)
      const asset = await tx.keyAsset.create({ data: input })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'KEY_ASSET', targetId: asset.id, action: 'KEY_ASSET_CREATED' } })
      return asset
    }))
  })
  admin.get('/arrival/keys', async (req, res) => {
    const query = parse(z.object({ hostelId: id.optional() }).strict(), req.query)
    const items = await db.keyAsset.findMany({ where: query.hostelId ? { hostelId: query.hostelId } : {}, orderBy: [{ room: { number: 'asc' } }, { code: 'asc' }], take: 500,
      select: { id: true, code: true, label: true, status: true, shared: true, hostel: { select: { name: true } }, room: { select: { number: true } }, _count: { select: { custodies: { where: { returnedAt: null } } } } } })
    res.json({ items })
  })

  const student = Router()
  router.use('/student', auth.authorize('STUDENT'), student)
  student.get('/bookings', async (_req, res) => {
    res.json({ items: await allStudentBookings(db, actor(res.locals).id) })
  })
  student.get('/bookings/:bookingId/pass', async (req, res) => {
    res.json(await passMetadata(db, actor(res.locals).id, parse(passIdSchema, req.params.bookingId)))
  })
  student.post('/bookings/:bookingId/pass/issue', limited, async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    res.status(201).json(await write(tx => issueDigitalPass(tx, actor(res.locals).id, bookingId)))
  })
  student.post('/bookings/:bookingId/pass.pdf', limited, async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    const pass = await write(tx => issueDigitalPass(tx, actor(res.locals).id, bookingId))
    res.setHeader('Content-Type','application/pdf')
    res.setHeader('Content-Disposition',`attachment; filename="CampusSync-pass-${pass.reference ?? pass.id}.pdf"`)
    res.setHeader('Cache-Control','no-store')
    res.send(await createPdf(pass))
  })
  student.get('/bookings/:bookingId/arrival-slots', async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    const booking = await db.studentBooking.findFirst({ where: { id: bookingId, student: { userId: actor(res.locals).id }, status: 'CONFIRMED' }, include: { student: { select: { accommodationCategory: true } }, phase: true, bed: { include: { room: { include: { floor: true } } } } } })
    if (!booking?.phase || !booking.phaseId) throw problem('A confirmed phase reservation is required.',404)
    const slots = await db.arrivalSlot.findMany({ where: { phaseId: booking.phaseId, status: 'ACTIVE', startsAt: { gt: businessNow() },
      AND: [{ OR: [{ hostelId: booking.bed.room.floor.hostelId }, { hostelId: null }] }, { OR: [{ category: null }, { category: booking.student.accommodationCategory }] }] },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 100, include: { counter: { select: { id: true, name: true, location: true } },
        _count: { select: { reservations: { where: { cancelledAt: null } } } } } })
    const current = await db.arrivalSlotReservation.findFirst({ where: { bookingId, cancelledAt: null }, include: { slot: { include: { counter: true } }, arrivalDelay: true } })
    res.json({ current, slots: slots.map(slot => ({ ...slot, remaining: Math.max(0,slot.capacity-slot._count.reservations) })) })
  })
  student.post('/bookings/:bookingId/arrival-slot', limited, async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    const input = parse(z.object({ slotId: passIdSchema }).strict(), req.body)
    res.status(201).json(await write(tx => reserveArrivalSlot(tx, actor(res.locals).id, { bookingId, slotId: input.slotId })))
  })
  student.delete('/bookings/:bookingId/arrival-slot', async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    const reservation = await db.arrivalSlotReservation.findFirst({ where: { bookingId, cancelledAt: null, booking: { student: { userId: actor(res.locals).id } } } })
    if (!reservation) throw problem('Active arrival slot not found.',404)
    await write(async tx => {
      await tx.arrivalSlotReservation.update({ where: { id: reservation.id }, data: { cancelledAt: businessNow() } })
      const booking = await tx.studentBooking.findUniqueOrThrow({ where: { id: reservation.bookingId }, select: { eventId: true } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: booking.eventId, targetType: 'ARRIVAL_SLOT_RESERVATION', targetId: reservation.id, action: 'ARRIVAL_SLOT_CANCELLED' } })
    })
    res.status(204).end()
  })
  student.post('/bookings/:bookingId/delay', limited, async (req, res) => {
    const bookingId = parse(passIdSchema, req.params.bookingId)
    const input = parse(delayInput, req.body)
    res.json(await write(async tx => {
      const result = await reportArrivalDelay(tx, actor(res.locals).id, bookingId, input)
      const booking = await tx.studentBooking.findUniqueOrThrow({ where: { id: bookingId }, select: { eventId: true } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: booking.eventId, targetType: 'ARRIVAL_DELAY', targetId: result.id, action: 'ARRIVAL_DELAY_REPORTED', detail: { assistanceRequested: input.assistanceRequested } } })
      return result
    }))
  })
  student.get('/phases', async (_req, res) => res.json({ items: await studentPhases(db, actor(res.locals).id) }))
  student.get('/phases/:phaseId', async (req, res) => res.json(await studentPhase(db, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id)))
  student.get('/phases/:phaseId/availability', async (req, res) => {
    const input = parse(z.object({ hostelId: id.optional(), floorId: id.optional(), roomId: id.optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(60) }).strict(), req.query)
    res.json(await phaseAvailability(db, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id, input))
  })
  student.put('/phases/:phaseId/attendance', async (req, res) => {
    res.json(await write(async tx => {
      const phaseId = parse(phaseIdSchema, req.params.phaseId)
      const input = parse(phaseRegistrationInput, req.body)
      const student = await tx.studentProfile.findUnique({ where: { userId: actor(res.locals).id }, select: { id: true } })
      if (!student) throw problem('Student profile not found.', 404)
      return registerPhase(tx, phaseId, student.id, input)
    }))
  })
  student.get('/accommodation-requests', async (_req, res) => res.json(await listMyAccommodationRequests(db, actor(res.locals).id)))
  student.post('/phases/:phaseId/waitlist', async (req, res) => {
    const input = parse(z.object({ preferences: z.object({ hostelId: id.optional(), blockId: id.optional(), floorId: id.optional(), roomId: id.optional(), roomCapacities: z.array(z.number().int().min(1).max(32)).max(32).optional(), allowAlternatives: z.boolean().default(true) }).strict().optional() }).strict(), req.body ?? {})
    res.status(201).json(await write(tx => joinPhaseWaitlist(tx, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id, input.preferences)))
  })
  student.delete('/phases/:phaseId/waitlist', async (req, res) => res.json(await write(tx => leavePhaseWaitlist(tx, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id))))
  student.post('/waitlist/offers/:offerId/respond', async (req, res) => {
    const offerId = parse(id, req.params.offerId)
    const input = parse(z.object({ accept: z.boolean(), acknowledged: z.literal(true).optional() }).strict(), req.body)
    res.json(await write(async tx => {
      const offer = await tx.waitlistOffer.findFirst({ where: { id: offerId, entry: { student: { userId: actor(res.locals).id } } }, include: { phase: { select: { id: true, eventId: true } }, booking: { select: { status: true, reference: true } } } })
      if (!offer) throw problem('A waitlist offer for this account was not found.', 404)
      if (offer.status === 'ACCEPTED' && offer.booking.status === 'CONFIRMED') return { status: 'CONFIRMED', bookingId: offer.bookingId, reference: offer.booking.reference, offerId: offer.id }
      if (offer.status !== 'PENDING') throw problem('This waitlist offer is no longer pending.', 409)
      if (!input.accept) return resolveWaitlistOffer(tx, offer.id, 'DECLINED', businessNow(), actor(res.locals).id)
      if (!input.acknowledged) throw problem('Acknowledge the reservation terms before accepting the offer.', 400)
      if (offer.expiresAt <= businessNow()) return resolveWaitlistOffer(tx, offer.id, 'EXPIRED', businessNow())
      const confirmed = await confirmPhaseBooking(tx, offer.phaseId, actor(res.locals).id, { bookingId: offer.bookingId, acknowledged: true })
      await tx.waitlistOffer.update({ where: { id: offer.id }, data: { status: 'ACCEPTED', respondedAt: businessNow() } })
      await tx.bookingWaitlistEntry.update({ where: { id: offer.entryId }, data: { status: 'ALLOCATED', removedAt: businessNow() } })
      await tx.waitlistEntryHistory.create({ data: { entryId: offer.entryId, actorId: actor(res.locals).id, from: 'OFFER_PENDING', to: 'ALLOCATED', reason: 'Student accepted and confirmed the individual waitlist reservation.' } })
      await tx.scheduledJob.updateMany({ where: { eventId: offer.phase.eventId, key: { in: ['waitlist-offer:' + offer.id, 'waitlist-offer-reminder:' + offer.id] }, doneAt: null }, data: { doneAt: businessNow() } })
      await tx.notification.createMany({ data: [{ eventId: offer.phase.eventId, userId: actor(res.locals).id, key: 'waitlist-offer-accepted:' + offer.id,
        title: 'Waitlist offer accepted', body: 'Your individual accommodation reservation is confirmed and your digital pass is available.' }], skipDuplicates: true })
      return { ...confirmed, offerId: offer.id, status: 'CONFIRMED' }
    }))
  })
  student.post('/bookings/:bookingId/room-changes', async (req, res) => {
    const input = parse(z.object({ reasonCategory: z.enum(['STAY_WITH_FRIENDS','ROOM_FACILITIES','ACCESSIBILITY_ASSISTANCE','PERSONAL_PREFERENCE','MAINTENANCE','OTHER']), explanation: z.string().trim().max(800).optional(), preferences: z.object({ hostelId: id.optional(), roomId: id.optional(), bedId: id.optional(), roomCapacities: z.array(z.number().int().min(1).max(32)).max(32).optional(), allowAlternatives: z.boolean().default(true) }).strict().optional() }).strict(), req.body)
    res.status(201).json(await write(tx => createRoomChangeRequest(tx, actor(res.locals).id, { ...input, bookingId: parse(bookingIdSchema, req.params.bookingId) })))
  })
  student.post('/room-changes/:requestId/respond', async (req, res) => {
    const input = parse(z.object({ accept: z.boolean() }).strict(), req.body)
    res.json(await write(tx => respondToRoomChange(tx, actor(res.locals).id, parse(id, req.params.requestId), input.accept)))
  })
  student.post('/bookings/:bookingId/swaps', async (req, res) => {
    res.status(201).json(await write(tx => createRoomSwap(tx, actor(res.locals).id, parse(bookingIdSchema, req.params.bookingId))))
  })
  student.get('/room-swaps/invitations/:token', async (req, res) => res.json(await previewRoomSwapInvitation(db, actor(res.locals).id, parse(z.string().min(40).max(100), req.params.token))))
  student.post('/room-swaps/invitations/:token/respond', async (req, res) => {
    const input = parse(z.object({ accept: z.boolean() }).strict(), req.body)
    res.json(await write(tx => respondToRoomSwapInvitation(tx, actor(res.locals).id, parse(z.string().min(40).max(100), req.params.token), input.accept)))
  })
  student.post('/room-swaps/:requestId/consent', async (req, res) => {
    const input = parse(z.object({ consent: z.boolean() }).strict(), req.body)
    res.json(await write(tx => respondToRoomSwap(tx, actor(res.locals).id, parse(id, req.params.requestId), input.consent)))
  })
  student.post('/phases/:phaseId/bookings/hold', limited, async (req, res) => {
    try { res.status(201).json(await write(tx => createPhaseBookingHold(tx, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id, req.body))) }
    catch (error) { mapBookingConflict(error) }
  })
  student.post('/phases/:phaseId/bookings/confirm', limited, async (req, res) => {
    try { res.json(await write(tx => confirmPhaseBooking(tx, parse(phaseIdSchema, req.params.phaseId), actor(res.locals).id, req.body))) }
    catch (error) { mapBookingConflict(error) }
  })
  student.get('/roommates', async (_req, res) => res.json(await listRoomCoordination(db, actor(res.locals).id)))
  student.get('/roommate-preferences',async(_req,res)=>res.json(await getRoommatePreferences(db,actor(res.locals).id)))
  student.put('/roommate-preferences',groupLimited,async(req,res)=>{
    const input=parse(roommatePreferenceInput,req.body)
    res.json(await db.$transaction(tx=>saveRoommatePreferences(tx,actor(res.locals).id,input)))
  })
  student.get('/roommate-discovery',groupLimited,async(req,res)=>{
    const query=parse(z.object({phaseId:id}).strict(),req.query)
    res.json(await discoverRoommates(db,actor(res.locals).id,query.phaseId))
  })
  student.get('/roommate-connections',async(_req,res)=>res.json(await listRoommateConnections(db,actor(res.locals).id)))
  student.post('/roommate-connections',groupLimited,async(req,res)=>{
    const input=parse(z.object({studentId:id,phaseId:id}).strict(),req.body)
    res.status(201).json(await db.$transaction(tx=>requestRoommateConnection(tx,actor(res.locals).id,input.studentId,input.phaseId)))
  })
  student.post('/roommate-connections/:connectionId/:action',groupLimited,async(req,res)=>{
    const action=parse(z.enum(['accept','decline','cancel','remove']),req.params.action).toUpperCase() as 'ACCEPT'|'DECLINE'|'CANCEL'|'REMOVE'
    res.json(await db.$transaction(tx=>respondRoommateConnection(tx,actor(res.locals).id,parse(id,req.params.connectionId),action)))
  })
  student.post('/roommate-blocks/:studentId',groupLimited,async(req,res)=>{
    const input=parse(z.object({phaseId:id}).strict(),req.body)
    res.json(await db.$transaction(tx=>blockRoommate(tx,actor(res.locals).id,parse(id,req.params.studentId),input.phaseId)))
  })
  student.post('/roommate-reports/:studentId',groupLimited,async(req,res)=>{
    const input=parse(z.object({phaseId:id,category:z.enum(['HARASSMENT','UNWANTED_CONTACT','MISUSE','OTHER']),details:z.string().trim().max(2000).optional()}).strict(),req.body)
    res.status(201).json(await db.$transaction(tx=>reportRoommate(tx,actor(res.locals).id,parse(id,req.params.studentId),input.phaseId,input)))
  })
  student.get('/roommate-reports',async(_req,res)=>{
    const student=await db.studentProfile.findUnique({where:{userId:actor(res.locals).id},select:{id:true}})
    res.json({items:student?await db.roommateReport.findMany({where:{reporterId:student.id},orderBy:{createdAt:'desc'},take:50,select:{id:true,category:true,status:true,createdAt:true}}):[]})
  })
  student.get('/feedback/stays',async(_req,res)=>res.json(await listFeedbackStays(db,actor(res.locals).id)))
  student.put('/feedback/stays/:bookingId',groupLimited,async(req,res)=>{
    const input=parse(feedbackInput,req.body)
    res.json(await db.$transaction(tx=>submitStayFeedback(tx,actor(res.locals).id,parse(id,req.params.bookingId),input)))
  })
  student.post('/bookings/:bookingId/room-invitations', groupLimited, async (req, res) => {
    const input = parse(z.object({ type: z.enum(['LINK','CODE','ROLL_NUMBER']), registrationNo: z.string().trim().max(40).optional() }).strict(), req.body)
    res.status(201).json(await write(tx => createRoomInvitation(tx, actor(res.locals).id, parse(bookingIdSchema, req.params.bookingId), input)))
  })
  student.get('/room-invitations/:token', async (req, res) => res.json(await previewRoomInvitation(db, parse(z.string().min(20).max(128), req.params.token), actor(res.locals).id)))
  student.post('/room-invitations/:token/accept', groupLimited, async (req, res) => res.json(await write(tx => acceptRoomInvitation(tx, parse(z.string().min(20).max(128), req.params.token), actor(res.locals).id))))
  student.delete('/room-invitations/:invitationId', async (req, res) => res.json(await write(tx => revokeRoomInvitation(tx, parse(id, req.params.invitationId), actor(res.locals).id))))
  student.post('/events/:id/groups', groupLimited, async (req, res) => {
    res.status(201).json(await write(tx => createGroup(tx, parse(id, req.params.id), actor(res.locals).id, req.body)))
  })
  student.get('/events/:id/groups/current', async (req, res) => {
    res.json({ membership: await currentGroup(db, parse(id, req.params.id), actor(res.locals).id) })
  })
  student.get('/events/:id/groups/invitations', async (req, res) => {
    res.json({ items: await pendingInvitations(db, parse(id, req.params.id), actor(res.locals).id) })
  })
  student.post('/events/:id/groups/invitations/accept', groupLimited, async (req, res) => {
    res.json(await write(tx => answerInvitation(tx, parse(id, req.params.id), actor(res.locals).id, req.body, true)))
  })
  student.post('/events/:id/groups/invitations/decline', groupLimited, async (req, res) => {
    res.json(await write(tx => answerInvitation(tx, parse(id, req.params.id), actor(res.locals).id, req.body, false)))
  })
  student.post('/events/:id/groups/:groupId/invitations/roll-number', groupLimited, async (req, res) => {
    res.status(201).json(await write(tx => inviteByRoll(tx, parse(id, req.params.id), parse(id, req.params.groupId), actor(res.locals).id, req.body)))
  })
  student.post('/events/:id/groups/:groupId/invitations/code', groupLimited, async (req, res) => {
    res.status(201).json(await write(tx => createJoinCode(tx, parse(id, req.params.id), parse(id, req.params.groupId), actor(res.locals).id)))
  })
  student.post('/events/:id/groups/:groupId/invitations/link', groupLimited, async (req, res) => {
    res.status(201).json(await write(tx => createJoinCode(tx, parse(id, req.params.id), parse(id, req.params.groupId), actor(res.locals).id, 'LINK')))
  })
  student.put('/events/:id/groups/:groupId/preferences', async (req, res) => {
    res.json(await write(tx => setGroupPreferences(tx, parse(id, req.params.id), parse(id, req.params.groupId), actor(res.locals).id, req.body)))
  })
  student.post('/events/:id/groups/:groupId/proposals', (_req, _res) => { throw problem('Collective booking proposals are no longer supported. Each student books their own bed.', 410) })
  student.get('/events/:id/groups/:groupId/recommendations', async (req, res) => {
    res.json(await groupRecommendations(db, parse(id, req.params.id), parse(id, req.params.groupId), actor(res.locals).id))
  })
  student.post('/events/:id/groups/:groupId/proposals/:proposalId/consent', (_req, _res) => { throw problem('Collective booking consent is no longer supported. Use a room invitation and book your own bed.', 410) })
  student.post('/events/:id/groups/:groupId/hold', (_req, _res) => { throw problem('Group holds are disabled. Each student must hold their own bed.', 410) })
  student.post('/events/:id/groups/:groupId/confirm', (_req, _res) => { throw problem('Group confirmation is disabled. Each student must confirm their own reservation.', 410) })
  student.get('/events', async (req, res) => {
    const page = readPage(req.query)
    const userId = actor(res.locals).id
    const where: Prisma.ImmersionEligibilityWhereInput = { student: { userId }, state: { in: [...eligibleStates] }, event: { managed: true, releasedAt: { not: null }, status: { not: 'DRAFT' } } }
    const [records, total, pending] = await db.$transaction([
      db.immersionEligibility.findMany({ where, ...pagination(page), include: { event: true }, orderBy: [{ event: { startsAt: 'desc' } }, { eventId: 'asc' }] }),
      db.immersionEligibility.count({ where }),
      db.immersionEligibility.count({ where: { ...where, state: 'PENDING_VERIFICATION', event: { managed: true, releasedAt: { not: null }, status: { notIn: [...terminal] } } } }),
    ])
    res.json({ ...pageResult(records.map(record => publicEvent(record.event)), total, page), pending })
  })
  student.get('/events/:id', async (req, res) => res.json(await studentDetail(db, parse(id, req.params.id), actor(res.locals).id)))
  student.put('/events/:id/attendance', async (req, res) => {
    res.json(await write(async tx => {
      const { event, student } = await studentAccess(tx, parse(id, req.params.id), actor(res.locals).id)
      return register(tx, event, student.id, req.body)
    }))
  })
  student.get('/events/:id/booking/availability', async (req, res) => {
    const eventKey = parse(id, req.params.id)
    await studentAccess(db, eventKey, actor(res.locals).id)
    res.json({ ...await availableBeds(db, eventKey, actor(res.locals).id), interval: '[start, end)' })
  })
  student.get('/events/:id/bookings', async (req, res) => {
    res.json({ items: await studentBookings(db, parse(id, req.params.id), actor(res.locals).id) })
  })
  student.post('/events/:id/bookings/hold', limited, async (req, res) => {
    try {
      const result = await write(tx => createHold(tx, parse(id, req.params.id), actor(res.locals).id, req.body))
      res.status(201).json(result)
    } catch (error) { mapBookingConflict(error) }
  })
  student.post('/events/:id/bookings/:bookingId/confirm', limited, async (req, res) => {
    try {
      const confirmation = parse(bookingConfirmationInput, req.body)
      const result = await write(tx => confirmHold(tx, parse(id, req.params.id), actor(res.locals).id, parse(bookingIdSchema, req.params.bookingId), confirmation.acknowledged))
      res.json(result)
    } catch (error) { mapBookingConflict(error) }
  })
  student.delete('/events/:id/bookings/:bookingId', async (req, res) => {
    res.json(await write(tx => cancelBooking(tx, parse(id, req.params.id), actor(res.locals).id, parse(bookingIdSchema, req.params.bookingId))))
  })
  student.post('/events/:id/bookings/waitlist', async (req, res) => {
    res.status(201).json(await write(tx => joinWaitlist(tx, parse(id, req.params.id), actor(res.locals).id)))
  })
  student.delete('/events/:id/bookings/waitlist', async (req, res) => {
    await write(tx => leaveWaitlist(tx, parse(id, req.params.id), actor(res.locals).id))
    res.status(204).end()
  })
  student.get('/notifications', async (req, res) => {
    const query = parse(pageSchema.extend({ unreadOnly: z.enum(['true','false']).optional() }).strict(), req.query)
    const { unreadOnly, ...page } = query
    const userId = actor(res.locals).id
    const scope = studentNotificationWhere(userId)
    const where: Prisma.NotificationWhereInput = unreadOnly === 'true' ? { AND: [scope, { readAt: null }] } : scope
    const [items, total, unread] = await db.$transaction([
      db.notification.findMany({ where, ...pagination(page), orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
      db.notification.count({ where }), db.notification.count({ where: { AND: [scope, { readAt: null }] } }),
    ])
    res.json({ ...pageResult(items, total, page), unread })
  })
  student.patch('/notifications/:id', async (req, res) => {
    const input = parse(z.object({ read: z.boolean() }).strict(), req.body)
    const userId = actor(res.locals).id
    const notificationId = parse(id, req.params.id)
    const readAt = input.read ? new Date() : null
    const result = await db.$transaction(async tx => {
      const updated = await tx.notification.updateMany({ where: { ...studentNotificationWhere(userId), id: notificationId }, data: { readAt } })
      if (updated.count) await tx.notificationDelivery.updateMany({ where: { notificationId, channel: 'IN_APP' }, data: { status: input.read ? 'READ' : 'SENT', readAt } })
      return updated
    })
    if (!result.count) throw problem('Notification not found.', 404)
    res.status(204).end()
  })
  student.post('/notifications/read-all', async (_req, res) => {
    const userId = actor(res.locals).id
    const readAt = new Date()
    await db.$transaction(async tx => {
      const updated = await tx.notification.updateMany({ where: { ...studentNotificationWhere(userId), readAt: null }, data: { readAt } })
      if (updated.count) await tx.notificationDelivery.updateMany({ where: { notification: { ...studentNotificationWhere(userId) }, channel: 'IN_APP', status: 'SENT', readAt: null }, data: { status: 'READ', readAt } })
    })
    res.status(204).end()
  })

  const staff = Router()
  router.use('/staff', auth.authorize('STAFF'), staff)
  staff.get('/check-in/counters', async (_req, res) => {
    const staffProfile = await db.staffProfile.findUnique({ where: { userId: actor(res.locals).id }, select: { id: true } })
    if (!staffProfile) throw problem('Staff profile not found.',403)
    const assignments = await db.counterStaffAssignment.findMany({ where: { staffId: staffProfile.id, counter: { status: 'ACTIVE' } }, include: { counter: { include: { hostel: { select: { name: true, instituteId: true } }, phase: { select: { name: true } } } } }, orderBy: { counter: { name: 'asc' } } })
    res.json({ items: assignments.map(assignment => ({ ...assignment, canCheckOut: assignment.canCheckIn })) })
  })
  staff.get('/arrival-queue', async (_req, res) => {
    const staffProfile = await db.staffProfile.findUnique({ where: { userId: actor(res.locals).id }, select: { id: true } })
    if (!staffProfile) throw problem('Staff profile not found.', 403)
    const assignments = await db.counterStaffAssignment.findMany({
      where: { staffId: staffProfile.id, canVerify: true, counter: { status: 'ACTIVE', phaseId: { not: null }, hostelId: { not: null } } },
      select: { counter: { select: { id: true, phaseId: true, hostelId: true } } },
    })
    const scopes = assignments.flatMap(({ counter }) => counter.phaseId && counter.hostelId
      ? [{ phaseId: counter.phaseId, bed: { room: { floor: { hostelId: counter.hostelId } } } }]
      : [])
    if (!scopes.length) return res.json({ items: [] })
    const bookings = await db.studentBooking.findMany({
      where: { status: 'CONFIRMED', cancelledAt: null, OR: scopes },
      select: {
        id: true, reference: true, phaseId: true, startsAt: true, endsAt: true,
        student: { select: { registrationNo: true, user: { select: { name: true } } } },
        phase: { select: { name: true, number: true } },
        bed: {
          select: {
            label: true,
            room: {
              select: {
                number: true,
                floor: { select: { label: true, hostel: { select: { id: true, name: true } } } },
              },
            },
          },
        },
        admission: { select: { state: true, checkedInAt: true } },
        arrivalSlots: { where: { cancelledAt: null }, select: { slot: { select: { startsAt: true, endsAt: true } } }, take: 1 },
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 100,
    })
    res.json({ items: bookings.map(booking => ({ ...booking, hostel: booking.bed.room.floor.hostel })) })
  })
  staff.get('/gate/operations/:idempotencyKey', async (req, res) => {
    const idempotencyKey = z.string().uuid().parse(req.params.idempotencyKey)
    const counterId = parse(passIdSchema, req.query.counterId)
    const staffProfile = await db.staffProfile.findUnique({ where: { userId: actor(res.locals).id }, select: { id: true } })
    const assignment = staffProfile && await db.counterStaffAssignment.findFirst({ where: { staffId: staffProfile.id, counterId, counter: { status: 'ACTIVE' } }, select: { counterId: true, canCheckIn: true, canIssueKeys: true } })
    if (!staffProfile || !assignment) throw problem('Current counter assignment is required to reconcile a gate operation.', 403)
    const admission = await db.physicalAdmission.findFirst({ where: { idempotencyKey, staffId: staffProfile.id, counterId }, select: { id: true, state: true, checkedInAt: true, booking: { select: { reference: true } } } })
    if (admission) {
      if (!assignment.canCheckIn) throw problem('Current admission permission is required to reconcile this operation.', 403)
      return res.json({ status: 'COMMITTED', operation: admission.state === 'CHECKED_IN' ? 'Physical admission' : 'Admission verification', reference: admission.booking.reference, committedAt: admission.checkedInAt })
    }
    const checkout = await db.checkoutRecord.findFirst({ where: { idempotencyKey, staffId: staffProfile.id, counterId }, select: { id: true, departureAt: true, booking: { select: { reference: true } } } })
    if (checkout) {
      if (!assignment.canCheckIn) throw problem('Current checkout permission is required to reconcile this operation.', 403)
      return res.json({ status: 'COMMITTED', operation: 'Physical departure', reference: checkout.booking.reference, committedAt: checkout.departureAt })
    }
    const custody = await db.keyCustody.findFirst({ where: { idempotencyKey, issuedById: staffProfile.id, counterId }, select: { id: true, acknowledgedAt: true, booking: { select: { reference: true } } } })
    if (custody) {
      if (!assignment.canIssueKeys) throw problem('Current key custody permission is required to reconcile this operation.', 403)
      return res.json({ status: 'COMMITTED', operation: 'Key handover', reference: custody.booking.reference, committedAt: custody.acknowledgedAt })
    }
    const keyReturn = await db.keyReturnEvent.findFirst({ where: { idempotencyKey, staffId: staffProfile.id, counterId }, select: { id: true, returnedAt: true, custody: { select: { booking: { select: { reference: true } } } } } })
    if (keyReturn) {
      if (!assignment.canIssueKeys) throw problem('Current key custody permission is required to reconcile this operation.', 403)
      return res.json({ status: 'COMMITTED', operation: 'Key return', reference: keyReturn.custody.booking.reference, committedAt: keyReturn.returnedAt })
    }
    return res.json({ status: 'NOT_COMMITTED' })
  })
  staff.post('/passes/verify', limited, async (req, res) => {
    const input = parse(z.object({ counterId: passIdSchema, token: z.string().min(30).max(100) }).strict(), req.body)
    const { assignment } = await authorizedCounter(db as unknown as Db, actor(res.locals).id, input.counterId, 'canVerify')
    const { pass, booking } = await verifyPassToken(db, input.token)
    const counter = assignment.counter
    const hostelId = booking.bed.room.floor.hostelId
    if ((counter.hostelId && counter.hostelId !== hostelId) || !counter.phaseId || counter.phaseId !== booking.phaseId) throw problem('This reservation is outside the assigned counter scope.',403)
    await write(tx => tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: booking.eventId, targetType: 'DIGITAL_PASS', targetId: pass.id, action: 'DIGITAL_PASS_SCANNED', detail: { counterId: counter.id, phaseId: booking.phaseId } } }))
    res.json({ valid: true, pass: { id: pass.id, version: pass.version, status: pass.status, expiresAt: pass.expiresAt },
      reservation: { id: booking.id, reference: booking.reference, phase: booking.phase?.name, phaseId: booking.phaseId,
        bedId: booking.bedId,
        accommodationStartsAt: booking.startsAt, accommodationEndsAt: booking.endsAt,
        student: { name: booking.student.user.name, rollNumber: booking.student.registrationNo, programme: booking.student.batch.programme.name,
          semester: booking.student.semester?.name ?? null }, hostel: booking.bed.room.floor.hostel.name,
        block: booking.bed.room.floor.block?.name ?? null, floor: booking.bed.room.floor.label, room: booking.bed.room.number, bed: booking.bed.label },
      next: 'Verify the student’s institute identity and confirm room readiness before check-in.' })
  })
  staff.get('/lookup', limited, async (req, res) => {
    const query = parse(z.object({ counterId: passIdSchema, value: z.string().trim().min(1).max(80) }).strict(), req.query)
    const { assignment } = await authorizedCounter(db as unknown as Db, actor(res.locals).id, query.counterId, 'canVerify')
    if (!assignment.counter.phaseId) throw problem('A phase-specific counter is required for manual student lookup.',403)
    const booking = await db.studentBooking.findFirst({
      where: { status: 'CONFIRMED', phaseId: assignment.counter.phaseId, OR: [{ reference: query.value }, { student: { is: { registrationNo: query.value } } }],
        bed: { room: { floor: { hostelId: assignment.counter.hostelId ?? undefined } } } },
      include: {
        student: { include: { user: { select: { name: true } }, batch: { include: { programme: true } }, semester: true } },
        phase: true, bed: { include: { room: { include: { floor: { include: { hostel: true, block: true } } } } } },
      },
    })
    if (!booking) throw problem('No confirmed reservation matched that exact reference or roll number in this counter’s scope.',404)
    if (assignment.counter.phaseId && assignment.counter.phaseId !== booking.phaseId) throw problem('Reservation belongs to a different phase.',403)
    await write(tx => tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: booking.eventId, targetType: 'STUDENT_BOOKING', targetId: booking.id, action: 'MANUAL_RESERVATION_LOOKUP', detail: { counterId: assignment.counter.id } } }))
    res.json({ id: booking.id, reference: booking.reference, phase: booking.phase?.name, phaseId: booking.phaseId, bedId: booking.bedId, accommodationStartsAt: booking.startsAt, accommodationEndsAt: booking.endsAt,
      student: { name: booking.student.user.name, rollNumber: booking.student.registrationNo, programme: booking.student.batch.programme.name, semester: booking.student.semester?.name ?? null },
      hostel: booking.bed.room.floor.hostel.name, block: booking.bed.room.floor.block?.name ?? null, floor: booking.bed.room.floor.label, room: booking.bed.room.number, bed: booking.bed.label })
  })
  staff.post('/check-in', limited, async (req, res) => {
    const input = parse(checkInInput, req.body)
    res.status(201).json(await write(tx => checkInReservation(tx, actor(res.locals).id, input)))
  })
  staff.post('/readiness', limited, async (req, res) => {
    const input = parse(readinessInput, req.body)
    res.json(await write(async tx => {
      const { staff: staffRecord, assignment } = await authorizedCounter(tx, actor(res.locals).id, input.counterId, 'canConfirmReadiness')
      const phase = await tx.immersionPhase.findUnique({ where: { id: input.phaseId }, select: { id: true, eventId: true } })
      if (!phase || assignment.counter.phaseId !== phase.id) throw problem('Phase is outside the assigned counter.',403)
      const bed = input.bedId ? await tx.bed.findUnique({ where: { id: input.bedId }, include: { room: { include: { floor: true } } } }) : null
      const room = input.roomId ? await tx.room.findUnique({ where: { id: input.roomId }, include: { floor: true } }) : null
      const hostelId = bed?.room.floor.hostelId ?? room?.floor.hostelId
      if (!hostelId || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || (staffRecord.hostelId && staffRecord.hostelId !== hostelId)) throw problem('Readiness target is outside the assigned hostel.',403)
      const record = await tx.roomReadiness.create({ data: { phaseId: phase.id, bedId: bed?.id ?? null, roomId: room?.id ?? null, status: input.status, reason: input.reason, confirmedById: staffRecord.id } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, immersionId: phase.eventId, targetType: input.bedId ? 'BED_READINESS' : 'ROOM_READINESS', targetId: input.bedId ?? input.roomId,
        action: 'ROOM_READINESS_RECORDED', detail: { status: input.status, reason: input.reason } } })
      if (input.status !== 'READY') {
        const booking = await tx.studentBooking.findFirst({ where: { phaseId: phase.id, status: 'CONFIRMED', ...(bed ? { bedId: bed.id } : { bed: { roomId: room!.id } }) }, select: { id: true, studentId: true } })
        if (booking && !await tx.assistanceCase.findFirst({ where: { bookingId: booking.id, category: 'ROOM_NOT_READY', status: { in: ['OPEN','IN_PROGRESS','ESCALATED'] } } })) {
          await tx.assistanceCase.create({ data: { caseNumber: 'CS-' + randomUUID().slice(0,12).toUpperCase(), studentId: booking.studentId, bookingId: booking.id,
            phaseId: phase.id, hostelId, category: 'ROOM_NOT_READY', priority: 1, summary: 'Assigned room or bed is not ready.', notes: input.reason } })
        }
      }
      return record
    }))
  })
  staff.get('/keys', async (req, res) => {
    const query = parse(z.object({ counterId: passIdSchema, bookingId: passIdSchema }).strict(), req.query)
    const { staff: staffRecord, assignment } = await authorizedCounter(db as unknown as Db, actor(res.locals).id, query.counterId, 'canIssueKeys')
    const booking = await db.studentBooking.findUnique({ where: { id: query.bookingId }, include: { bed: { include: { room: { include: { floor: true } } } } } })
    if (!booking || booking.status !== 'CONFIRMED' || !await db.physicalAdmission.findFirst({ where: { bookingId: booking.id, state: 'CHECKED_IN' }, select: { id: true } })) throw problem('A checked-in confirmed reservation is required.',404)
    const hostelId = booking.bed.room.floor.hostelId
    if ((staffRecord.hostelId && staffRecord.hostelId !== hostelId) || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || assignment.counter.phaseId !== booking.phaseId) throw problem('Reservation is outside your assigned counter scope.',403)
    const items = await db.keyAsset.findMany({ where: { hostelId, roomId: booking.bed.roomId, OR: [{ bedId: booking.bedId }, { bedId: null }], status: { in: ['AVAILABLE','ISSUED'] } },
      orderBy: [{ code: 'asc' }], select: { id: true, code: true, label: true, shared: true, status: true,
        custodies: { where: { returnedAt: null }, select: { id: true, bookingId: true, admissionId: true, studentId: true } } } })
    res.json({ items: items.map(({ custodies, ...asset }) => ({ ...asset, custody: custodies })) })
  })
  staff.post('/keys/issue', limited, async (req, res) => {
    const input = parse(keyIssueInput.extend({ counterId: passIdSchema }).strict(), req.body)
    res.status(201).json(await write(async tx => {
      const { staff: staffRecord, assignment } = await authorizedCounter(tx, actor(res.locals).id, input.counterId, 'canIssueKeys')
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.idempotencyKey}))`
      const replay = await tx.keyCustody.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, keyAssetId: true, bookingId: true, admissionId: true, issuedById: true, counterId: true } })
      if (replay) {
        if (replay.keyAssetId !== input.keyAssetId || replay.bookingId !== input.bookingId || replay.admissionId !== input.admissionId || replay.issuedById !== staffRecord.id || replay.counterId !== input.counterId) throw problem('This key handover identifier was already used for a different operation.', 409)
        return { issued: true, custody: replay, replayed: true }
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.keyAssetId}))`
      const booking = await tx.studentBooking.findUnique({ where: { id: input.bookingId }, include: { bed: { include: { room: { include: { floor: true } } } } } })
      const admission = await tx.physicalAdmission.findFirst({ where: { id: input.admissionId, bookingId: input.bookingId, state: 'CHECKED_IN' } })
      const asset = await tx.keyAsset.findUnique({ where: { id: input.keyAssetId } })
      if (!booking || !admission || !asset || asset.status === 'RETIRED' || asset.status === 'DAMAGED' || asset.status === 'LOST') throw problem('A valid checked-in reservation and operational key are required.',409)
      const hostelId = booking.bed.room.floor.hostelId
      if (asset.hostelId !== hostelId || asset.roomId !== booking.bed.roomId || (asset.bedId && asset.bedId !== booking.bedId) || (staffRecord.hostelId && staffRecord.hostelId !== hostelId)
        || (assignment.counter.hostelId && assignment.counter.hostelId !== hostelId) || assignment.counter.phaseId !== booking.phaseId) throw problem('Key or reservation is outside your assigned room or hostel.',403)
      const custody = await tx.keyCustody.findFirst({ where: { keyAssetId: asset.id, returnedAt: null } })
      if (custody) {
        if (asset.shared && custody.bookingId !== booking.id && custody.admissionId === admission.id) return { issued: false, sharedKeyAlreadyIssued: true, custodyId: custody.id }
        throw problem('This physical key already has an active custodian.',409)
      }
      const saved = await tx.keyCustody.create({ data: { keyAssetId: asset.id, bookingId: booking.id, admissionId: admission.id, studentId: booking.studentId,
        issuedById: staffRecord.id, counterId: input.counterId, idempotencyKey: input.idempotencyKey, acknowledgedAt: new Date(), notes: input.notes || null } })
      await tx.keyAsset.update({ where: { id: asset.id }, data: { status: 'ISSUED' } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'KEY_CUSTODY', targetId: saved.id, action: 'ROOM_KEY_ISSUED' } })
      return { issued: true, custody: saved }
    }))
  })
  staff.get('/assistance-cases', async (req, res) => {
    const page = readPage(req.query)
    const assignedHostel = await staffHostel(db, actor(res.locals))
    const where: Prisma.AssistanceCaseWhereInput = { ...(assignedHostel ? { hostelId: assignedHostel } : { id: '__none__' }) }
    const [items,total] = await db.$transaction([
      db.assistanceCase.findMany({ where, ...pagination(page), orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }], include: { student: { select: { registrationNo: true, user: { select: { name: true } } } }, booking: { select: { reference: true } } } }),
      db.assistanceCase.count({ where }),
    ])
    res.json(pageResult(items,total,page))
  })
  staff.post('/assistance-cases', limited, async (req, res) => {
    const input = parse(z.object({ bookingId: passIdSchema.optional(), category: text(60), priority: z.number().int().min(1).max(5).default(2), summary: text(240), notes: z.string().trim().max(2000).default('') }).strict(), req.body)
    res.status(201).json(await write(async tx => {
      const hostelId = await staffHostel(tx, actor(res.locals))
      if (!hostelId) throw problem('No assigned hostel is configured for this staff account.',403)
      const booking = input.bookingId ? await tx.studentBooking.findFirst({ where: { id: input.bookingId, bed: { room: { floor: { hostelId } } } }, select: { id: true, studentId: true, phaseId: true } }) : null
      if (input.bookingId && !booking) throw problem('Reservation is outside your assigned hostel.',403)
      const record = await tx.assistanceCase.create({ data: { caseNumber: 'CS-' + randomUUID().slice(0,12).toUpperCase(), bookingId: booking?.id,
        studentId: booking?.studentId, phaseId: booking?.phaseId, hostelId, category: input.category, priority: input.priority, summary: input.summary, notes: input.notes } })
      await tx.auditLog.create({ data: { actorId: actor(res.locals).id, targetType: 'ASSISTANCE_CASE', targetId: record.id, action: 'ASSISTANCE_CASE_CREATED' } })
      return record
    }))
  })
  const assignedScope = (hostelId: string): Prisma.ImmersionEventWhereInput => ({ managed: true, releasedAt: { not: null },
    allocations: { some: { active: true, bed: { room: { floor: { hostelId } } } } },
    status: { notIn: ['ARCHIVED','CANCELLED'] } })
  staff.get('/groups', async (req, res) => {
    const query = parse(pageSchema.extend({ eventId: id.optional() }).strict(), req.query)
    const assigned = await staffHostel(db, actor(res.locals))
    if (!assigned) { res.json(pageResult([], 0, query)); return }
    const where: Prisma.RoommateGroupWhereInput = {
      ...(query.eventId ? { eventId: query.eventId } : {}),
      event: assignedScope(assigned),
      bookings: { some: { bed: { room: { floor: { hostelId: assigned } } } } },
    }
    const [items,total] = await db.$transaction([
      db.roommateGroup.findMany({ where, ...pagination(query), orderBy: [{ lastActivityAt: 'desc' }, { id: 'asc' }], select: {
        id: true, eventId: true, name: true, category: true, status: true, event: { select: { name: true, startsAt: true, timezone: true } },
        members: { where: { status: 'ACTIVE' }, select: { student: { select: { registrationNo: true, user: { select: { name: true } } } } } },
        bookings: { where: { bed: { room: { floor: { hostelId: assigned } } } }, select: { status: true, bed: { select: groupBedSelect } } },
      } }), db.roommateGroup.count({ where }),
    ])
    res.json(pageResult(items,total,query))
  })
  staff.get('/events', async (req, res) => {
    const page = readPage(req.query)
    const assigned = await staffHostel(db, actor(res.locals))
    if (!assigned) { res.json(pageResult([], 0, page)); return }
    const where = assignedScope(assigned)
    const [rows, total] = await db.$transaction([
      db.immersionEvent.findMany({ where, ...pagination(page), orderBy: eventOrder }), db.immersionEvent.count({ where }),
    ])
    res.json(pageResult(rows.map(publicEvent), total, page))
  })
  staff.get('/events/:id', async (req, res) => {
    const assigned = await staffHostel(db, actor(res.locals))
    const event = assigned ? await db.immersionEvent.findFirst({ where: { id: parse(id, req.params.id), ...assignedScope(assigned) } }) : null
    if (!event || !assigned) throw problem('Immersion not found.', 404)
    const capacity = await liveCapacity(db, event, assigned)
    const categories = capacity.map(row => row.category)
    const [arrivals, announcements] = await Promise.all([
      db.immersionRegistration.groupBy({ by: ['arrival'], where: { eventId: event.id, attendance: 'ATTENDING', accommodation: true,
        student: { accommodationCategory: { in: categories, mode: 'insensitive' } } }, _count: true, orderBy: { arrival: 'asc' } }),
      db.announcement.findMany({ where: { eventId: event.id, status: 'PUBLISHED', batchId: null }, select: { id: true, title: true, body: true, priority: true }, take: 50, orderBy: { priority: 'desc' } }),
    ])
    res.json({ event: publicEvent(event), capacity, arrivals, announcements })
  })
  staff.get('/events/:id/allocations', async (req, res) => {
    const page = readPage(req.query)
    const assigned = await staffHostel(db, actor(res.locals))
    const event = assigned ? await db.immersionEvent.findFirst({ where: { id: parse(id, req.params.id), ...assignedScope(assigned) }, select: { id: true } }) : null
    if (!assigned || !event) throw problem('Immersion not found.', 404)
    res.json(await allocations(db, event.id, page, assigned))
  })
  return router
}
