-- Milestone 6B: additive lifecycle records. Existing admissions and key custody remain intact.
CREATE TYPE "CheckoutRequestStatus" AS ENUM ('REQUESTED','UNDER_REVIEW','VERIFICATION_PENDING','ASSISTANCE_REQUIRED','COMPLETED','WITHDRAWN');
CREATE TYPE "KeyReturnCondition" AS ENUM ('GOOD','DAMAGED','MISSING','LOST');
CREATE TYPE "HousekeepingStatus" AS ENUM ('PENDING','ASSIGNED','IN_PROGRESS','PAUSED','SUBMITTED','INSPECTION_FAILED','COMPLETED','BLOCKED');
CREATE TYPE "LateDepartureStatus" AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
ALTER TYPE "AdmissionState" ADD VALUE 'CHECKED_OUT';

CREATE TABLE "DepartureSlot" (
  "id" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "counterId" TEXT NOT NULL, "hostelId" TEXT NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL, "endsAt" TIMESTAMPTZ(3) NOT NULL, "capacity" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "instructions" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DepartureSlot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DepartureSlot_capacity_positive" CHECK ("capacity" > 0),
  CONSTRAINT "DepartureSlot_period_valid" CHECK ("startsAt" < "endsAt")
);
CREATE INDEX "DepartureSlot_phaseId_hostelId_startsAt_active_idx" ON "DepartureSlot"("phaseId","hostelId","startsAt","active");
ALTER TABLE "DepartureSlot" ADD CONSTRAINT "DepartureSlot_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DepartureSlot" ADD CONSTRAINT "DepartureSlot_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DepartureSlot" ADD CONSTRAINT "DepartureSlot_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DepartureSlot" ADD CONSTRAINT "DepartureSlot_no_counter_overlap" EXCLUDE USING gist ("counterId" WITH =, tstzrange("startsAt","endsAt",'[)') WITH &&) WHERE ("active");

CREATE TABLE "CheckoutRequest" (
  "id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "slotId" TEXT,
  "status" "CheckoutRequestStatus" NOT NULL DEFAULT 'REQUESTED', "plannedDeparture" TIMESTAMPTZ(3) NOT NULL,
  "acknowledgedAt" TIMESTAMPTZ(3) NOT NULL, "notes" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, CONSTRAINT "CheckoutRequest_pkey" PRIMARY KEY ("id"), CONSTRAINT "CheckoutRequest_bookingId_key" UNIQUE ("bookingId")
);
CREATE INDEX "CheckoutRequest_phaseId_status_plannedDeparture_idx" ON "CheckoutRequest"("phaseId","status","plannedDeparture");
ALTER TABLE "CheckoutRequest" ADD CONSTRAINT "CheckoutRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRequest" ADD CONSTRAINT "CheckoutRequest_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRequest" ADD CONSTRAINT "CheckoutRequest_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "DepartureSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CheckoutRecord" (
  "id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "admissionId" TEXT NOT NULL,
  "hostelId" TEXT NOT NULL, "bedId" TEXT NOT NULL, "staffId" TEXT NOT NULL, "counterId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL, "departureAt" TIMESTAMPTZ(3) NOT NULL, "exceptionalReason" TEXT,
  "unresolvedKeys" BOOLEAN NOT NULL DEFAULT false, "notes" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CheckoutRecord_pkey" PRIMARY KEY ("id"), CONSTRAINT "CheckoutRecord_bookingId_key" UNIQUE ("bookingId"),
  CONSTRAINT "CheckoutRecord_admissionId_key" UNIQUE ("admissionId"), CONSTRAINT "CheckoutRecord_idempotencyKey_key" UNIQUE ("idempotencyKey")
);
CREATE INDEX "CheckoutRecord_hostelId_departureAt_idx" ON "CheckoutRecord"("hostelId","departureAt");
CREATE INDEX "CheckoutRecord_phaseId_departureAt_idx" ON "CheckoutRecord"("phaseId","departureAt");
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "PhysicalAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckoutRecord" ADD CONSTRAINT "CheckoutRecord_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "KeyReturnEvent" (
  "id" TEXT NOT NULL, "custodyId" TEXT NOT NULL, "staffId" TEXT NOT NULL, "counterId" TEXT NOT NULL,
  "condition" "KeyReturnCondition" NOT NULL, "returnedAt" TIMESTAMPTZ(3) NOT NULL, "idempotencyKey" TEXT NOT NULL,
  "notes" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KeyReturnEvent_pkey" PRIMARY KEY ("id"), CONSTRAINT "KeyReturnEvent_custodyId_key" UNIQUE ("custodyId"),
  CONSTRAINT "KeyReturnEvent_idempotencyKey_key" UNIQUE ("idempotencyKey")
);
CREATE INDEX "KeyReturnEvent_returnedAt_condition_idx" ON "KeyReturnEvent"("returnedAt","condition");
ALTER TABLE "KeyReturnEvent" ADD CONSTRAINT "KeyReturnEvent_custodyId_fkey" FOREIGN KEY ("custodyId") REFERENCES "KeyCustody"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KeyReturnEvent" ADD CONSTRAINT "KeyReturnEvent_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KeyReturnEvent" ADD CONSTRAINT "KeyReturnEvent_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "HousekeepingTask" (
  "id" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "hostelId" TEXT NOT NULL, "roomId" TEXT, "bedId" TEXT,
  "turnoverTaskId" TEXT, "status" "HousekeepingStatus" NOT NULL DEFAULT 'PENDING', "checklist" JSONB NOT NULL DEFAULT '[]',
  "requiredChecklist" JSONB NOT NULL DEFAULT '[]', "assignedToId" TEXT, "dueAt" TIMESTAMPTZ(3), "startedAt" TIMESTAMPTZ(3),
  "completedAt" TIMESTAMPTZ(3), "issue" VARCHAR(1000), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, CONSTRAINT "HousekeepingTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "HousekeepingTask_turnoverTaskId_key" UNIQUE ("turnoverTaskId"),
  CONSTRAINT "HousekeepingTask_exactly_one_target" CHECK (("roomId" IS NULL) <> ("bedId" IS NULL))
);
CREATE INDEX "HousekeepingTask_hostelId_status_dueAt_idx" ON "HousekeepingTask"("hostelId","status","dueAt");
CREATE INDEX "HousekeepingTask_phaseId_roomId_bedId_status_idx" ON "HousekeepingTask"("phaseId","roomId","bedId","status");
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_turnoverTaskId_fkey" FOREIGN KEY ("turnoverTaskId") REFERENCES "TurnoverTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "TurnoverTask_planId_bedId_key" ON "TurnoverTask"("planId","bedId");

CREATE TABLE "RoomConditionReport" (
  "id" TEXT NOT NULL, "hostelId" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "roomId" TEXT, "bedId" TEXT,
  "reportedById" TEXT NOT NULL, "category" VARCHAR(80) NOT NULL, "severity" INTEGER NOT NULL DEFAULT 2,
  "description" VARCHAR(2000) NOT NULL, "resolvedAt" TIMESTAMPTZ(3), "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RoomConditionReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomConditionReport_exactly_one_target" CHECK (("roomId" IS NULL) <> ("bedId" IS NULL)),
  CONSTRAINT "RoomConditionReport_severity_valid" CHECK ("severity" BETWEEN 1 AND 5)
);
CREATE INDEX "RoomConditionReport_phaseId_severity_resolvedAt_idx" ON "RoomConditionReport"("phaseId","severity","resolvedAt");
CREATE INDEX "RoomConditionReport_roomId_createdAt_idx" ON "RoomConditionReport"("roomId","createdAt");
ALTER TABLE "RoomConditionReport" ADD CONSTRAINT "RoomConditionReport_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RoomConditionReport" ADD CONSTRAINT "RoomConditionReport_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RoomConditionReport" ADD CONSTRAINT "RoomConditionReport_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RoomConditionReport" ADD CONSTRAINT "RoomConditionReport_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RoomConditionReport" ADD CONSTRAINT "RoomConditionReport_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "HousekeepingChecklist" (
  "id" TEXT NOT NULL, "hostelId" TEXT NOT NULL, "roomType" VARCHAR(80), "items" TEXT[] NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "updatedById" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, CONSTRAINT "HousekeepingChecklist_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "HousekeepingChecklist_hostelId_roomType_active_idx" ON "HousekeepingChecklist"("hostelId","roomType","active");
ALTER TABLE "HousekeepingChecklist" ADD CONSTRAINT "HousekeepingChecklist_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HousekeepingChecklist" ADD CONSTRAINT "HousekeepingChecklist_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "LateDepartureRequest" (
  "id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "requestedDeparture" TIMESTAMPTZ(3) NOT NULL,
  "reason" VARCHAR(1000) NOT NULL, "status" "LateDepartureStatus" NOT NULL DEFAULT 'PENDING', "idempotencyKey" TEXT NOT NULL,
  "reviewedById" TEXT, "decisionReason" VARCHAR(1000), "reviewedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "LateDepartureRequest_pkey" PRIMARY KEY ("id"), CONSTRAINT "LateDepartureRequest_idempotencyKey_key" UNIQUE ("idempotencyKey")
);
CREATE INDEX "LateDepartureRequest_status_requestedDeparture_idx" ON "LateDepartureRequest"("status","requestedDeparture");
CREATE INDEX "LateDepartureRequest_bookingId_status_createdAt_idx" ON "LateDepartureRequest"("bookingId","status","createdAt");
ALTER TABLE "LateDepartureRequest" ADD CONSTRAINT "LateDepartureRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LateDepartureRequest" ADD CONSTRAINT "LateDepartureRequest_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LateDepartureRequest" ADD CONSTRAINT "LateDepartureRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
