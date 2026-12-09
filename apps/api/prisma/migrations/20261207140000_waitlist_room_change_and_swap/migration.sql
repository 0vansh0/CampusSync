CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING','OFFER_PENDING','OFFER_ACCEPTED','OFFER_DECLINED','OFFER_EXPIRED','ALLOCATED','CANCELLED','INELIGIBLE','CLOSED');
CREATE TYPE "WaitlistOfferStatus" AS ENUM ('PENDING','ACCEPTED','DECLINED','EXPIRED','CANCELLED');
CREATE TYPE "RoomChangeStatus" AS ENUM ('SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','COMPLETED','REJECTED','CANCELLED','EXPIRED','CONFLICT_REVIEW');
CREATE TYPE "RoomSwapStatus" AS ENUM ('CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','COMPLETED','REJECTED','DECLINED','CANCELLED','EXPIRED','CONFLICT_REVIEW');

ALTER TABLE "BookingWaitlistEntry"
  ADD COLUMN "preferences" JSONB,
  ADD COLUMN "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
  ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "BookingWaitlistEntry" SET "status"='CANCELLED' WHERE "removedAt" IS NOT NULL;
CREATE INDEX "BookingWaitlistEntry_phaseId_status_category_createdAt_idx" ON "BookingWaitlistEntry"("phaseId","status",category,"createdAt");

CREATE TABLE "WaitlistOffer" (
  "id" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "bedId" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "status" "WaitlistOfferStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "respondedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WaitlistOffer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WaitlistOffer_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "BookingWaitlistEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WaitlistOffer_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WaitlistOffer_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WaitlistOffer_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WaitlistOffer_bookingId_key" ON "WaitlistOffer"("bookingId");
CREATE UNIQUE INDEX "WaitlistOffer_active_entry_key" ON "WaitlistOffer"("entryId") WHERE "status"='PENDING';
CREATE UNIQUE INDEX "WaitlistOffer_active_bed_key" ON "WaitlistOffer"("bedId") WHERE "status"='PENDING';
CREATE INDEX "WaitlistOffer_phaseId_status_expiresAt_idx" ON "WaitlistOffer"("phaseId","status","expiresAt");
CREATE INDEX "WaitlistOffer_entryId_createdAt_idx" ON "WaitlistOffer"("entryId","createdAt");

CREATE TABLE "WaitlistEntryHistory" (
  "id" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "actorId" TEXT,
  "from" "WaitlistStatus",
  "to" "WaitlistStatus" NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WaitlistEntryHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WaitlistEntryHistory_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "BookingWaitlistEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WaitlistEntryHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "WaitlistEntryHistory_entryId_createdAt_idx" ON "WaitlistEntryHistory"("entryId","createdAt");

CREATE TABLE "RoomChangeRequest" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "status" "RoomChangeStatus" NOT NULL DEFAULT 'SUBMITTED',
  "reasonCategory" TEXT NOT NULL,
  "explanation" TEXT,
  "preferences" JSONB,
  "proposedBedId" TEXT,
  "proposedAt" TIMESTAMPTZ(3),
  "studentAcceptedAt" TIMESTAMPTZ(3),
  "reviewedById" TEXT,
  "decisionReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RoomChangeRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomChangeRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomChangeRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomChangeRequest_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomChangeRequest_proposedBedId_fkey" FOREIGN KEY ("proposedBedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomChangeRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoomChangeRequest_active_booking_key" ON "RoomChangeRequest"("bookingId") WHERE "status" IN ('SUBMITTED','UNDER_REVIEW','MORE_INFO_REQUIRED','ALTERNATIVE_PROPOSED','AWAITING_CONFIRMATION','APPROVED','EXECUTING','CONFLICT_REVIEW');
CREATE INDEX "RoomChangeRequest_phaseId_status_createdAt_idx" ON "RoomChangeRequest"("phaseId","status","createdAt");
CREATE INDEX "RoomChangeRequest_studentId_status_createdAt_idx" ON "RoomChangeRequest"("studentId","status","createdAt");
CREATE INDEX "RoomChangeRequest_bookingId_status_idx" ON "RoomChangeRequest"("bookingId","status");

CREATE TABLE "RoomChangeHistory" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "actorId" TEXT,
  "from" "RoomChangeStatus",
  "to" "RoomChangeStatus" NOT NULL,
  "reason" TEXT,
  "detail" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RoomChangeHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomChangeHistory_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "RoomChangeRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomChangeHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "RoomChangeHistory_requestId_createdAt_idx" ON "RoomChangeHistory"("requestId","createdAt");

CREATE TABLE "RoomSwapRequest" (
  "id" TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "initiatorStudentId" TEXT NOT NULL,
  "initiatorBookingId" TEXT NOT NULL,
  "recipientStudentId" TEXT,
  "recipientBookingId" TEXT,
  "tokenHash" TEXT NOT NULL,
  "status" "RoomSwapStatus" NOT NULL DEFAULT 'AWAITING_RECIPIENT_CONSENT',
  "initiatorConsentAt" TIMESTAMPTZ(3),
  "recipientConsentAt" TIMESTAMPTZ(3),
  "reviewedById" TEXT,
  "decisionReason" TEXT,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RoomSwapRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomSwapRequest_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapRequest_initiatorStudentId_fkey" FOREIGN KEY ("initiatorStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapRequest_initiatorBookingId_fkey" FOREIGN KEY ("initiatorBookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapRequest_recipientStudentId_fkey" FOREIGN KEY ("recipientStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapRequest_recipientBookingId_fkey" FOREIGN KEY ("recipientBookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoomSwapRequest_tokenHash_key" ON "RoomSwapRequest"("tokenHash");
CREATE INDEX "RoomSwapRequest_phaseId_status_expiresAt_idx" ON "RoomSwapRequest"("phaseId","status","expiresAt");
CREATE INDEX "RoomSwapRequest_initiatorStudentId_status_idx" ON "RoomSwapRequest"("initiatorStudentId","status");
CREATE INDEX "RoomSwapRequest_recipientStudentId_status_idx" ON "RoomSwapRequest"("recipientStudentId","status");
CREATE INDEX "RoomSwapRequest_initiatorBookingId_status_idx" ON "RoomSwapRequest"("initiatorBookingId","status");
CREATE INDEX "RoomSwapRequest_recipientBookingId_status_idx" ON "RoomSwapRequest"("recipientBookingId","status");
CREATE UNIQUE INDEX "RoomSwapRequest_active_initiatorBooking_key" ON "RoomSwapRequest"("initiatorBookingId") WHERE "status" IN ('CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','CONFLICT_REVIEW');
CREATE UNIQUE INDEX "RoomSwapRequest_active_recipientBooking_key" ON "RoomSwapRequest"("recipientBookingId") WHERE "recipientBookingId" IS NOT NULL AND "status" IN ('CREATED','AWAITING_RECIPIENT_CONSENT','AWAITING_INITIATOR_CONSENT','UNDER_REVIEW','APPROVED','AWAITING_EXECUTION','CONFLICT_REVIEW');

CREATE TABLE "RoomSwapHistory" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "actorId" TEXT,
  "from" "RoomSwapStatus",
  "to" "RoomSwapStatus" NOT NULL,
  "reason" TEXT,
  "detail" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RoomSwapHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomSwapHistory_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "RoomSwapRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomSwapHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "RoomSwapHistory_requestId_createdAt_idx" ON "RoomSwapHistory"("requestId","createdAt");

-- Keep both original bookings intact until an atomic two-row exchange commits.
-- PostgreSQL checks the deferred exclusion constraint at transaction commit.
ALTER TABLE "StudentBooking" DROP CONSTRAINT "StudentBooking_no_overlapping_active_bed_claims";
ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_no_overlapping_active_bed_claims"
  EXCLUDE USING gist ("bedId" WITH =, tsrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE (status IN ('HOLD', 'CONFIRMED')) DEFERRABLE INITIALLY IMMEDIATE;
