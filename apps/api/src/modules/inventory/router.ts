import express, { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { InventoryKind, OperationKind, Prisma, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import type { createAuth } from '../auth.js'
import { ApiError } from '../../middleware/errors.js'
import { type Actor, createItem, editItem, inventoryWrite, locate, missing } from './core.js'
import { detail, listInventory, staffHostel, statistics } from './read.js'
import { archiveInput, id, listQuery, parse } from './validation.js'
import { schedule, cancel } from './maintenance.js'
import { confirmSchema, execute, preview, type Progress } from './bulk.js'
import { csv, csvType, maxFileSize, parseUpload, template, xlsxType } from './files.js'
import { offerNextPhaseWaitlist } from '../immersion/waitlist.js'

type Auth = ReturnType<typeof createAuth>
const resources: Array<[string, InventoryKind]> = [['hostels','HOSTEL'], ['blocks','BLOCK'], ['floors','FLOOR'], ['rooms','ROOM'], ['beds','BED']]
const paging = listQuery.pick({ page: true, limit: true, hostelId: true }).strict()
const pageOptions = ({ page, limit }: { page: number; limit: number }) => ({ skip: (page - 1) * limit, take: limit })
const errorsSchema = z.array(z.object({ line: z.number().int(), message: z.string().max(3000) }).strict()).max(501)
const actorOf = (locals: { user?: Actor }) => locals.user!

export function createInventory(db: PrismaClient, auth: Auth) {
  const router = Router()
  router.use(auth.authenticate, auth.authorize('ADMIN', 'STAFF'))
  router.use(express.json({ limit: '1mb', inflate: false }))
  const admin = auth.authorize('ADMIN')
  const jobs = new Map<string, { value: Progress; expires: number }>()
  const update = (key: string, value: Progress) => {
    const now = Date.now()
    for (const [id, job] of jobs) if (job.expires < now) jobs.delete(id)
    if (jobs.size >= 300 && !jobs.has(key)) jobs.delete(jobs.keys().next().value!)
    jobs.set(key, { value, expires: now + 600_000 })
  }
  const expensive = rateLimit({
    windowMs: 60_000, limit: 35, standardHeaders: true, legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many inventory operations. Try again in a minute.')),
  })

  router.get('/institutes', admin, async (_request, response) => {
    response.json(await db.institute.findMany({ select: { id: true, name: true, code: true, isDemo: true }, orderBy: { name: 'asc' }, take: 100 }))
  })
  router.get('/stats', rateLimit({
    windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many analytics requests. Try again in a minute.')),
  }), async (request, response) => {
    const query = parse(listQuery.pick({ instituteId: true, hostelId: true }).strict(), request.query)
    const assigned = await staffHostel(db, actorOf(response.locals))
    if (assigned === null || (assigned && query.hostelId && query.hostelId !== assigned)) throw missing()
    response.json(await statistics(db, assigned ?? query.hostelId, query.instituteId))
  })

  for (const [path, kind] of resources) {
    router.get('/' + path, async (request, response) => {
      const query = parse(listQuery, request.query)
      response.json(await listInventory(db, kind, query, await staffHostel(db, actorOf(response.locals))))
    })
    router.get('/' + path + '/:id', async (request, response) => {
      response.json(await detail(db, kind, parse(id, request.params.id), await staffHostel(db, actorOf(response.locals))))
    })
    router.post('/' + path, admin, async (request, response) => {
      const actor = actorOf(response.locals)
      const record = await inventoryWrite(db, tx => createItem(tx, actor, kind, request.body))
      response.status(201).json(record)
    })
    router.patch('/' + path + '/:id', admin, async (request, response) => {
      const key = parse(id, request.params.id)
      const actor = actorOf(response.locals)
      response.json(await inventoryWrite(db, async tx => editItem(tx, actor, await locate(tx, kind, key), request.body)))
    })
    router.delete('/' + path + '/:id', admin, async (request, response) => {
      const key = parse(id, request.params.id)
      const input = parse(archiveInput, request.body)
      const actor = actorOf(response.locals)
      response.json(await inventoryWrite(db, async tx => editItem(tx, actor, await locate(tx, kind, key), {
        ...input, status: kind === 'BED' ? 'RETIRED' : 'ARCHIVED',
      })))
    })
  }

  router.get('/maintenance', async (request, response) => {
    const query = parse(paging, request.query)
    const assigned = await staffHostel(db, actorOf(response.locals))
    if (assigned === null || (assigned && query.hostelId && query.hostelId !== assigned)) throw missing()
    const where = { hostelId: assigned ?? query.hostelId }
    const [items, total] = await db.$transaction([
      db.maintenance.findMany({ where, ...pageOptions(query), orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], include: { hostel: { select: { name: true } }, block: { select: { name: true } }, floor: { select: { label: true } }, room: { select: { number: true } }, bed: { select: { label: true } } } }),
      db.maintenance.count({ where }),
    ])
    response.json({ items, total, page: query.page, limit: query.limit })
  })
  router.post('/maintenance', admin, async (request, response) => {
    response.status(201).json(await inventoryWrite(db, tx => schedule(tx, actorOf(response.locals), request.body)))
  })
  router.delete('/maintenance/:id', admin, async (request, response) => {
    response.json(await inventoryWrite(db, async tx => {
      const record = await cancel(tx, actorOf(response.locals), parse(id, request.params.id))
      const bed: Prisma.BedWhereInput = record.kind === 'BED' ? { id: record.targetId }
        : record.kind === 'ROOM' ? { roomId: record.targetId }
          : record.kind === 'FLOOR' ? { room: { floorId: record.targetId } }
            : record.kind === 'BLOCK' ? { room: { floor: { blockId: record.targetId } } }
              : { room: { floor: { hostelId: record.targetId } } }
      const allocations = await tx.phaseBedAllocation.findMany({ where: { active: true, bed }, select: { phaseId: true }, distinct: ['phaseId'] })
      let offersCreated = 0
      for (const allocation of allocations) if (await offerNextPhaseWaitlist(tx, allocation.phaseId)) offersCreated++
      return { ...record, waitlistOffersCreated: offersCreated }
    }))
  })

  for (const [path, kind] of [['generator', 'GENERATE'], ['imports', 'IMPORT']] as const satisfies Array<[string, OperationKind]>) {
    router.post('/' + path + '/preview', admin, expensive, async (request, response) => {
      response.json(await preview(db, kind, request.body))
    })
    router.post('/' + path + '/confirm', admin, expensive, async (request, response) => {
      const actor = actorOf(response.locals)
      const payload = parse(confirmSchema, request.body)
      const job = actor.id + ':' + kind + ':' + payload.key
      update(job, { phase: 'QUEUED' })
      try {
        const result = await inventoryWrite(db, tx => execute(tx, actor, kind, payload, progress => update(job, progress)))
        update(job, { phase: 'COMMITTED' })
        response.status(result.replayed ? 200 : 201).json(result)
      } catch (error) {
        update(job, { phase: 'FAILED' })
        throw error
      }
    })
    router.get('/' + path + '/progress/:key', admin, async (request, response) => {
      const actorId = actorOf(response.locals).id
      const key = parse(z.string().uuid(), request.params.key)
      const saved = await db.inventoryOperation.findUnique({ where: { actorId_kind_key: { actorId, kind, key } }, select: { id: true } })
      const job = jobs.get(actorId + ':' + kind + ':' + key)
      response.json(saved ? { phase: 'COMMITTED' } : job && job.expires > Date.now() ? job.value : { phase: 'QUEUED' })
    })
  }
  router.post('/imports/file', admin, expensive, express.raw({ type: [csvType, xlsxType], limit: maxFileSize, inflate: false }), async (request, response) => {
    response.json(await parseUpload(request.body, request.get('content-type')?.split(';')[0].toLowerCase()))
  })
  router.get('/imports/template/:format', admin, async (request, response) => {
    const format = parse(z.enum(['csv', 'xlsx']), request.params.format)
    response.attachment('campussync-inventory.' + format).type(format === 'csv' ? csvType : xlsxType).send(await template(format))
  })
  router.post('/imports/errors', admin, async (request, response) => {
    const issues = parse(errorsSchema, request.body)
    response.attachment('campussync-import-errors.csv').type(csvType).send(csv([['row', 'error'], ...issues.map(issue => [issue.line, issue.message])]))
  })
  router.get('/imports/history', admin, async (request, response) => {
    const query = parse(paging.omit({ hostelId: true }), request.query)
    const where = { kind: 'IMPORT' as const }
    const [items, total] = await db.$transaction([
      db.inventoryOperation.findMany({ where, ...pageOptions(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, summary: true, createdAt: true, actor: { select: { name: true } } } }),
      db.inventoryOperation.count({ where }),
    ])
    response.json({ items, total, page: query.page, limit: query.limit })
  })
  router.get('/activity', admin, async (request, response) => {
    const query = parse(paging, request.query)
    const where = { action: { startsWith: 'INVENTORY_' }, inventoryHostelId: query.hostelId }
    const [items, total] = await db.$transaction([
      db.auditLog.findMany({ where, ...pageOptions(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { actor: { select: { name: true } } } }),
      db.auditLog.count({ where }),
    ])
    response.json({ items, total, page: query.page, limit: query.limit })
  })
  return router
}
