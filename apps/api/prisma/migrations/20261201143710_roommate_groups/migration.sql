-- CreateEnum
CREATE TYPE "RoommateGroupStatus" AS ENUM ('FORMING', 'READY', 'BOOKING_IN_PROGRESS', 'BOOKED', 'WAITLISTED', 'REALLOCATION_REQUIRED', 'DISSOLVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "GroupMemberStatus" AS ENUM ('ACTIVE', 'LEFT', 'REMOVED');

-- CreateEnum
CREATE TYPE "GroupInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GroupInvitationType" AS ENUM ('ROLL_NUMBER', 'CODE', 'LINK');

-- CreateEnum
CREATE TYPE "GroupProposalStatus" AS ENUM ('DRAFT', 'AWAITING_CONSENT', 'READY_FOR_HOLD', 'HOLD_ACTIVE', 'CONFIRMED', 'EXPIRED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GroupConsentDecision" AS ENUM ('APPROVED', 'REJECTED', 'WITHDRAWN');

-- DropIndex
DROP INDEX "Bed_label_search";

-- DropIndex
DROP INDEX "Hostel_name_search";

-- DropIndex
DROP INDEX "Room_number_search";

-- AlterTable
ALTER TABLE "StudentBooking" ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "proposalId" TEXT;

-- CreateTable
CREATE TABLE "RoommateGroup" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leaderStudentId" TEXT NOT NULL,
    "targetSize" INTEGER NOT NULL DEFAULT 2,
    "category" TEXT NOT NULL,
    "status" "RoommateGroupStatus" NOT NULL DEFAULT 'FORMING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoommateGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMembership" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "GroupMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "consentAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupInvitation" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "inviterStudentId" TEXT NOT NULL,
    "recipientStudentId" TEXT,
    "type" "GroupInvitationType" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "GroupInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoommateGroupPreference" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "preferredHostelId" TEXT,
    "sameRoom" BOOLEAN NOT NULL DEFAULT true,
    "sameFloor" BOOLEAN NOT NULL DEFAULT true,
    "allowSplit" BOOLEAN NOT NULL DEFAULT false,
    "allowedCapacities" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoommateGroupPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupBookingProposal" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "createdByStudentId" TEXT NOT NULL,
    "status" "GroupProposalStatus" NOT NULL DEFAULT 'AWAITING_CONSENT',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupBookingProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposedBedAssignment" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposedBedAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupBookingConsent" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "decision" "GroupConsentDecision" NOT NULL,
    "reason" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupBookingConsent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoommateGroup_eventId_status_lastActivityAt_idx" ON "RoommateGroup"("eventId", "status", "lastActivityAt");

-- CreateIndex
CREATE INDEX "RoommateGroup_leaderStudentId_eventId_idx" ON "RoommateGroup"("leaderStudentId", "eventId");

-- CreateIndex
CREATE INDEX "GroupMembership_eventId_studentId_status_idx" ON "GroupMembership"("eventId", "studentId", "status");

-- CreateIndex
CREATE INDEX "GroupMembership_groupId_status_idx" ON "GroupMembership"("groupId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMembership_groupId_studentId_key" ON "GroupMembership"("groupId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupInvitation_tokenHash_key" ON "GroupInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "GroupInvitation_groupId_status_expiresAt_idx" ON "GroupInvitation"("groupId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "GroupInvitation_recipientStudentId_status_expiresAt_idx" ON "GroupInvitation"("recipientStudentId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "RoommateGroupPreference_groupId_key" ON "RoommateGroupPreference"("groupId");

-- CreateIndex
CREATE INDEX "GroupBookingProposal_eventId_status_startsAt_endsAt_idx" ON "GroupBookingProposal"("eventId", "status", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "GroupBookingProposal_groupId_version_key" ON "GroupBookingProposal"("groupId", "version");

-- CreateIndex
CREATE INDEX "ProposedBedAssignment_bedId_idx" ON "ProposedBedAssignment"("bedId");

-- CreateIndex
CREATE UNIQUE INDEX "ProposedBedAssignment_proposalId_studentId_key" ON "ProposedBedAssignment"("proposalId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProposedBedAssignment_proposalId_bedId_key" ON "ProposedBedAssignment"("proposalId", "bedId");

-- CreateIndex
CREATE INDEX "GroupBookingConsent_studentId_decidedAt_idx" ON "GroupBookingConsent"("studentId", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GroupBookingConsent_proposalId_studentId_key" ON "GroupBookingConsent"("proposalId", "studentId");

-- AddForeignKey
ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RoommateGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "GroupBookingProposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateGroup" ADD CONSTRAINT "RoommateGroup_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateGroup" ADD CONSTRAINT "RoommateGroup_leaderStudentId_fkey" FOREIGN KEY ("leaderStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RoommateGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupInvitation" ADD CONSTRAINT "GroupInvitation_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RoommateGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupInvitation" ADD CONSTRAINT "GroupInvitation_inviterStudentId_fkey" FOREIGN KEY ("inviterStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupInvitation" ADD CONSTRAINT "GroupInvitation_recipientStudentId_fkey" FOREIGN KEY ("recipientStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateGroupPreference" ADD CONSTRAINT "RoommateGroupPreference_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RoommateGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBookingProposal" ADD CONSTRAINT "GroupBookingProposal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RoommateGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBookingProposal" ADD CONSTRAINT "GroupBookingProposal_createdByStudentId_fkey" FOREIGN KEY ("createdByStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedBedAssignment" ADD CONSTRAINT "ProposedBedAssignment_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "GroupBookingProposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedBedAssignment" ADD CONSTRAINT "ProposedBedAssignment_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBookingConsent" ADD CONSTRAINT "GroupBookingConsent_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "GroupBookingProposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBookingConsent" ADD CONSTRAINT "GroupBookingConsent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
