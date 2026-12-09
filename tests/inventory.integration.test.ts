import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import ExcelJS from 'exceljs'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../apps/api/src/app'
import { readConfig } from '../apps/api/src/config/env'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety'

assertQaEnvironment()
const config = readConfig()
const db = new PrismaClient()
const api = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
const prefix = '/api/inventory'
const excelType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const authHeaders = { Origin: config.APP_ORIGIN, 'X-Campus-Request': '1' }
const tag = randomUUID().slice(0, 8).toUpperCase()
let admin: string
let staff: string
let student: string
let instituteId: string
let hostelId: string
let blockId: string
let floorId: string
let roomId: string

const get = (path: string, token = admin) => api.get(prefix + path).set('Authorization', token)
const post = (path: string, body: unknown, token = admin) => api.post(prefix + path).set('Authorization', token).send(body as object)
const patch = (path: string, body: unknown) => api.patch(prefix + path).set('Authorization', admin).send(body as object)
const remove = (path: string, body = {}) => api.delete(prefix + path).set('Authorization', admin).send(body)

async function login(name: string) {
  const result = await api.post('/api/auth/login').set(authHeaders).send({ email: name + '@campussync.example', password: process.env.DEMO_PASSWORD }).expect(200)
  return 'Bearer ' + result.body.accessToken
}

beforeAll(async () => {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  ;[admin, staff, student] = await Promise.all([login('admin01'), login('staff01'), login('student0001')])
  const institute = await db.institute.create({ data: { code: 'QA-' + tag, name: 'Synthetic inventory QA ' + tag, isDemo: true } })
  instituteId = institute.id
})
afterAll(async () => { await db.$disconnect() })

describe.sequential('inventory REST integration', () => {
  it('creates and edits hostels, with pagination and a unique code', async () => {
    const input = { instituteId, name: 'Test Hostel ' + tag, code: 'TEST', audience: 'MEN', contact: 'Demo help desk' }
    const created = await post('/hostels', input).expect(201)
    hostelId = created.body.id
    await post('/hostels', { ...input, name: 'Duplicate code' }).expect(409)
    await patch('/hostels/' + hostelId, { description: 'QA synthetic workspace', location: 'Demo campus', facilities: ['Study lounge'] }).expect(200)
    const found = await get('/hostels?instituteId=' + instituteId + '&q=TEST&limit=1').expect(200)
    expect(found.body.total).toBe(1)
    expect(found.body.items[0]).toMatchObject({ code: 'TEST', description: 'QA synthetic workspace', isDemo: true })
    await get('/hostels/' + hostelId).expect(200)
  })

  it('validates parent-child scope and unique floor labels with and without blocks', async () => {
    const created = await post('/blocks', { hostelId, name: 'Block A', code: 'A' }).expect(201)
    blockId = created.body.id
    await post('/floors', { hostelId: 'demo-kalam', blockId, label: 'Invalid', level: 9 }).expect(400)
    const floor = await post('/floors', { hostelId, blockId, label: 'Ground', level: 0 }).expect(201)
    floorId = floor.body.id
    await post('/floors', { hostelId, blockId, label: 'ground', level: 1 }).expect(409)
    await post('/floors', { hostelId, label: 'Ground', level: 0 }).expect(201)
    await post('/floors', { hostelId, label: 'GROUND', level: 1 }).expect(409)
    const page = await get('/floors?hostelId=' + hostelId + '&blockId=unblocked').expect(200)
    expect(page.body.items).toHaveLength(1)
  })

  it('enforces case-insensitive room and bed identifiers and maintains capacity atomically', async () => {
    const room = await post('/rooms', { floorId, number: 'a-G01', capacity: 2, bedLabels: ['L', 'R'], notes: 'Private room notes' }).expect(201)
    roomId = room.body.id
    await post('/rooms', { floorId, number: 'A-g01', capacity: 1 }).expect(409)
    await post('/beds', { roomId, label: 'l' }).expect(409)
    const added = await post('/beds', { roomId, label: 'U' }).expect(201)
    const protectedBed = await db.bed.findFirstOrThrow({ where: { roomId, label: 'L' } })
    await db.inventoryProtection.create({ data: { bedId: protectedBed.id, reference: 'Synthetic protection' } })
    await patch('/rooms/' + roomId, { capacity: 2 }).expect(409)
    await patch('/rooms/' + roomId, { capacity: 2, retireBedIds: [protectedBed.id] }).expect(409)
    await remove('/beds/' + protectedBed.id, { acknowledgeProtected: true }).expect(409)
    await patch('/rooms/' + roomId, { capacity: 2, retireBedIds: [added.body.id] }).expect(200)
    await patch('/rooms/' + roomId, { capacity: 3, bedLabels: ['U'] }).expect(409)
    await patch('/rooms/' + roomId, { capacity: 3, bedLabels: ['D'] }).expect(200)
    const beds = await db.bed.findMany({ where: { roomId } })
    const saved = await db.room.findUniqueOrThrow({ where: { id: roomId } })
    expect(saved.capacity).toBe(beds.filter(bed => bed.status !== 'RETIRED').length)
    expect(beds.find(bed => bed.id === added.body.id)?.status).toBe('RETIRED')
    await expect(db.$executeRaw`UPDATE "Room" SET capacity = 9 WHERE id = ${roomId}`).rejects.toThrow()
    expect((await db.room.findUniqueOrThrow({ where: { id: roomId } })).capacity).toBe(3)
  })

  it('validates mixed generation, creates hundreds atomically and safely replays a committed operation', async () => {
    const invalid = { hostelId, floors: [{ blockId, label: 'Ground', level: 0, prefix: 'A-G', suffix: '', start: 1, digits: 2, count: 1, capacities: [2], bedLabels: ['L','R'] }] }
    const rejected = await post('/generator/preview', invalid).expect(200)
    expect(rejected.body.issues[0].message).toContain('Existing bed labels')
    await post('/generator/preview', { ...invalid, hostelId: 'demo-kalam' }).expect(400)
    const input = { hostelId, floors: [
      { blockId, label: 'Mezzanine', level: 2, prefix: 'A-', suffix: '', start: 201, digits: 3, count: 151, capacities: [2, 3], bedLabels: ['A','B','C'] },
      { blockId: null, label: 'Upper', level: 1, prefix: 'U', suffix: '-W', start: 1, digits: 3, count: 150, capacities: [4] },
    ] }
    const plan = await post('/generator/preview', input).expect(200)
    expect(plan.body.issues).toEqual([])
    expect(plan.body.summary).toMatchObject({ rooms: 301, beds: 977 })
    const confirmation = { input, token: plan.body.token, key: randomUUID() }
    const result = await post('/generator/confirm', confirmation).expect(201)
    const retry = await post('/generator/confirm', confirmation).expect(200)
    expect(retry.body).toMatchObject({ id: result.body.id, replayed: true })
    expect((await get('/generator/progress/' + confirmation.key).expect(200)).body.phase).toBe('COMMITTED')
    await post('/generator/confirm', { ...confirmation, input: invalid }).expect(409)
    const second = await post('/generator/preview', input).expect(200)
    expect(second.body.issues).toHaveLength(301)
    const duplicates = await post('/generator/preview', { ...input, floors: [{ ...input.floors[0], count: 1, label: 'Another', level: 3, bedLabels: ['X', 'x'] }] }).expect(200)
    expect(duplicates.body.issues[0].message).toContain('unique')
  })

  type FileRow = { line: number; values: string[] }
  const row = (roomNumber: string, extra = {}) => ({
    line: 2, hostelCode: 'IMPORTED', hostelName: 'Synthetic Import Hostel', blockCode: 'B', floorLabel: 'Ground',
    roomNumber, capacity: 2, roomType: 'Double', status: 'ACTIVE', ...extra,
  })
  const inputFor = (rows: unknown[], mode = 'CREATE') => ({ instituteId, mode, rows })

  async function importRows(input: ReturnType<typeof inputFor>) {
    const plan = await post('/imports/preview', input).expect(200)
    expect(plan.body.issues).toEqual([])
    return post('/imports/confirm', { input, token: plan.body.token, key: randomUUID() }).expect(201)
  }

  it('reads downloadable CSV and XLSX templates and imports real files', async () => {
    const csvTemplate = await get('/imports/template/csv').expect(200)
    const csvFile = await api.post(prefix + '/imports/file').set('Authorization', admin).set('Content-Type', 'text/csv').send(csvTemplate.text).expect(200)
    expect(csvFile.body.headers).toContain('hostel_code')
    await importRows(inputFor(csvFile.body.rows.map((item: FileRow) => row(item.values[4]))))

    const xlsxTemplate = await get('/imports/template/xlsx').buffer(true).parse((res, done) => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => done(null, Buffer.concat(chunks)))
    }).expect(200)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Uint8Array.from(xlsxTemplate.body).buffer)
    workbook.worksheets[0].getCell('E2').value = 'G02'
    const xlsxFile = await api.post(prefix + '/imports/file').set('Authorization', admin).set('Content-Type', excelType)
      .send(Buffer.from(await workbook.xlsx.writeBuffer())).expect(200)
    expect(xlsxFile.body.rows[0].values[4]).toBe('G02')
    await importRows(inputFor(xlsxFile.body.rows.map((item: FileRow) => row(item.values[4]))))

    const skipped = await importRows(inputFor([row('G01')], 'SKIP'))
    expect(skipped.body.summary.skipped).toBe(1)
    const updated = await importRows(inputFor([row('G01', { roomType: 'Updated type' })], 'UPDATE'))
    expect(updated.body.summary.updated).toBe(1)
    const bad = await post('/imports/preview', inputFor([row('G01', { capacity: 3 }), row('', { line: 3 })], 'UPDATE')).expect(200)
    expect(bad.body.issues.map((issue: { line: number }) => issue.line).sort()).toEqual([2, 3])
    const history = await get('/imports/history').expect(200)
    expect(history.body.items.some((item: { id: string }) => item.id === updated.body.id)).toBe(true)
  })

  it('rejects invalid uploads and escapes formulas in exported reports', async () => {
    await api.post(prefix + '/imports/file').set('Authorization', admin).set('Content-Type', excelType).send(Buffer.from('not a zip')).expect(400)
    await api.post(prefix + '/imports/file').set('Authorization', admin).set('Content-Type', 'text/csv').send('header\n' + 'x\n'.repeat(501)).expect(400)
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Inventory')
    sheet.addRow(['header'])
    sheet.addRow([{ formula: '1+1', result: 2 }])
    await api.post(prefix + '/imports/file').set('Authorization', admin).set('Content-Type', excelType).send(Buffer.from(await workbook.xlsx.writeBuffer())).expect(400)
    const report = await post('/imports/errors', [{ line: 3, message: '  =1+1' }]).expect(200)
    expect(report.text).toContain("\"'  =1+1\"")
  })

  it('rolls back updates, inserts and history if an import fails during a write', async () => {
    const rejectedNumber = 'FAIL-' + tag
    const input = inputFor([row('G01', { roomType: 'Must roll back' }), row(rejectedNumber, { line: 3 })], 'UPDATE')
    const preview = await post('/imports/preview', input).expect(200)
    expect(preview.body.issues).toEqual([])
    const key = randomUUID()
    await db.$executeRaw`CREATE FUNCTION inventory_qa_reject_room() RETURNS trigger LANGUAGE plpgsql AS $fn$
      BEGIN IF NEW.number LIKE 'FAIL-%' THEN RAISE EXCEPTION 'QA forced insert failure'; END IF; RETURN NEW; END $fn$`
    await db.$executeRaw`CREATE TRIGGER inventory_qa_reject_room BEFORE INSERT ON "Room" FOR EACH ROW EXECUTE FUNCTION inventory_qa_reject_room()`
    try {
      await post('/imports/confirm', { input, key, token: preview.body.token }).expect(500)
      expect(await db.room.count({ where: { number: rejectedNumber } })).toBe(0)
      expect(await db.room.count({ where: { type: 'Must roll back' } })).toBe(0)
      expect(await db.inventoryOperation.count({ where: { key } })).toBe(0)
      expect((await get('/imports/progress/' + key).expect(200)).body.phase).toBe('FAILED')
    } finally {
      await db.$executeRaw`DROP TRIGGER inventory_qa_reject_room ON "Room"`
      await db.$executeRaw`DROP FUNCTION inventory_qa_reject_room()`
    }
  })

  it('inherits restrictions, checks overlap and protected beds, and restores the underlying state', async () => {
    const reason = 'Synthetic floor shutdown'
    const startsAt = new Date(Date.now() - 60_000).toISOString()
    const endsAt = new Date(Date.now() + 60_000 * 60).toISOString()
    const input = { kind: 'FLOOR', targetId: floorId, state: 'MAINTENANCE', reason, startsAt, endsAt }
    await post('/maintenance', input).expect(409)
    const saved = await post('/maintenance', { ...input, acknowledgeProtected: true }).expect(201)
    await post('/maintenance', { ...input, acknowledgeProtected: true }).expect(409)
    const rooms = await get('/rooms?floorId=' + floorId + '&effective=MAINTENANCE').expect(200)
    expect(rooms.body.items[0]).toMatchObject({ id: roomId, status: 'ACTIVE', effective: 'MAINTENANCE' })
    const bed = await db.bed.findFirstOrThrow({ where: { roomId, label: 'L' } })
    const affected = await get('/beds/' + bed.id).expect(200)
    expect(affected.body.effective).toBe('MAINTENANCE')
    await remove('/maintenance/' + saved.body.id).expect(200)
    const restored = await get('/beds/' + bed.id).expect(200)
    expect(restored.body.effective).toBe('ACTIVE')
    await remove('/hostels/' + hostelId).expect(409)
    await remove('/hostels/' + hostelId, { acknowledgeProtected: true }).expect(200)
    const archived = await get('/beds/' + bed.id).expect(200)
    expect(archived.body).toMatchObject({ status: 'ACTIVE', effective: 'ARCHIVED' })
    expect(await db.room.count({ where: { floor: { hostelId } } })).toBe(302)
    await post('/floors', { hostelId, label: 'Archived child', level: 77 }).expect(409)
    await patch('/hostels/' + hostelId, { status: 'ACTIVE' }).expect(200)
  })

  it('enforces administrator, staff and student scope and reports accurate totals', async () => {
    await api.get(prefix + '/hostels').expect(401)
    await get('/hostels', student).expect(403)
    await post('/hostels', { instituteId, name: 'Blocked', code: 'NO', audience: 'MEN' }, staff).expect(403)
    await get('/hostels/' + hostelId, staff).expect(404)
    await get('/rooms/' + roomId, staff).expect(404)
    const outOfScope = await get('/rooms?floorId=' + floorId, staff).expect(200)
    expect(outOfScope.body.total).toBe(0)
    const assigned = await get('/hostels', staff).expect(200)
    expect(assigned.body.items.map((item: { id: string }) => item.id)).toEqual(['demo-raman'])
    const visible = await get('/rooms?limit=1', staff).expect(200)
    expect(visible.body.items[0]).not.toHaveProperty('notes')
    const scheduled = await get('/maintenance', staff).expect(200)
    expect(scheduled.body.items.every((item: { hostelId: string }) => item.hostelId === 'demo-raman')).toBe(true)
    await get('/activity', staff).expect(403)
    const stats = await get('/stats?hostelId=' + hostelId).expect(200)
    expect(stats.body.totals).toMatchObject({ hostels: 1, activeHostels: 1, rooms: 302, physicalBeds: 980, operationalBeds: 980, archivedInventory: 1 })
    const aggregate = await get('/stats?instituteId=' + instituteId).expect(200)
    expect(aggregate.body.totals.hostels).toBe(2)
    expect(aggregate.body.totals.rooms).toBe(304)
    expect(aggregate.body.totals.physicalBeds).toBe(984)
    expect(aggregate.body.hostels.map((item: { physical: number }) => item.physical).sort((a: number,b: number) => a-b)).toEqual([4, 980])
    const activity = await get('/activity?hostelId=' + hostelId).expect(200)
    expect(activity.body.items.some((item: { action: string }) => item.action === 'INVENTORY_RESTRICTION_CANCELLED')).toBe(true)
  })
})
