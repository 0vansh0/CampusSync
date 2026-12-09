BEGIN;

CREATE FUNCTION campussync_inventory_severity(status text) RETURNS integer
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE status WHEN 'RETIRED' THEN 4 WHEN 'ARCHIVED' THEN 3 WHEN 'BLOCKED' THEN 2
    WHEN 'TEMPORARILY_CLOSED' THEN 2 WHEN 'MAINTENANCE' THEN 1 ELSE 0 END
$$;

CREATE OR REPLACE VIEW "InventoryEffective" AS
WITH restrictions AS (
  SELECT kind::text, "targetId", max(campussync_inventory_severity(state::text)) AS severity
  FROM "Maintenance"
  WHERE "cancelledAt" IS NULL AND "startsAt" <= (now() AT TIME ZONE 'UTC')
    AND ("endsAt" IS NULL OR "endsAt" > (now() AT TIME ZONE 'UTC'))
  GROUP BY kind, "targetId"
),
hostel_states AS NOT MATERIALIZED (
  SELECT h.id, greatest(campussync_inventory_severity(h.status::text), coalesce(m.severity, 0)) AS severity
  FROM "Hostel" h LEFT JOIN restrictions m ON m.kind = 'HOSTEL' AND m."targetId" = h.id
),
block_states AS NOT MATERIALIZED (
  SELECT b.id, b."hostelId", greatest(campussync_inventory_severity(b.status::text), coalesce(m.severity, 0)) AS local_severity
  FROM "HostelBlock" b LEFT JOIN restrictions m ON m.kind = 'BLOCK' AND m."targetId" = b.id
),
floor_states AS NOT MATERIALIZED (
  SELECT f.id, f."hostelId", greatest(h.severity, coalesce(b.local_severity, 0),
    campussync_inventory_severity(f.status::text), coalesce(m.severity, 0)) AS severity
  FROM "Floor" f JOIN hostel_states h ON h.id = f."hostelId"
  LEFT JOIN block_states b ON b.id = f."blockId"
  LEFT JOIN restrictions m ON m.kind = 'FLOOR' AND m."targetId" = f.id
),
room_states AS NOT MATERIALIZED (
  SELECT r.id, f."hostelId", greatest(f.severity,
    campussync_inventory_severity(r.status::text), coalesce(m.severity, 0)) AS severity
  FROM "Room" r JOIN floor_states f ON f.id = r."floorId"
  LEFT JOIN restrictions m ON m.kind = 'ROOM' AND m."targetId" = r.id
),
inventory_states(kind, id, "hostelId", severity) AS (
  SELECT 'HOSTEL', h.id, h.id, h.severity FROM hostel_states h
  UNION ALL
  SELECT 'BLOCK', b.id, b."hostelId", greatest(h.severity, b.local_severity)
  FROM block_states b JOIN hostel_states h ON h.id = b."hostelId"
  UNION ALL
  SELECT 'FLOOR', f.id, f."hostelId", f.severity FROM floor_states f
  UNION ALL
  SELECT 'ROOM', r.id, r."hostelId", r.severity FROM room_states r
  UNION ALL
  SELECT 'BED', b.id, r."hostelId", greatest(r.severity,
    campussync_inventory_severity(b.status::text), coalesce(m.severity, 0))
  FROM "Bed" b JOIN room_states r ON r.id = b."roomId"
  LEFT JOIN restrictions m ON m.kind = 'BED' AND m."targetId" = b.id
)
SELECT kind, id, "hostelId", CASE severity WHEN 4 THEN 'RETIRED' WHEN 3 THEN 'ARCHIVED'
  WHEN 2 THEN 'BLOCKED' WHEN 1 THEN 'MAINTENANCE' ELSE 'ACTIVE' END AS effective
FROM inventory_states;

COMMIT;
