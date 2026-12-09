BEGIN;

CREATE OR REPLACE VIEW "ImmersionAllocationOperational" AS
SELECT a.id, a."eventId", a."bedId", f."hostelId", a.category, a.pool, (
  h.status <> 'ACTIVE'
  OR upper(trim(coalesce(h.audience, ''))) NOT IN ('MEN','WOMEN')
  OR upper(trim(h.audience)) <> upper(trim(a.category))
  OR coalesce(l.status::text, 'ACTIVE') <> 'ACTIVE'
  OR f.status <> 'ACTIVE' OR r.status <> 'ACTIVE' OR b.status <> 'ACTIVE'
  OR EXISTS (SELECT 1 FROM "Maintenance" m WHERE m."hostelId"=h.id AND m."cancelledAt" IS NULL
    AND m."startsAt" < a."endsAt" AND (m."endsAt" IS NULL OR m."endsAt" > a."startsAt")
    AND ((m.kind='HOSTEL' AND m."targetId"=h.id) OR (m.kind='BLOCK' AND m."targetId"=f."blockId")
      OR (m.kind='FLOOR' AND m."targetId"=f.id) OR (m.kind='ROOM' AND m."targetId"=r.id)
      OR (m.kind='BED' AND m."targetId"=b.id)))
  OR EXISTS (SELECT 1 FROM "InventoryProtection" p WHERE p."bedId"=b.id AND p."releasedAt" IS NULL)
  OR EXISTS (SELECT 1 FROM "BedReservation" q WHERE q."bedId"=b.id AND q."cancelledAt" IS NULL
    AND q."startsAt" < a."endsAt" AND q."endsAt" > a."startsAt")
) AS conflicted
FROM "ImmersionBedAllocation" a JOIN "Bed" b ON b.id=a."bedId"
JOIN "Room" r ON r.id=b."roomId" JOIN "Floor" f ON f.id=r."floorId"
JOIN "Hostel" h ON h.id=f."hostelId" LEFT JOIN "HostelBlock" l ON l.id=f."blockId"
WHERE a.active;

COMMIT;
