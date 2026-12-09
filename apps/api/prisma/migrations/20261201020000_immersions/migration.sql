BEGIN;
-- CreateEnum
CREATE TYPE "ImmersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'BOOKING_OPEN', 'BOOKING_CLOSED', 'CHECK_IN_OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "StudentVerification" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AcademicStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'GRADUATED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "EligibilityStatus" AS ENUM ('ELIGIBLE', 'INELIGIBLE', 'PENDING_VERIFICATION', 'MANUALLY_APPROVED', 'EXCLUDED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('ATTENDING', 'NOT_ATTENDING', 'UNDECIDED');

-- CreateEnum
CREATE TYPE "InventoryPool" AS ENUM ('GENERAL', 'EMERGENCY_RESERVE', 'SPECIAL_ACCOMMODATION', 'STAFF_RESERVED', 'ADMIN_RESERVED');

-- CreateEnum
CREATE TYPE "AllocationMode" AS ENUM ('FIRST_COME', 'BATCH_PRIORITY', 'PREFERENCE');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "immersionId" TEXT;

-- AlterTable
ALTER TABLE "Batch" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "cohortId" TEXT;

-- AlterTable
ALTER TABLE "ImmersionEvent" ADD COLUMN     "academicSessionId" TEXT,
ADD COLUMN     "accommodationEnd" TIMESTAMP(3),
ADD COLUMN     "accommodationStart" TIMESTAMP(3),
ADD COLUMN     "bookingClose" TIMESTAMP(3),
ADD COLUMN     "bookingOpen" TIMESTAMP(3),
ADD COLUMN     "checkInClose" TIMESTAMP(3),
ADD COLUMN     "checkInOpen" TIMESTAMP(3),
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "draft" JSONB,
ADD COLUMN     "emergencyContact" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "expectedAttendance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "instructions" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "managed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "registrationDeadline" TIMESTAMP(3),
ADD COLUMN     "releasedAt" TIMESTAMP(3),
ADD COLUMN     "semesterId" TEXT,
ADD COLUMN     "status" "ImmersionStatus" NOT NULL DEFAULT 'DRAFT',
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';

-- AlterTable
ALTER TABLE "Institute" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';

-- AlterTable
ALTER TABLE "Programme" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "academicStatus" "AcademicStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "accommodationCategory" TEXT NOT NULL DEFAULT 'UNSPECIFIED',
ADD COLUMN     "semesterId" TEXT,
ADD COLUMN     "verification" "StudentVerification" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicSession" (
    "id" TEXT NOT NULL,
    "yearId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cohort" (
    "id" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "admissionYear" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cohort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Semester" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Semester_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAcademicHistory" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "semesterId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "StudentAcademicHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImmersionBatch" (
    "eventId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,

    CONSTRAINT "ImmersionBatch_pkey" PRIMARY KEY ("eventId","batchId")
);

-- CreateTable
CREATE TABLE "ImmersionEligibility" (
    "eventId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "state" "EligibilityStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImmersionEligibility_pkey" PRIMARY KEY ("eventId","studentId")
);

-- CreateTable
CREATE TABLE "ImmersionRegistration" (
    "eventId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "attendance" "AttendanceStatus" NOT NULL,
    "accommodation" BOOLEAN NOT NULL DEFAULT false,
    "arrival" TIMESTAMP(3),
    "departure" TIMESTAMP(3),
    "request" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImmersionRegistration_pkey" PRIMARY KEY ("eventId","studentId")
);

-- CreateTable
CREATE TABLE "ImmersionBedAllocation" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "pool" "InventoryPool" NOT NULL DEFAULT 'GENERAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImmersionBedAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BedReservation" (
    "id" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BedReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingPolicy" (
    "eventId" TEXT NOT NULL,
    "mode" "AllocationMode" NOT NULL DEFAULT 'FIRST_COME',
    "settings" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingPolicy_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "BookingWindow" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "batchId" TEXT,
    "studentId" TEXT,
    "groupKey" TEXT,
    "reason" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingWindow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "batchId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "publishAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledJob" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "runAt" TIMESTAMP(3) NOT NULL,
    "doneAt" TIMESTAMP(3),
    "payload" JSONB NOT NULL,

    CONSTRAINT "ScheduledJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentImport" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImmersionCommand" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImmersionCommand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AcademicYear_instituteId_name_key" ON "AcademicYear"("instituteId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicSession_yearId_name_key" ON "AcademicSession"("yearId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Cohort_instituteId_name_key" ON "Cohort"("instituteId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Semester_programmeId_ordinal_key" ON "Semester"("programmeId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "Semester_programmeId_name_key" ON "Semester"("programmeId", "name");

-- CreateIndex
CREATE INDEX "StudentAcademicHistory_studentId_startedAt_idx" ON "StudentAcademicHistory"("studentId", "startedAt");

-- CreateIndex
CREATE INDEX "ImmersionBatch_batchId_idx" ON "ImmersionBatch"("batchId");

-- CreateIndex
CREATE INDEX "ImmersionEligibility_studentId_state_idx" ON "ImmersionEligibility"("studentId", "state");

-- CreateIndex
CREATE INDEX "ImmersionEligibility_eventId_state_idx" ON "ImmersionEligibility"("eventId", "state");

-- CreateIndex
CREATE INDEX "ImmersionBedAllocation_eventId_active_pool_category_idx" ON "ImmersionBedAllocation"("eventId", "active", "pool", "category");

-- CreateIndex
CREATE INDEX "ImmersionBedAllocation_bedId_active_idx" ON "ImmersionBedAllocation"("bedId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ImmersionBedAllocation_eventId_bedId_key" ON "ImmersionBedAllocation"("eventId", "bedId");

-- CreateIndex
CREATE INDEX "BedReservation_bedId_startsAt_endsAt_idx" ON "BedReservation"("bedId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "BookingWindow_eventId_startsAt_endsAt_idx" ON "BookingWindow"("eventId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "Announcement_eventId_status_publishAt_idx" ON "Announcement"("eventId", "status", "publishAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_eventId_userId_key_key" ON "Notification"("eventId", "userId", "key");

-- CreateIndex
CREATE INDEX "ScheduledJob_doneAt_runAt_idx" ON "ScheduledJob"("doneAt", "runAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledJob_eventId_key_key" ON "ScheduledJob"("eventId", "key");

-- CreateIndex
CREATE INDEX "StudentImport_instituteId_createdAt_idx" ON "StudentImport"("instituteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentImport_actorId_key_key" ON "StudentImport"("actorId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ImmersionCommand_eventId_actorId_key_key" ON "ImmersionCommand"("eventId", "actorId", "key");

-- CreateIndex
CREATE INDEX "AuditLog_immersionId_createdAt_id_idx" ON "AuditLog"("immersionId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Batch_cohortId_idx" ON "Batch"("cohortId");

-- CreateIndex
CREATE INDEX "ImmersionEvent_managed_status_startsAt_idx" ON "ImmersionEvent"("managed", "status", "startsAt");

-- CreateIndex
CREATE INDEX "ImmersionEvent_academicSessionId_idx" ON "ImmersionEvent"("academicSessionId");

-- CreateIndex
CREATE INDEX "ImmersionEvent_semesterId_idx" ON "ImmersionEvent"("semesterId");

-- CreateIndex
CREATE INDEX "StudentProfile_semesterId_idx" ON "StudentProfile"("semesterId");

-- CreateIndex
CREATE INDEX "StudentProfile_batchId_semesterId_verification_idx" ON "StudentProfile"("batchId", "semesterId", "verification");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_academicSessionId_fkey" FOREIGN KEY ("academicSessionId") REFERENCES "AcademicSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicSession" ADD CONSTRAINT "AcademicSession_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cohort" ADD CONSTRAINT "Cohort_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Semester" ADD CONSTRAINT "Semester_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicHistory" ADD CONSTRAINT "StudentAcademicHistory_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicHistory" ADD CONSTRAINT "StudentAcademicHistory_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicHistory" ADD CONSTRAINT "StudentAcademicHistory_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicHistory" ADD CONSTRAINT "StudentAcademicHistory_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionBatch" ADD CONSTRAINT "ImmersionBatch_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionBatch" ADD CONSTRAINT "ImmersionBatch_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionEligibility" ADD CONSTRAINT "ImmersionEligibility_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionEligibility" ADD CONSTRAINT "ImmersionEligibility_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionRegistration" ADD CONSTRAINT "ImmersionRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionRegistration" ADD CONSTRAINT "ImmersionRegistration_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionBedAllocation" ADD CONSTRAINT "ImmersionBedAllocation_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImmersionBedAllocation" ADD CONSTRAINT "ImmersionBedAllocation_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BedReservation" ADD CONSTRAINT "BedReservation_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingPolicy" ADD CONSTRAINT "BookingPolicy_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingWindow" ADD CONSTRAINT "BookingWindow_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingWindow" ADD CONSTRAINT "BookingWindow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingWindow" ADD CONSTRAINT "BookingWindow_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledJob" ADD CONSTRAINT "ScheduledJob_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentImport" ADD CONSTRAINT "StudentImport_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentImport" ADD CONSTRAINT "StudentImport_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "ImmersionBedAllocation" ADD CONSTRAINT "ImmersionBedAllocation_exclusive_stay"
  EXCLUDE USING gist ("bedId" WITH =, tsrange("startsAt", "endsAt", '[)') WITH &&) WHERE (active);
ALTER TABLE "ImmersionBedAllocation" ADD CONSTRAINT "ImmersionBedAllocation_dates" CHECK ("startsAt" < "endsAt");
ALTER TABLE "BedReservation" ADD CONSTRAINT "BedReservation_dates" CHECK ("startsAt" < "endsAt");
ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_dates" CHECK ("startsAt" < "endsAt");
ALTER TABLE "AcademicSession" ADD CONSTRAINT "AcademicSession_dates" CHECK ("startsAt" < "endsAt");
ALTER TABLE "BookingWindow" ADD CONSTRAINT "BookingWindow_dates" CHECK ("startsAt" < "endsAt");
ALTER TABLE "BookingWindow" ADD CONSTRAINT "BookingWindow_scope" CHECK (num_nonnulls("batchId", "studentId") <= 1 AND ("groupKey" IS NULL OR "studentId" IS NOT NULL));
ALTER TABLE "ImmersionRegistration" ADD CONSTRAINT "ImmersionRegistration_travel" CHECK (arrival IS NULL OR departure IS NULL OR arrival < departure);
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_release_dates" CHECK ("releasedAt" IS NULL OR (
  "academicSessionId" IS NOT NULL AND "semesterId" IS NOT NULL AND "registrationDeadline" IS NOT NULL
  AND "bookingOpen" IS NOT NULL AND "bookingClose" IS NOT NULL AND "checkInOpen" IS NOT NULL AND "checkInClose" IS NOT NULL
  AND "accommodationStart" IS NOT NULL AND "accommodationEnd" IS NOT NULL
  AND "accommodationStart" <= "startsAt" AND "startsAt" < "endsAt" AND "endsAt" <= "accommodationEnd"
  AND "registrationDeadline" <= "bookingOpen" AND "bookingOpen" < "bookingClose"
  AND "bookingClose" <= "checkInOpen" AND "checkInOpen" < "checkInClose" AND "checkInClose" <= "endsAt"));
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_expected_nonnegative" CHECK ("expectedAttendance" >= 0);
CREATE UNIQUE INDEX "StudentAcademicHistory_one_current" ON "StudentAcademicHistory" ("studentId") WHERE "endedAt" IS NULL;
INSERT INTO "StudentAcademicHistory" (id, "studentId", "programmeId", "batchId", "startedAt")
  SELECT 'initial-' || s.id, s.id, b."programmeId", s."batchId", s."createdAt"
  FROM "StudentProfile" s JOIN "Batch" b ON b.id=s."batchId";

COMMIT;
