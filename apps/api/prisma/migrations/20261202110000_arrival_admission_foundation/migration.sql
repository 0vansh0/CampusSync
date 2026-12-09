-- CreateEnum
CREATE TYPE "DigitalPassStatus" AS ENUM ('ISSUED', 'ACTIVE', 'REVOKED', 'SUPERSEDED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ArrivalCounterStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CLOSED', 'TEMPORARILY_UNAVAILABLE');

-- CreateEnum
CREATE TYPE "ArrivalSlotStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AdmissionState" AS ENUM ('EXPECTED', 'ARRIVED', 'VERIFICATION_PENDING', 'VERIFIED', 'ASSISTANCE_REQUIRED', 'CHECKED_IN', 'REVERSED');

-- CreateEnum
CREATE TYPE "IdentityVerificationOutcome" AS ENUM ('VERIFIED', 'FAILED', 'EXCEPTION');

-- CreateEnum
CREATE TYPE "RoomReadinessStatus" AS ENUM ('UNKNOWN', 'NOT_READY', 'READY', 'BLOCKED');

-- CreateEnum
CREATE TYPE "KeyAssetStatus" AS ENUM ('AVAILABLE', 'ISSUED', 'LOST', 'DAMAGED', 'RETIRED');

-- CreateEnum
CREATE TYPE "AssistanceStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED');

ALTER TABLE "ImmersionPhase" ADD COLUMN "arrivalSchedulingDeadline" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "DigitalAllotmentPass" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "DigitalPassStatus" NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DigitalAllotmentPass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckInCounter" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hostelId" TEXT,
    "phaseId" TEXT,
    "location" TEXT,
    "status" "ArrivalCounterStatus" NOT NULL DEFAULT 'ACTIVE',
    "opensAt" TEXT,
    "closesAt" TEXT,
    "capacityPerHour" INTEGER NOT NULL DEFAULT 12,
    "instructions" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CheckInCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounterStaffAssignment" (
    "counterId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "canVerify" BOOLEAN NOT NULL DEFAULT true,
    "canCheckIn" BOOLEAN NOT NULL DEFAULT true,
    "canIssueKeys" BOOLEAN NOT NULL DEFAULT false,
    "canConfirmReadiness" BOOLEAN NOT NULL DEFAULT false,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CounterStaffAssignment_pkey" PRIMARY KEY ("counterId","staffId")
);

-- CreateTable
CREATE TABLE "ArrivalSlot" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "hostelId" TEXT,
    "counterId" TEXT,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" "ArrivalSlotStatus" NOT NULL DEFAULT 'ACTIVE',
    "category" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ArrivalSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArrivalSlotReservation" (
    "id" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "reservedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArrivalSlotReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArrivalDelay" (
    "id" TEXT NOT NULL,
    "slotReservationId" TEXT NOT NULL,
    "estimatedArrival" TIMESTAMPTZ(3) NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "assistanceRequested" BOOLEAN NOT NULL DEFAULT false,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArrivalDelay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhysicalAdmission" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "passId" TEXT,
    "counterId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "state" "AdmissionState" NOT NULL DEFAULT 'VERIFICATION_PENDING',
    "verificationMethod" TEXT NOT NULL,
    "verificationOutcome" "IdentityVerificationOutcome" NOT NULL,
    "verifiedAt" TIMESTAMPTZ(3) NOT NULL,
    "checkedInAt" TIMESTAMPTZ(3),
    "idempotencyKey" TEXT NOT NULL,
    "actualArrival" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PhysicalAdmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomReadiness" (
    "id" TEXT NOT NULL,
    "roomId" TEXT,
    "bedId" TEXT,
    "phaseId" TEXT NOT NULL,
    "status" "RoomReadinessStatus" NOT NULL DEFAULT 'UNKNOWN',
    "reason" TEXT NOT NULL,
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoomReadiness_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KeyAsset" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "bedId" TEXT,
    "status" "KeyAssetStatus" NOT NULL DEFAULT 'AVAILABLE',
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "KeyAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KeyCustody" (
    "id" TEXT NOT NULL,
    "keyAssetId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "counterId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMPTZ(3) NOT NULL,
    "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returnedAt" TIMESTAMPTZ(3),
    "notes" TEXT,

    CONSTRAINT "KeyCustody_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssistanceCase" (
    "id" TEXT NOT NULL,
    "caseNumber" TEXT NOT NULL,
    "studentId" TEXT,
    "bookingId" TEXT,
    "phaseId" TEXT,
    "hostelId" TEXT,
    "category" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 2,
    "status" "AssistanceStatus" NOT NULL DEFAULT 'OPEN',
    "summary" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "assignedStaffId" TEXT,
    "resolvedAt" TIMESTAMPTZ(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AssistanceCase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DigitalAllotmentPass_tokenHash_key" ON "DigitalAllotmentPass"("tokenHash");

-- CreateIndex
CREATE INDEX "DigitalAllotmentPass_bookingId_status_issuedAt_idx" ON "DigitalAllotmentPass"("bookingId", "status", "issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalAllotmentPass_bookingId_version_key" ON "DigitalAllotmentPass"("bookingId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "CheckInCounter_code_key" ON "CheckInCounter"("code");

-- CreateIndex
CREATE INDEX "CheckInCounter_hostelId_phaseId_status_idx" ON "CheckInCounter"("hostelId", "phaseId", "status");

-- CreateIndex
CREATE INDEX "CounterStaffAssignment_staffId_idx" ON "CounterStaffAssignment"("staffId");

-- CreateIndex
CREATE INDEX "ArrivalSlot_phaseId_status_startsAt_idx" ON "ArrivalSlot"("phaseId", "status", "startsAt");

-- CreateIndex
CREATE INDEX "ArrivalSlot_counterId_startsAt_endsAt_idx" ON "ArrivalSlot"("counterId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "ArrivalSlot_hostelId_startsAt_idx" ON "ArrivalSlot"("hostelId", "startsAt");

-- CreateIndex
CREATE INDEX "ArrivalSlotReservation_slotId_cancelledAt_idx" ON "ArrivalSlotReservation"("slotId", "cancelledAt");

-- CreateIndex
CREATE INDEX "ArrivalSlotReservation_bookingId_cancelledAt_idx" ON "ArrivalSlotReservation"("bookingId", "cancelledAt");

-- CreateIndex
CREATE UNIQUE INDEX "ArrivalDelay_slotReservationId_key" ON "ArrivalDelay"("slotReservationId");

-- CreateIndex
CREATE INDEX "ArrivalDelay_estimatedArrival_reviewedAt_idx" ON "ArrivalDelay"("estimatedArrival", "reviewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhysicalAdmission_bookingId_key" ON "PhysicalAdmission"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "PhysicalAdmission_idempotencyKey_key" ON "PhysicalAdmission"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PhysicalAdmission_counterId_state_actualArrival_idx" ON "PhysicalAdmission"("counterId", "state", "actualArrival");

-- CreateIndex
CREATE INDEX "PhysicalAdmission_staffId_actualArrival_idx" ON "PhysicalAdmission"("staffId", "actualArrival");

-- CreateIndex
CREATE INDEX "RoomReadiness_phaseId_status_idx" ON "RoomReadiness"("phaseId", "status");

-- CreateIndex
CREATE INDEX "RoomReadiness_roomId_phaseId_confirmedAt_idx" ON "RoomReadiness"("roomId", "phaseId", "confirmedAt");

-- CreateIndex
CREATE INDEX "RoomReadiness_bedId_phaseId_confirmedAt_idx" ON "RoomReadiness"("bedId", "phaseId", "confirmedAt");

-- CreateIndex
CREATE UNIQUE INDEX "KeyAsset_code_key" ON "KeyAsset"("code");

-- CreateIndex
CREATE INDEX "KeyAsset_hostelId_roomId_status_idx" ON "KeyAsset"("hostelId", "roomId", "status");

-- CreateIndex
CREATE INDEX "KeyCustody_keyAssetId_returnedAt_idx" ON "KeyCustody"("keyAssetId", "returnedAt");

-- CreateIndex
CREATE INDEX "KeyCustody_bookingId_returnedAt_idx" ON "KeyCustody"("bookingId", "returnedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssistanceCase_caseNumber_key" ON "AssistanceCase"("caseNumber");

-- CreateIndex
CREATE INDEX "AssistanceCase_status_priority_createdAt_idx" ON "AssistanceCase"("status", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "AssistanceCase_hostelId_phaseId_status_idx" ON "AssistanceCase"("hostelId", "phaseId", "status");

-- AddForeignKey
ALTER TABLE "DigitalAllotmentPass" ADD CONSTRAINT "DigitalAllotmentPass_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInCounter" ADD CONSTRAINT "CheckInCounter_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInCounter" ADD CONSTRAINT "CheckInCounter_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounterStaffAssignment" ADD CONSTRAINT "CounterStaffAssignment_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounterStaffAssignment" ADD CONSTRAINT "CounterStaffAssignment_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalSlotReservation" ADD CONSTRAINT "ArrivalSlotReservation_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "ArrivalSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalSlotReservation" ADD CONSTRAINT "ArrivalSlotReservation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalDelay" ADD CONSTRAINT "ArrivalDelay_slotReservationId_fkey" FOREIGN KEY ("slotReservationId") REFERENCES "ArrivalSlotReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_passId_fkey" FOREIGN KEY ("passId") REFERENCES "DigitalAllotmentPass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "CheckInCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomReadiness" ADD CONSTRAINT "RoomReadiness_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomReadiness" ADD CONSTRAINT "RoomReadiness_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomReadiness" ADD CONSTRAINT "RoomReadiness_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomReadiness" ADD CONSTRAINT "RoomReadiness_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyAsset" ADD CONSTRAINT "KeyAsset_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyAsset" ADD CONSTRAINT "KeyAsset_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyAsset" ADD CONSTRAINT "KeyAsset_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_keyAssetId_fkey" FOREIGN KEY ("keyAssetId") REFERENCES "KeyAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "PhysicalAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyCustody" ADD CONSTRAINT "KeyCustody_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistanceCase" ADD CONSTRAINT "AssistanceCase_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistanceCase" ADD CONSTRAINT "AssistanceCase_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistanceCase" ADD CONSTRAINT "AssistanceCase_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistanceCase" ADD CONSTRAINT "AssistanceCase_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistanceCase" ADD CONSTRAINT "AssistanceCase_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "StaffProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database level operational invariants that Prisma schema syntax cannot express.
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_capacity_positive" CHECK (capacity > 0);
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_period_valid" CHECK ("startsAt" < "endsAt");
ALTER TABLE "RoomReadiness" ADD CONSTRAINT "RoomReadiness_exactly_one_target" CHECK (("roomId" IS NULL) <> ("bedId" IS NULL));
ALTER TABLE "PhysicalAdmission" ADD CONSTRAINT "PhysicalAdmission_identity_check" CHECK ("verificationOutcome" <> 'VERIFIED' OR "verifiedAt" IS NOT NULL);
CREATE UNIQUE INDEX "ArrivalSlotReservation_one_active_per_booking" ON "ArrivalSlotReservation"("bookingId") WHERE "cancelledAt" IS NULL;
CREATE UNIQUE INDEX "PhysicalAdmission_one_current_occupant_per_bed" ON "PhysicalAdmission"("bedId") WHERE state = 'CHECKED_IN';
CREATE UNIQUE INDEX "KeyCustody_one_active_custodian_per_asset" ON "KeyCustody"("keyAssetId") WHERE "returnedAt" IS NULL;
ALTER TABLE "ArrivalSlot" ADD CONSTRAINT "ArrivalSlot_no_overlapping_counter_periods"
  EXCLUDE USING gist ("counterId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE ("counterId" IS NOT NULL AND status = 'ACTIVE');

