import type { PrismaClient } from '@prisma/client'

/** Read-only, identifier-only review data for authorized accommodation administrators. */
export async function accommodationCategoryAudit(db: PrismaClient) {
  const records = await db.$queryRaw<Array<{ issue: string; recordId: string; relatedId: string | null; studentCategory: string | null; hostelCategory: string | null; status: string | null }>>`
    SELECT 'STUDENT_CATEGORY_MISSING_OR_INVALID' AS issue, s.id AS "recordId", NULL::text AS "relatedId",
      s."accommodationCategory" AS "studentCategory", NULL::text AS "hostelCategory", s.verification::text AS status
    FROM "StudentProfile" s WHERE upper(trim(coalesce(s."accommodationCategory",''))) NOT IN ('MEN','WOMEN')
    UNION ALL
    SELECT 'HOSTEL_UNCLASSIFIED', h.id, NULL::text, NULL::text, h.audience, h.status::text
    FROM "Hostel" h WHERE upper(trim(coalesce(h.audience,''))) NOT IN ('MEN','WOMEN')
    UNION ALL
    SELECT CASE WHEN b.status='HOLD' AND (b."holdExpiresAt" IS NULL OR b."holdExpiresAt" <= now()) THEN 'EXPIRED_HOLD_CATEGORY_MISMATCH' ELSE 'RESERVATION_CATEGORY_MISMATCH' END,
      b.id, s.id, s."accommodationCategory", h.audience, b.status::text
    FROM "StudentBooking" b JOIN "StudentProfile" s ON s.id=b."studentId" JOIN "Bed" bed ON bed.id=b."bedId"
    JOIN "Room" r ON r.id=bed."roomId" JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
    WHERE upper(trim(coalesce(s."accommodationCategory",''))) NOT IN ('MEN','WOMEN')
      OR upper(trim(coalesce(h.audience,''))) NOT IN ('MEN','WOMEN')
      OR upper(trim(s."accommodationCategory")) <> upper(trim(h.audience))
    UNION ALL
    SELECT 'WAITLIST_OFFER_CATEGORY_MISMATCH', o.id, e.id, e.category, h.audience, o.status::text
    FROM "WaitlistOffer" o JOIN "BookingWaitlistEntry" e ON e.id=o."entryId" JOIN "StudentProfile" s ON s.id=e."studentId"
    JOIN "Bed" bed ON bed.id=o."bedId" JOIN "Room" r ON r.id=bed."roomId" JOIN "Floor" f ON f.id=r."floorId" JOIN "Hostel" h ON h.id=f."hostelId"
    WHERE upper(trim(coalesce(e.category,''))) NOT IN ('MEN','WOMEN') OR upper(trim(e.category)) <> upper(trim(s."accommodationCategory"))
      OR upper(trim(e.category)) <> upper(trim(h.audience))
    UNION ALL
    SELECT 'ROOMMATE_CONNECTION_CATEGORY_MISMATCH', c.id, c."phaseId", l."accommodationCategory", r."accommodationCategory", c.status::text
    FROM "RoommateConnection" c JOIN "StudentProfile" l ON l.id=c."leftStudentId" JOIN "StudentProfile" r ON r.id=c."rightStudentId"
    WHERE c.status IN ('PENDING','ACCEPTED') AND (upper(trim(coalesce(l."accommodationCategory",''))) NOT IN ('MEN','WOMEN')
      OR upper(trim(coalesce(r."accommodationCategory",''))) NOT IN ('MEN','WOMEN')
      OR upper(trim(l."accommodationCategory")) <> upper(trim(r."accommodationCategory")))
    ORDER BY issue, "recordId"
  `
  const counts = new Map<string, number>()
  for (const record of records) counts.set(record.issue, (counts.get(record.issue) ?? 0) + 1)
  return { generatedAt: new Date().toISOString(), readOnly: true, counts: Object.fromEntries(counts), records }
}

