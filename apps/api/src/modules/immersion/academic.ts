import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { id, parse } from '../inventory/validation.js'
import type { Db } from '../inventory/core.js'
import { instant, problem, text, timezone } from './model.js'

const dateFields = { startsAt: instant, endsAt: instant }
const safeCode = text(40).transform(value => value.toUpperCase()).refine(value => /^[A-Z0-9_-]+$/.test(value))
const verification = z.enum(['PENDING','VERIFIED','REJECTED'])
const academicStatus = z.enum(['ACTIVE','INACTIVE','GRADUATED','WITHDRAWN'])
const schemas = {
  institutes: z.object({ name: text(140), code: safeCode, timezone }),
  programmes: z.object({ name: text(140), code: safeCode, instituteId: id }),
  years: z.object({ name: text(140), instituteId: id, ...dateFields }),
  sessions: z.object({ name: text(140), yearId: id, ...dateFields }),
  cohorts: z.object({ name: text(140), instituteId: id, admissionYear: z.number().int().min(1900).max(2200) }),
  batches: z.object({ name: text(140), programmeId: id, cohortId: id.nullable().optional() }),
  semesters: z.object({ name: text(140), programmeId: id, ordinal: z.number().int().min(1).max(100) }),
}
type Resource = keyof typeof schemas
export const academicResources = Object.keys(schemas) as Resource[]

export async function academicList(db: Db, resource: Resource, q: string | undefined, offset: number, limit: number, includeArchived: boolean) {
  const filters = { where: { ...(includeArchived ? {} : { archivedAt: null }), ...(q ? { name: { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const } } : {}) }, skip: offset, take: limit, orderBy: [{ name: 'asc' as const }, { id: 'asc' as const }] }
  switch (resource) {
    case 'institutes': return db.institute.findMany(filters)
    case 'programmes': return db.programme.findMany(filters)
    case 'years': return db.academicYear.findMany(filters)
    case 'sessions': return db.academicSession.findMany(filters)
    case 'cohorts': return db.cohort.findMany(filters)
    case 'batches': return db.batch.findMany(filters)
    case 'semesters': return db.semester.findMany(filters)
  }
}

export async function academicSave(db: Db, resource: Resource, raw: unknown, key?: string, archive = false) {
  const now = new Date()
  const stored = key ? (await academicGet(db, resource, key)) : undefined
  if (key && !stored) throw problem('Academic record not found.', 404)
  if (archive && key) {
    const where = { id: key }
    const data = { archivedAt: now }
    switch (resource) {
      case 'institutes': return db.institute.update({ where, data })
      case 'programmes': return db.programme.update({ where, data })
      case 'years': return db.academicYear.update({ where, data })
      case 'sessions': return db.academicSession.update({ where, data })
      case 'cohorts': return db.cohort.update({ where, data })
      case 'batches': return db.batch.update({ where, data })
      case 'semesters': return db.semester.update({ where, data })
    }
  }
  const existing = stored as unknown as Record<string, unknown> | undefined
  const schema = schemas[resource]
  const changes = parse(schema.partial().strict(), raw)
  const inherited = Object.fromEntries(Object.keys(schema.shape).filter(field => existing && field in existing).map(field => {
    const value = existing![field]
    return [field, value instanceof Date ? value.toISOString() : value]
  }))
  const input: unknown = { ...inherited, ...changes }
  const where = { id: key }
  const save = { archivedAt: stored?.archivedAt }
  const checkParent = (field: string, value: unknown) => {
    if (existing && existing[field] !== value) throw problem('Parent relationships are immutable. Create a new academic record to change its parent.')
  }
  const require = (parent: { archivedAt: Date | null } | null) => {
    if (!parent || parent.archivedAt) throw problem('The parent academic record is missing or archived.', 400)
  }
  switch (resource) {
    case 'institutes': {
      const data = parse(schemas.institutes, input)
      return key ? db.institute.update({ where, data }) : db.institute.create({ data })
    }
    case 'programmes': {
      const data = parse(schemas.programmes, input)
      checkParent('instituteId', data.instituteId)
      require(await db.institute.findUnique({ where: { id: data.instituteId } }))
      return key ? db.programme.update({ where, data }) : db.programme.create({ data })
    }
    case 'years': {
      const config = parse(schemas.years, input)
      checkParent('instituteId', config.instituteId)
      require(await db.institute.findUnique({ where: { id: config.instituteId } }))
      const data = { ...config, startsAt: new Date(config.startsAt), endsAt: new Date(config.endsAt) }
      if (data.startsAt >= data.endsAt) throw problem('Year end must follow its start.', 400)
      if (key && await db.academicSession.count({ where: { yearId: key, OR: [{ startsAt: { lt: data.startsAt } }, { endsAt: { gt: data.endsAt } }] } })) throw problem('The dates would exclude an existing academic session.')
      return key ? db.academicYear.update({ where, data }) : db.academicYear.create({ data })
    }
    case 'sessions': {
      const config = parse(schemas.sessions, input)
      checkParent('yearId', config.yearId)
      const year = await db.academicYear.findUnique({ where: { id: config.yearId } })
      require(year)
      const data = { ...config, startsAt: new Date(config.startsAt), endsAt: new Date(config.endsAt) }
      if (data.startsAt >= data.endsAt || data.startsAt < year!.startsAt || data.endsAt > year!.endsAt) throw problem('Session dates must be within the academic year.', 400)
      if (key && await db.immersionEvent.count({ where: { academicSessionId: key, releasedAt: { not: null }, OR: [{ startsAt: { lt: data.startsAt } }, { endsAt: { gt: data.endsAt } }] } })) throw problem('These dates would exclude a published immersion.')
      return key ? db.academicSession.update({ where, data }) : db.academicSession.create({ data })
    }
    case 'cohorts': {
      const data = parse(schemas.cohorts, input)
      checkParent('instituteId', data.instituteId)
      require(await db.institute.findUnique({ where: { id: data.instituteId } }))
      return key ? db.cohort.update({ where, data }) : db.cohort.create({ data })
    }
    case 'batches': {
      const data = parse(schemas.batches, input)
      checkParent('programmeId', data.programmeId)
      const programme = await db.programme.findUnique({ where: { id: data.programmeId } })
      require(programme)
      if (data.cohortId) {
        const cohort = await db.cohort.findUnique({ where: { id: data.cohortId } })
        require(cohort)
        if (cohort!.instituteId !== programme!.instituteId) throw problem('The cohort belongs to a different institute.', 400)
      }
      return key ? db.batch.update({ where, data: { ...data, ...save } }) : db.batch.create({ data })
    }
    case 'semesters': {
      const data = parse(schemas.semesters, input)
      checkParent('programmeId', data.programmeId)
      require(await db.programme.findUnique({ where: { id: data.programmeId } }))
      return key ? db.semester.update({ where, data }) : db.semester.create({ data })
    }
  }
}

function academicGet(db: Db, resource: Resource, id: string) {
  const where = { id }
  switch (resource) {
    case 'institutes': return db.institute.findUnique({ where })
    case 'programmes': return db.programme.findUnique({ where })
    case 'years': return db.academicYear.findUnique({ where })
    case 'sessions': return db.academicSession.findUnique({ where })
    case 'cohorts': return db.cohort.findUnique({ where })
    case 'batches': return db.batch.findUnique({ where })
    case 'semesters': return db.semester.findUnique({ where })
  }
}

export const studentValues = z.object({
  batchId: id, semesterId: id.nullable(), specializationCode: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/).nullable().optional(), accommodationCategory: z.enum(['MEN','WOMEN']), verification, academicStatus,
}).strict()

export async function updateStudent(db: Db, studentId: string, data: z.output<typeof studentValues>) {
  const student = await db.studentProfile.findUnique({ where: { id: studentId } })
  if (!student) throw problem('Student not found.', 404)
  if (student.accommodationCategory !== data.accommodationCategory) {
    const [activeBookings, admitted] = await Promise.all([
      db.studentBooking.count({ where: { studentId, OR: [{ status: 'CONFIRMED' }, { status: 'HOLD', holdExpiresAt: { gt: new Date() } }] } }),
      db.physicalAdmission.count({ where: { booking: { studentId }, state: 'CHECKED_IN' } }),
    ])
    if (activeBookings || admitted) throw problem('Accommodation category cannot be changed while the student has an active reservation, hold or physical stay. Resolve the current stay through an authorized accommodation review first.', 409)
  }
  const batch = await db.batch.findUnique({ where: { id: data.batchId }, include: { programme: true, cohort: true } })
  const semester = data.semesterId ? await db.semester.findUnique({ where: { id: data.semesterId } }) : null
  if (!batch || batch.archivedAt || batch.programme.archivedAt || (data.semesterId && (!semester || semester.archivedAt || semester.programmeId !== batch.programmeId))) {
    throw problem('Choose an active batch and a semester from its programme.', 400)
  }
  const specializationCode = data.specializationCode === undefined ? student.specializationCode : data.specializationCode?.toUpperCase() || null
  if (student.batchId !== data.batchId || student.semesterId !== data.semesterId || student.specializationCode !== specializationCode) {
    const now = new Date()
    await db.studentAcademicHistory.updateMany({ where: { studentId, endedAt: null }, data: { endedAt: now } })
    await db.studentAcademicHistory.create({ data: { studentId, programmeId: batch.programmeId, batchId: data.batchId, semesterId: data.semesterId, specializationCode, startedAt: now } })
  }
  return db.studentProfile.update({ where: { id: studentId }, data: { ...data, specializationCode } })
}

export const studentSearch = (q: string | undefined): Prisma.StudentProfileWhereInput => q ? {
  OR: [{ registrationNo: { contains: q, mode: 'insensitive' } }, { user: { name: { contains: q, mode: 'insensitive' } } }],
} : {}
