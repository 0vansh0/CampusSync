import { Prisma, type InventoryPool } from '@prisma/client'
import type { Db } from '../inventory/core.js'
import { type Draft, type Event, hash, policySchema, problem, validatedSchedule } from './model.js'

export const category = (value: string) => value.trim().toUpperCase()
type Candidate = { id: string; hostelId: string; hostel: string; room: string; label: string; capacity: number; defaultCategory: string; scopeIndex: number; conflict: string | null }
type ProposedBed = Omit<Candidate, 'scopeIndex'> & { category: string; pool: InventoryPool }

export async function releaseCandidates(db: Db, eventId: string, instituteId: string, draft: Draft, start: Date, end: Date) {
  if (!draft.scopes?.length) return { beds: [] as ProposedBed[], unmatched: [] as number[] }
  const rows = await db.$queryRaw<Candidate[]>`
    WITH selection AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(draft.scopes.map((s, index) => ({ ...s, idx: index })))}::jsonb)
        AS s(kind text, id text, idx int)
    ), candidates AS (
      SELECT b.id,h.id AS "hostelId",h.name AS hostel,r.number AS room,b.label,r.capacity,
        h.audience AS "defaultCategory", s.idx AS "scopeIndex",
        CASE
          WHEN h.status <> 'ACTIVE' OR coalesce(l.status::text, 'ACTIVE') <> 'ACTIVE' OR f.status <> 'ACTIVE'
            OR r.status <> 'ACTIVE' OR b.status <> 'ACTIVE' THEN 'Record or ancestor has a saved operational restriction'
          WHEN EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."hostelId" = h.id AND m."cancelledAt" IS NULL
            AND m."startsAt" < ${end} AND (m."endsAt" IS NULL OR m."endsAt" > ${start})
            AND ((m.kind='HOSTEL' AND m."targetId"=h.id) OR (m.kind='BLOCK' AND m."targetId"=l.id)
              OR (m.kind='FLOOR' AND m."targetId"=f.id) OR (m.kind='ROOM' AND m."targetId"=r.id)
              OR (m.kind='BED' AND m."targetId"=b.id))) THEN 'Scheduled maintenance or blocking overlaps the stay'
          WHEN EXISTS (SELECT 1 FROM "InventoryProtection" p WHERE p."bedId"=b.id AND p."releasedAt" IS NULL)
            THEN 'Bed has a protected occupancy reference'
          WHEN EXISTS (SELECT 1 FROM "BedReservation" q WHERE q."bedId"=b.id AND q."cancelledAt" IS NULL
            AND q."startsAt" < ${end} AND q."endsAt" > ${start}) THEN 'Administrative reservation overlaps the stay'
          WHEN EXISTS (SELECT 1 FROM "ImmersionBedAllocation" a WHERE a."bedId"=b.id AND a.active
            AND a."eventId" <> ${eventId} AND a."startsAt" < ${end} AND a."endsAt" > ${start})
            THEN 'Another released immersion overlaps the stay'
          ELSE NULL
        END AS conflict
      FROM "Bed" b JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId"
      JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" l ON l.id=f."blockId"
      JOIN selection s ON s.id = CASE s.kind WHEN 'HOSTEL' THEN h.id WHEN 'BLOCK' THEN l.id
        WHEN 'FLOOR' THEN f.id WHEN 'ROOM' THEN r.id WHEN 'BED' THEN b.id END
      WHERE h."instituteId" = ${instituteId}
    )
    SELECT * FROM candidates ORDER BY id, "scopeIndex" LIMIT 60001
  `
  if (rows.length > 60000) throw problem('The selection is too large. Use narrower release filters.', 400)
  const seen = new Set<number>()
  const byBed = new Map<string, { priority: number; bed: ProposedBed; exclude?: boolean }>()
  const policy = policySchema.parse(draft.policy ?? {})
  const priorities = { HOSTEL: 0, BLOCK: 1, FLOOR: 2, ROOM: 3, BED: 4 }
  for (const { scopeIndex, ...row } of rows) {
    seen.add(scopeIndex)
    const selected = draft.scopes[scopeIndex]
    const priority = priorities[selected.kind]
    const previous = byBed.get(row.id)
    if (previous && previous.priority > priority) continue
    const assigned = category(selected.category ?? row.defaultCategory)
    const verifiedHostelCategory = category(row.defaultCategory)
    const pool = selected.pool ?? 'GENERAL'
    const conflict = row.conflict ?? (!['MEN', 'WOMEN'].includes(verifiedHostelCategory)
      ? 'Hostel has no verified accommodation category'
      : assigned !== verifiedHostelCategory ? 'Release category does not match the hostel accommodation category'
      : policy.hostelIds.length && !policy.hostelIds.includes(row.hostelId)
      ? 'Hostel is outside the configured booking policy'
      : policy.roomCapacities.length && !policy.roomCapacities.includes(row.capacity) ? 'Room capacity is outside the configured policy' : null)
    if (previous && previous.priority === priority && !selected.exclude && previous.exclude) continue
    if (previous && previous.priority === priority && !selected.exclude && (previous.bed.category !== assigned || previous.bed.pool !== pool)) {
      previous.bed.conflict = 'Duplicate release selections assign conflicting categories or pools'
      continue
    }
    byBed.set(row.id, { priority, exclude: selected.exclude, bed: { ...row, category: assigned, pool, conflict } })
  }
  const beds = Array.from(byBed.values()).filter(value => !value.exclude).map(value => value.bed)
  if (beds.length > 30000) throw problem('Release at most 30,000 beds per immersion.', 400)
  return { beds, unmatched: draft.scopes.flatMap((_, index) => seen.has(index) ? [] : [index + 1]) }
}

export async function academicContext(db: Db, draft: Draft, schedule?: ReturnType<typeof validatedSchedule>) {
  const programme = await db.programme.findUnique({ where: { id: draft.programmeId }, include: { institute: true } })
  if (!programme || programme.archivedAt || programme.institute.archivedAt) throw problem('Choose an active programme.', 400)
  const [session, semester, batches, policyHostels] = await Promise.all([
    draft.sessionId ? db.academicSession.findUnique({ where: { id: draft.sessionId }, include: { year: true } }) : null,
    draft.semesterId ? db.semester.findUnique({ where: { id: draft.semesterId } }) : null,
    db.batch.findMany({ where: { id: { in: draft.batchIds ?? [] }, programmeId: programme.id, archivedAt: null } }),
    db.hostel.count({ where: { id: { in: draft.policy?.hostelIds ?? [] }, instituteId: programme.instituteId, status: { not: 'ARCHIVED' } } }),
  ])
  if ((draft.sessionId && (!session || session.archivedAt || session.year.archivedAt || session.year.instituteId !== programme.instituteId))
    || (draft.semesterId && (!semester || semester.archivedAt || semester.programmeId !== programme.id))
    || batches.length !== new Set(draft.batchIds ?? []).size || policyHostels !== new Set(draft.policy?.hostelIds ?? []).size) {
    throw problem('Session, semester, batches and policy hostels must belong to the selected academic structure.', 400)
  }
  if (schedule && (!session || !semester || schedule.arrival < session.startsAt || schedule.departure > session.endsAt)) {
    throw problem('Select a semester and an academic session covering the campus stay.', 400)
  }
  return programme
}

export async function eligibilityCandidates(db: Db, eventId: string, draft: Draft) {
  const base = await db.studentProfile.findMany({
    where: {
      OR: [
        { batch: { programmeId: draft.programmeId, archivedAt: null }, ...(draft.batchIds?.length ? { batchId: { in: draft.batchIds } } : {}),
          ...(draft.semesterId ? { semesterId: draft.semesterId } : {}) },
        { eligibility: { some: { eventId, manual: true } } },
      ],
    },
    select: { id: true, accommodationCategory: true, verification: true, academicStatus: true,
      batch: { select: { programmeId: true } }, eligibility: { where: { eventId, manual: true }, select: { state: true } } },
    orderBy: { id: 'asc' }, take: 50001,
  })
  if (base.length > 50000) throw problem('Narrow the student selection to 50,000 records.', 400)
  return base.filter(student => student.batch.programmeId === draft.programmeId).map(student => ({
    id: student.id, category: category(student.accommodationCategory), manual: !!student.eligibility.length,
    state: student.eligibility[0]?.state ?? (student.academicStatus !== 'ACTIVE' || student.verification === 'REJECTED' ? 'INELIGIBLE'
      : student.verification === 'VERIFIED' ? 'ELIGIBLE' : 'PENDING_VERIFICATION'),
  } as const))
}

export type CapacityRow = { category: string; eligible: number; expected: number; confirmed: number; requests: number; selected: number; conflicts: number; released: number; emergency: number; special: number; staff: number; admin: number; bookable: number; shortage: number; surplus: number }
function zero(name: string): CapacityRow {
  return { category: name, eligible: 0, expected: 0, confirmed: 0, requests: 0, selected: 0, conflicts: 0, released: 0, emergency: 0, special: 0, staff: 0, admin: 0, bookable: 0, shortage: 0, surplus: 0 }
}
type StudentCount = { category: string; count: number; confirmed?: number; requests?: number }
type BedCount = { category: string; pool: InventoryPool; count: number; conflicted?: boolean; published?: boolean }
function capacitySummary(students: StudentCount[], beds: BedCount[], expected: number) {
  const map = new Map<string, CapacityRow>()
  const row = (name: string) => {
    if (!map.has(name)) map.set(name, zero(name))
    return map.get(name)!
  }
  const total = students.reduce((sum, entry) => sum + entry.count, 0)
  const fractions = []
  for (const student of students) {
    const target = row(student.category)
    target.eligible += student.count
    target.confirmed += student.confirmed ?? 0
    target.requests += student.requests ?? 0
    const share = total ? expected * student.count / total : 0
    target.expected = Math.floor(share)
    fractions.push({ target, fraction: share % 1 })
  }
  fractions.sort((a, b) => b.fraction - a.fraction || a.target.category.localeCompare(b.target.category))
  const remainder = expected - fractions.reduce((sum, entry) => sum + entry.target.expected, 0)
  for (const entry of fractions.slice(0, remainder)) entry.target.expected++
  if (!total && expected) row('UNSPECIFIED').expected = expected
  for (const bed of beds) {
    const target = row(bed.category)
    target.selected += bed.count
    if (bed.conflicted) {
      target.conflicts += bed.count
      if (bed.published) target.released += bed.count
      continue
    }
    target.released += bed.count
    const key = { GENERAL: 'bookable', EMERGENCY_RESERVE: 'emergency', SPECIAL_ACCOMMODATION: 'special', STAFF_RESERVED: 'staff', ADMIN_RESERVED: 'admin' }[bed.pool] as 'bookable' | 'emergency' | 'special' | 'staff' | 'admin'
    target[key] += bed.count
  }
  for (const target of map.values()) {
    const demand = Math.max(target.requests, target.expected)
    target.shortage = Math.max(0, demand - target.bookable)
    target.surplus = Math.max(0, target.bookable - demand)
  }
  return Array.from(map.values()).sort((a, b) => a.category.localeCompare(b.category))
}

export async function prepareRelease(db: Db, event: Event, draft: Draft) {
  const schedule = validatedSchedule(draft.schedule)
  const programme = await academicContext(db, draft, schedule)
  const [selection, candidates] = await Promise.all([
    releaseCandidates(db, event.id, programme.instituteId, draft, schedule.accommodationStart, schedule.accommodationEnd),
    eligibilityCandidates(db, event.id, draft),
  ])
  const { beds, unmatched } = selection
  const errors = unmatched.map(index => 'Selection ' + index + ' has no beds in the selected institute.')
  const warnings: string[] = []
  const rules = new Set<string>()
  for (const rule of draft.reserves ?? []) {
    const name = category(rule.category)
    const key = name + ':' + rule.pool
    if (rules.has(key)) { errors.push('Duplicate reserve rule for ' + key + '.'); continue }
    rules.add(key)
    const available = beds.filter(bed => bed.category === name && !bed.conflict)
    const wanted = rule.amount.count ?? Math.ceil(available.length * (rule.amount.percent ?? 0) / 100)
    const already = available.filter(bed => bed.pool === rule.pool).length
    const general = available.filter(bed => bed.pool === 'GENERAL')
    if (already > wanted) { errors.push('Explicit assignments exceed the reserve policy for ' + key + '.'); continue }
    if (wanted - already > general.length) { errors.push('Not enough general beds for the ' + key + ' reserve.'); continue }
    for (const bed of general.slice(0, wanted - already)) bed.pool = rule.pool
  }
  const students = new Map<string, number>()
  for (const candidate of candidates) {
    if (candidate.state === 'ELIGIBLE' || candidate.state === 'MANUALLY_APPROVED') students.set(candidate.category, (students.get(candidate.category) ?? 0) + 1)
  }
  const counts = capacitySummary(Array.from(students, ([category, count]) => ({ category, count })), beds.map(bed => ({
    category: ['MEN', 'WOMEN'].includes(category(bed.defaultCategory)) ? category(bed.defaultCategory) : 'UNSPECIFIED',
    pool: bed.pool, count: 1, conflicted: !!bed.conflict,
  })), draft.expectedAttendance ?? 0)
  const conflicts = beds.filter(bed => bed.conflict)
  if (!beds.length) errors.push('Select at least one individual bed or inventory scope.')
  if (conflicts.length) errors.push(conflicts.length + ' selected beds have operational or date conflicts. Narrow the selection or exclude conflicting beds.')
  if (counts.some(row => row.shortage > 0)) errors.push('Expected accommodation demand exceeds general capacity in at least one category.')
  if (!students.size) warnings.push('No verified eligible students match the current academic scope.')
  const pending = candidates.filter(student => student.state === 'PENDING_VERIFICATION').length
  if (pending) warnings.push(pending + ' students are pending verification.')
  warnings.push('Regular occupancy is not integrated. Confirm the selected inventory against campus occupancy records.')
  const token = hash({ draft, beds: beds.map(({ id, pool, conflict, category }) => ({ id, pool, conflict, category })), candidates })
  return { schedule, programme, beds, candidates, counts, conflicts, errors, warnings, token }
}

export async function liveCapacity(db: Db, event: Event, hostelId?: string, phaseId?: string) {
  if (phaseId) {
    const [students, beds] = await Promise.all([
      db.$queryRaw<StudentCount[]>`
        SELECT upper(s."accommodationCategory") AS category,count(*)::int AS count,
          count(*) FILTER (WHERE r.attendance='ATTENDING')::int AS confirmed,
          count(*) FILTER (WHERE r.attendance='ATTENDING' AND r.accommodation)::int AS requests
        FROM "PhaseEligibility" e JOIN "StudentProfile" s ON s.id=e."studentId"
        LEFT JOIN "PhaseRegistration" r ON r."phaseId"=e."phaseId" AND r."studentId"=e."studentId"
        WHERE e."phaseId"=${phaseId} AND e.state IN ('ELIGIBLE','MANUALLY_APPROVED')
          AND upper(trim(s."accommodationCategory")) IN ('MEN','WOMEN')
        GROUP BY upper(s."accommodationCategory")
      `,
      db.$queryRaw<BedCount[]>`
        SELECT a.category,a.pool::text AS pool,count(*)::int AS count,conflicted,true AS published
        FROM (
          SELECT CASE WHEN upper(trim(coalesce(h.audience,''))) IN ('MEN','WOMEN') THEN upper(trim(h.audience)) ELSE 'UNSPECIFIED' END AS category,a.pool,(
            h.status <> 'ACTIVE' OR upper(trim(coalesce(h.audience,''))) NOT IN ('MEN','WOMEN') OR upper(trim(h.audience)) <> upper(trim(a.category))
            OR coalesce(l.status::text,'ACTIVE') <> 'ACTIVE' OR f.status <> 'ACTIVE'
            OR r.status <> 'ACTIVE' OR b.status <> 'ACTIVE'
            OR EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."hostelId"=h.id AND m."cancelledAt" IS NULL
              AND m."startsAt" < a."endsAt" AND (m."endsAt" IS NULL OR m."endsAt" > a."startsAt")
              AND ((m.kind='HOSTEL' AND m."targetId"=h.id) OR (m.kind='BLOCK' AND m."targetId"=f."blockId")
                OR (m.kind='FLOOR' AND m."targetId"=f.id) OR (m.kind='ROOM' AND m."targetId"=r.id)
                OR (m.kind='BED' AND m."targetId"=b.id)))
            OR EXISTS (SELECT 1 FROM "InventoryProtection" p WHERE p."bedId"=b.id AND p."releasedAt" IS NULL)
            OR EXISTS (SELECT 1 FROM "BedReservation" q WHERE q."bedId"=b.id AND q."cancelledAt" IS NULL
              AND q."startsAt" < a."endsAt" AND q."endsAt" > a."startsAt")
          ) AS conflicted
          FROM "PhaseBedAllocation" a JOIN "Bed" b ON b.id=a."bedId"
          JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId"
          JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" l ON l.id=f."blockId"
          WHERE a."phaseId"=${phaseId} AND a.active
            ${hostelId ? Prisma.sql`AND f."hostelId"=${hostelId}` : Prisma.empty}
        ) a GROUP BY a.category,a.pool,a.conflicted
      `,
    ])
    const expected = students.reduce((sum, item) => sum + item.count, 0)
    return capacitySummary(hostelId ? [] : students, beds, hostelId ? 0 : expected)
  }
  const [students, beds] = await Promise.all([
    db.$queryRaw<StudentCount[]>`
      SELECT upper(s."accommodationCategory") AS category,count(*)::int AS count,
        count(*) FILTER (WHERE r.attendance='ATTENDING')::int AS confirmed,
        count(*) FILTER (WHERE r.attendance='ATTENDING' AND r.accommodation)::int AS requests
      FROM "ImmersionEligibility" e JOIN "StudentProfile" s ON s.id=e."studentId"
      LEFT JOIN "ImmersionRegistration" r ON r."eventId"=e."eventId" AND r."studentId"=e."studentId"
        WHERE e."eventId"=${event.id} AND e.state IN ('ELIGIBLE','MANUALLY_APPROVED')
          AND upper(trim(s."accommodationCategory")) IN ('MEN','WOMEN')
      GROUP BY upper(s."accommodationCategory")
    `,
    db.$queryRaw<BedCount[]>`
      SELECT category,pool::text AS pool,count(*)::int AS count,conflicted,true AS published
      FROM "ImmersionAllocationOperational" WHERE "eventId"=${event.id}
        ${hostelId ? Prisma.sql`AND "hostelId"=${hostelId}` : Prisma.empty}
      GROUP BY category,pool,conflicted
    `,
  ])
  return capacitySummary(hostelId ? [] : students, beds, hostelId ? 0 : event.expectedAttendance)
}

export async function assertProtectedRelease(db: Db, event: Event, plan: Awaited<ReturnType<typeof prepareRelease>>) {
  if (!event.releasedAt) return
  const existing = await db.immersionBedAllocation.findMany({
    where: { eventId: event.id, active: true, bed: { protections: { some: { releasedAt: null } } } },
    select: { bedId: true, startsAt: true, endsAt: true, pool: true },
  })
  const targets = new Map(plan.beds.map(bed => [bed.id, bed]))
  if (existing.some(record => record.pool !== targets.get(record.bedId)?.pool || +record.startsAt !== +plan.schedule.accommodationStart || +record.endsAt !== +plan.schedule.accommodationEnd)) {
    throw problem('A protected released bed would change or be removed.')
  }
}
