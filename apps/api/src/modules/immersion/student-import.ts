import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { id, parse } from '../inventory/validation.js'
import { studentValues, updateStudent } from './academic.js'
import { hash, problem, text } from './model.js'
import { category } from './release.js'
import { evaluatePhase, phaseRulesSchema } from './phase-engine.js'

export const studentHeaders = ['roll_number','full_name','email','programme_code','specialization_code','batch_name','semester','accommodation_category','verification','academic_status']
export const studentExample = ['DEMO-NEW-001','Synthetic Student 001','import001@campussync.example','DEMO-BSMS','AICS','Demo Cohort A','3','MEN','VERIFIED','ACTIVE']
const rowSchema = z.object({
  line: z.number().int().min(1), roll: text(80).transform(value => value.toUpperCase()), name: text(140),
  email: z.string().trim().toLowerCase().email().max(254).refine(value => /[.](example|test)$/.test(value), 'Use a synthetic .example or .test email'),
  programme: text(40).transform(value => value.toUpperCase()), specializationCode: z.string().trim().max(40).optional().transform(value => value?.toUpperCase() || undefined), batch: text(140),
  semester: z.coerce.number().int().min(1).max(100),
  accommodationCategory: text(80).transform(category).pipe(z.enum(['MEN', 'WOMEN'])),
  verification: studentValues.shape.verification, academicStatus: studentValues.shape.academicStatus,
}).strict()
const importSchema = z.object({ instituteId: id, mode: z.enum(['CREATE','UPDATE']), rows: z.array(z.unknown()).min(1).max(500) }).strict()

export async function planStudents(db: Db, raw: unknown) {
  const input = parse(importSchema, raw)
  const institute = await db.institute.findFirst({ where: { id: input.instituteId, isDemo: true, archivedAt: null } })
  if (!institute) throw problem('Student imports are enabled only for demonstration institutes.', 400)
  const rows: z.output<typeof rowSchema>[] = []
  const issues: Array<{ line: number; message: string }> = []
  input.rows.forEach((raw, index) => {
    const result = rowSchema.safeParse(raw)
    if (result.success) rows.push(result.data)
    else issues.push({ line: raw && typeof raw === 'object' && 'line' in raw && typeof raw.line === 'number' ? raw.line : index + 2,
      message: result.error.issues.map(issue => issue.path.join('.') + ' · ' + issue.message).join(' / ') })
  })
  const [programmes, existing, configuredCategories, activePhases] = await Promise.all([
    db.programme.findMany({ where: { instituteId: input.instituteId, archivedAt: null, code: { in: rows.map(row => row.programme) } },
      include: { batches: { where: { archivedAt: null } }, semesters: { where: { archivedAt: null } } } }),
    db.user.findMany({ where: { OR: [{ email: { in: rows.map(row => row.email) } },
      { student: { registrationNo: { in: rows.map(row => row.roll) } } }] },
      select: { id: true, email: true, role: true, isDemo: true, updatedAt: true, student: { include: { batch: { include: { programme: { select: { instituteId: true } } } } } } } }),
    db.hostel.findMany({ where: { instituteId: input.instituteId, status: 'ACTIVE' }, select: { audience: true } }),
    db.immersionPhase.findMany({ where: { event: { programme: { instituteId: input.instituteId }, status: 'PUBLISHED' }, status: 'PUBLISHED' }, select: { rules: true } }),
  ])
  const phaseRules = activePhases.flatMap(phase => {
    const parsed = phaseRulesSchema.safeParse(phase.rules)
    return parsed.success ? parsed.data : []
  })
  const byCode = new Map(programmes.map(programme => [programme.code, programme]))
  const validAccommodationCategories = new Set(configuredCategories.map(hostel => category(hostel.audience)).filter(value => value === 'MEN' || value === 'WOMEN'))
  const byEmail = new Map(existing.map(user => [user.email, user]))
  const byRoll = new Map(existing.flatMap(user => user.student ? [[user.student.registrationNo, user] as const] : []))
  const rolls = new Set<string>()
  const emails = new Set<string>()
  const records = []
  for (const row of rows) {
    const fail = (message: string) => issues.push({ line: row.line, message })
    if (rolls.has(row.roll) || emails.has(row.email)) { fail('Duplicate roll number or email in the upload.'); continue }
    rolls.add(row.roll); emails.add(row.email)
    if (!validAccommodationCategories.has(row.accommodationCategory)) { fail('Accommodation category must match an active hostel audience configured for this institute.'); continue }
    const programme = byCode.get(row.programme)
    const batch = programme?.batches.find(batch => batch.name === row.batch)
    const semester = programme?.semesters.find(semester => semester.ordinal === row.semester)
    if (!programme || !batch || !semester) { fail('Programme code, batch and semester must identify active records in the selected institute.'); continue }
    const matchingSemesterRules = phaseRules.filter(rule => rule.programmeCode === programme.code && rule.semesterOrdinals.includes(row.semester))
    const specializationRules = matchingSemesterRules.filter(rule => rule.specializationMode === 'SELECTED')
    if (specializationRules.length && !row.specializationCode) {
      fail(`Specialization is required for ${programme.code} Semester ${row.semester} by the published immersion eligibility rules.`); continue
    }
    if (specializationRules.length && row.specializationCode
      && !specializationRules.some(rule => rule.specializationCodes.includes(row.specializationCode!))) {
      fail(`Specialization ${row.specializationCode} is not configured for ${programme.code} Semester ${row.semester} in any published phase.`); continue
    }
    const first = byRoll.get(row.roll)
    const second = byEmail.get(row.email)
    const record = first ?? second
    if (record && (input.mode === 'CREATE' || !first || first.id !== second?.id || !record.isDemo
      || record.role !== 'STUDENT' || record.student?.batch.programme.instituteId !== input.instituteId)) {
      fail('Existing roll number or email conflicts with this row. Updates require both identifiers to match the same demo student.'); continue
    }
    if (row.specializationCode && !/^[A-Z0-9_-]+$/.test(row.specializationCode)) { fail('Specialization code may contain only letters, numbers, underscores and hyphens.'); continue }
    records.push({ row, programmeId: programme.id, batchId: batch.id, semesterId: semester.id,
      existing: record?.student?.id, userId: record?.id, version: record?.student?.updatedAt.toISOString() })
  }
  const summary = { created: records.filter(record => !record.existing).length, updated: records.filter(record => record.existing).length }
  return { input, issues, records, summary, token: hash({ records, issues, scope: input.instituteId, mode: input.mode }) }
}

export async function confirmStudents(db: Db, actor: string, raw: unknown) {
  const request = parse(z.object({ input: importSchema, token: z.string().regex(/^[a-f0-9]{64}$/), key: z.string().uuid(), confirm: z.literal(true) }).strict(), raw)
  const signature = hash(request)
  const old = await db.studentImport.findUnique({ where: { actorId_key: { actorId: actor, key: request.key } } })
  if (old) {
    if (old.inputHash !== signature) throw problem('This confirmation key belongs to a different import.')
    return old
  }
  const prepared = await planStudents(db, request.input)
  if (prepared.issues.length || prepared.token !== request.token) throw problem('The import is invalid or changed. Review a fresh preview.')
  const creates = prepared.records.filter(record => !record.existing).map(record => ({ ...record, id: randomUUID() }))
  if (creates.length) {
    await db.user.createMany({ data: creates.map(({ id, row }) => ({ id, email: row.email, name: row.name, role: 'STUDENT', isDemo: true, passwordHash: 'disabled-import-account' })) })
    await db.studentProfile.createMany({ data: creates.map(({ id, row, batchId, semesterId }) => ({ id, userId: id, registrationNo: row.roll, batchId, semesterId,
      specializationCode: row.specializationCode, accommodationCategory: row.accommodationCategory, verification: row.verification, academicStatus: row.academicStatus })) })
    await db.studentAcademicHistory.createMany({ data: creates.map(({ id, programmeId, batchId, semesterId, row }) => ({ studentId: id, programmeId, batchId, semesterId, specializationCode: row.specializationCode ?? null })) })
  }
  for (const record of prepared.records) {
    if (!record.existing || !record.userId) continue
    const { accommodationCategory, verification, academicStatus, specializationCode, name } = record.row
    await db.user.update({ where: { id: record.userId }, data: { name } })
    await updateStudent(db, record.existing, { batchId: record.batchId, semesterId: record.semesterId, ...(specializationCode !== undefined ? { specializationCode } : {}), accommodationCategory, verification, academicStatus })
  }
  const studentIds = [...creates.map(record => record.id), ...prepared.records.flatMap(record => record.existing ? [record.existing] : [])]
  if (studentIds.length) {
    const profiles = await db.studentProfile.findMany({ where: { id: { in: studentIds } }, select: { id: true, batchId: true, specializationCode: true, verification: true, academicStatus: true, semester: { select: { ordinal: true } }, batch: { select: { cohortId: true, programme: { select: { instituteId: true, code: true } } } } } })
    const phases = await db.immersionPhase.findMany({ where: { event: { programme: { instituteId: request.input.instituteId } }, status: { notIn: ['CANCELLED','ARCHIVED','COMPLETED'] } }, select: { id: true, name: true, rules: true } })
    const prior = await db.phaseEligibility.findMany({ where: { studentId: { in: studentIds }, phaseId: { in: phases.map(phase => phase.id) } }, select: { phaseId: true, studentId: true, state: true, manual: true, reason: true } })
    const priorByKey = new Map(prior.map(row => [row.phaseId + ':' + row.studentId, row]))
    for (const phase of phases) {
      const parsed = phaseRulesSchema.safeParse(phase.rules)
      if (!parsed.success) throw problem(`Cannot recalculate eligibility because ${phase.name} has invalid saved rules. No import records were committed.`, 409)
      for (const profile of profiles) {
        const old = priorByKey.get(phase.id + ':' + profile.id)
        if (old?.manual) continue
        const snapshot = { studentId: profile.id, programmeCode: profile.batch.programme.code, specializationCode: profile.specializationCode,
          semesterOrdinal: profile.semester?.ordinal ?? null, batchId: profile.batchId, cohortId: profile.batch.cohortId,
          verification: profile.verification, academicStatus: profile.academicStatus }
        const result = evaluatePhase(parsed.data, snapshot)
        await db.phaseEligibility.upsert({ where: { phaseId_studentId: { phaseId: phase.id, studentId: profile.id } },
          create: { phaseId: phase.id, studentId: profile.id, state: result.state, reason: result.reason, manual: false, snapshot },
          update: { state: result.state, reason: result.reason, manual: false, snapshot, evaluatedAt: new Date() } })
      }
    }
  }
  const saved = await db.studentImport.create({ data: {
    actorId: actor, instituteId: request.input.instituteId, key: request.key, inputHash: signature, summary: prepared.summary,
  } })
  await db.auditLog.create({ data: { actorId: actor, targetType: 'ACADEMIC', targetId: saved.id, action: 'STUDENTS_IMPORTED', detail: prepared.summary } })
  return saved
}
