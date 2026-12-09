BEGIN;
-- CreateEnum
CREATE TYPE "InventoryStatus" AS ENUM ('ACTIVE', 'TEMPORARILY_CLOSED', 'MAINTENANCE', 'BLOCKED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "BedStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'BLOCKED', 'RETIRED');

-- CreateEnum
CREATE TYPE "InventoryKind" AS ENUM ('HOSTEL', 'BLOCK', 'FLOOR', 'ROOM', 'BED');

-- CreateEnum
CREATE TYPE "OperationKind" AS ENUM ('GENERATE', 'IMPORT');

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "detail" JSONB,
ADD COLUMN     "inventoryHostelId" TEXT,
ADD COLUMN     "targetId" TEXT,
ADD COLUMN     "targetType" TEXT;

-- AlterTable
ALTER TABLE "Bed" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "status" "BedStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "Floor" ADD COLUMN     "label" TEXT,
ADD COLUMN     "status" "InventoryStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "Hostel" ADD COLUMN     "code" TEXT,
ADD COLUMN     "contact" TEXT,
ADD COLUMN     "coverImage" TEXT,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "location" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "status" "InventoryStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "HostelBlock" ADD COLUMN     "code" TEXT,
ADD COLUMN     "status" "InventoryStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "accessibility" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "status" "InventoryStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "type" TEXT NOT NULL DEFAULT 'Standard';

-- CreateTable
CREATE TABLE "InventoryProtection" (
    "id" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "InventoryProtection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Maintenance" (
    "id" TEXT NOT NULL,
    "kind" "InventoryKind" NOT NULL,
    "targetId" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "blockId" TEXT,
    "floorId" TEXT,
    "roomId" TEXT,
    "bedId" TEXT,
    "state" "InventoryStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryOperation" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "hostelId" TEXT,
    "kind" "OperationKind" NOT NULL,
    "key" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryOperation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InventoryProtection_bedId_releasedAt_idx" ON "InventoryProtection"("bedId", "releasedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryProtection_bedId_reference_key" ON "InventoryProtection"("bedId", "reference");

-- CreateIndex
CREATE INDEX "Maintenance_kind_targetId_startsAt_idx" ON "Maintenance"("kind", "targetId", "startsAt");

-- CreateIndex
CREATE INDEX "Maintenance_hostelId_startsAt_id_idx" ON "Maintenance"("hostelId", "startsAt", "id");

-- CreateIndex
CREATE INDEX "Maintenance_blockId_idx" ON "Maintenance"("blockId");

-- CreateIndex
CREATE INDEX "Maintenance_floorId_idx" ON "Maintenance"("floorId");

-- CreateIndex
CREATE INDEX "Maintenance_roomId_idx" ON "Maintenance"("roomId");

-- CreateIndex
CREATE INDEX "Maintenance_bedId_idx" ON "Maintenance"("bedId");

-- CreateIndex
CREATE INDEX "InventoryOperation_kind_createdAt_id_idx" ON "InventoryOperation"("kind", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryOperation_actorId_kind_key_key" ON "InventoryOperation"("actorId", "kind", "key");

-- CreateIndex
CREATE INDEX "AuditLog_inventoryHostelId_createdAt_id_idx" ON "AuditLog"("inventoryHostelId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Bed_roomId_status_idx" ON "Bed"("roomId", "status");

-- CreateIndex
CREATE INDEX "Floor_blockId_idx" ON "Floor"("blockId");

-- CreateIndex
CREATE UNIQUE INDEX "Floor_hostelId_blockId_label_key" ON "Floor"("hostelId", "blockId", "label");

-- CreateIndex
CREATE INDEX "Hostel_instituteId_status_idx" ON "Hostel"("instituteId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Hostel_instituteId_code_key" ON "Hostel"("instituteId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "HostelBlock_hostelId_code_key" ON "HostelBlock"("hostelId", "code");

-- CreateIndex
CREATE INDEX "Room_floorId_status_idx" ON "Room"("floorId", "status");

-- AddForeignKey
ALTER TABLE "InventoryProtection" ADD CONSTRAINT "InventoryProtection_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "HostelBlock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryOperation" ADD CONSTRAINT "InventoryOperation_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryOperation" ADD CONSTRAINT "InventoryOperation_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill the existing inventory before requiring the new attributes.
UPDATE "Hostel" SET code = CASE id WHEN 'demo-raman' THEN 'RAMAN' WHEN 'demo-kalam' THEN 'KALAM'
  WHEN 'demo-girls' THEN 'DEMO-GIRLS' ELSE 'H-' || upper(md5(id)) END;
UPDATE "HostelBlock" SET code = CASE WHEN id IN ('demo-raman-block','demo-kalam-block') THEN name
  ELSE 'B-' || upper(md5(id)) END;
UPDATE "Floor" SET label = CASE WHEN level = 0 THEN 'Ground' ELSE 'Floor ' || level::text END;
ALTER TABLE "Hostel" ALTER COLUMN code SET NOT NULL;
ALTER TABLE "HostelBlock" ALTER COLUMN code SET NOT NULL;
ALTER TABLE "Floor" ALTER COLUMN label SET NOT NULL;

CREATE UNIQUE INDEX "Floor_label_insensitive" ON "Floor" ("hostelId", coalesce("blockId", ''), lower(label));
CREATE UNIQUE INDEX "Room_number_insensitive" ON "Room" ("floorId", lower(number));
CREATE UNIQUE INDEX "Bed_label_insensitive" ON "Bed" ("roomId", lower(label));
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Room_number_search" ON "Room" USING gin (number gin_trgm_ops);
CREATE INDEX "Hostel_name_search" ON "Hostel" USING gin (name gin_trgm_ops);
CREATE INDEX "Bed_label_search" ON "Bed" USING gin (label gin_trgm_ops);

ALTER TABLE "Maintenance" ADD CONSTRAINT "Maintenance_target_check" CHECK (
  num_nonnulls("blockId", "floorId", "roomId", "bedId") =
    CASE WHEN kind = 'HOSTEL' THEN 0 ELSE 1 END
  AND "targetId" = CASE kind WHEN 'HOSTEL' THEN "hostelId" WHEN 'BLOCK' THEN coalesce("blockId", '')
    WHEN 'FLOOR' THEN coalesce("floorId", '') WHEN 'ROOM' THEN coalesce("roomId", '') ELSE coalesce("bedId", '') END
  AND state IN ('MAINTENANCE', 'BLOCKED')
  AND ("endsAt" IS NULL OR "endsAt" > "startsAt")
);

-- Current physical state. Scheduled restrictions compose through the parent path.
CREATE VIEW "InventoryEffective" AS
WITH RECURSIVE nodes(kind, id, parent_kind, parent_id, status) AS (
  SELECT 'HOSTEL', id, NULL::text, NULL::text, status::text FROM "Hostel"
  UNION ALL SELECT 'BLOCK', id, 'HOSTEL', "hostelId", status::text FROM "HostelBlock"
  UNION ALL SELECT 'FLOOR', id, CASE WHEN "blockId" IS NULL THEN 'HOSTEL' ELSE 'BLOCK' END,
    coalesce("blockId", "hostelId"), status::text FROM "Floor"
  UNION ALL SELECT 'ROOM', id, 'FLOOR', "floorId", status::text FROM "Room"
  UNION ALL SELECT 'BED', id, 'ROOM', "roomId", status::text FROM "Bed"
),
restrictions AS (
  SELECT kind::text, "targetId", max(CASE WHEN state = 'BLOCKED' THEN 2 ELSE 1 END) AS severity
  FROM "Maintenance"
  WHERE "cancelledAt" IS NULL AND "startsAt" <= (now() AT TIME ZONE 'UTC')
    AND ("endsAt" IS NULL OR "endsAt" > (now() AT TIME ZONE 'UTC'))
  GROUP BY kind, "targetId"
),
ranked AS (
  SELECT n.*, greatest(coalesce(r.severity, 0), CASE n.status WHEN 'ARCHIVED' THEN 3
    WHEN 'RETIRED' THEN 4 WHEN 'BLOCKED' THEN 2 WHEN 'TEMPORARILY_CLOSED' THEN 2 WHEN 'MAINTENANCE' THEN 1 ELSE 0 END) AS severity
  FROM nodes n LEFT JOIN restrictions r ON r.kind = n.kind AND r."targetId" = n.id
),
tree(kind, id, hostel_id, severity) AS (
  SELECT kind, id, id, severity FROM ranked WHERE parent_id IS NULL
  UNION ALL
  SELECT n.kind, n.id, t.hostel_id, greatest(n.severity, t.severity)
  FROM tree t JOIN ranked n ON n.parent_kind = t.kind AND n.parent_id = t.id
)
SELECT kind, id, hostel_id AS "hostelId", CASE severity WHEN 4 THEN 'RETIRED' WHEN 3 THEN 'ARCHIVED'
  WHEN 2 THEN 'BLOCKED' WHEN 1 THEN 'MAINTENANCE' ELSE 'ACTIVE' END AS effective
FROM tree;

COMMIT;
