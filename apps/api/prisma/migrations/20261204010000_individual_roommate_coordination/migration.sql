CREATE TYPE "RoomInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED', 'BOOKED');
CREATE TYPE "RoomInvitationType" AS ENUM ('LINK', 'CODE', 'ROLL_NUMBER');

CREATE TABLE "RoomInvitation" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "inviterStudentId" TEXT NOT NULL,
  "inviterBookingId" TEXT NOT NULL,
  "intendedStudentId" TEXT,
  "acceptedByStudentId" TEXT,
  "type" "RoomInvitationType" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "status" "RoomInvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "acceptedAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RoomInvitation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RoomInvitation_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_inviterStudentId_fkey" FOREIGN KEY ("inviterStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_inviterBookingId_fkey" FOREIGN KEY ("inviterBookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_intendedStudentId_fkey" FOREIGN KEY ("intendedStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RoomInvitation_acceptedByStudentId_fkey" FOREIGN KEY ("acceptedByStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoomInvitation_tokenHash_key" ON "RoomInvitation"("tokenHash");
CREATE INDEX "RoomInvitation_phaseId_roomId_status_expiresAt_idx" ON "RoomInvitation"("phaseId", "roomId", "status", "expiresAt");
CREATE INDEX "RoomInvitation_intendedStudentId_status_expiresAt_idx" ON "RoomInvitation"("intendedStudentId", "status", "expiresAt");
CREATE INDEX "RoomInvitation_acceptedByStudentId_status_idx" ON "RoomInvitation"("acceptedByStudentId", "status");
CREATE INDEX "RoomInvitation_inviterBookingId_status_idx" ON "RoomInvitation"("inviterBookingId", "status");

-- Stop active legacy multi-bed holds at the cutover without deleting group or reservation history.
WITH expired AS (
  UPDATE "StudentBooking"
  SET "status" = 'EXPIRED', "holdExpiresAt" = NULL, "updatedAt" = CURRENT_TIMESTAMP
  WHERE "groupId" IS NOT NULL AND "status" = 'HOLD'
  RETURNING "id"
)
INSERT INTO "StudentBookingHistory" ("id", "bookingId", "from", "to", "reason", "createdAt")
SELECT 'legacy-group-expired-' || "id", "id", 'HOLD', 'EXPIRED', 'Legacy collective hold expired at individual booking migration', CURRENT_TIMESTAMP
FROM expired;
UPDATE "ScheduledJob" SET "doneAt" = CURRENT_TIMESTAMP
WHERE "doneAt" IS NULL AND "key" IN (
  SELECT 'booking-hold:' || "id" FROM "StudentBooking" WHERE "groupId" IS NOT NULL AND "status" = 'EXPIRED'
);
UPDATE "GroupBookingProposal" SET "status" = 'EXPIRED', "updatedAt" = CURRENT_TIMESTAMP
WHERE "status" = 'HOLD_ACTIVE';
UPDATE "RoommateGroup" SET "status" = 'ARCHIVED', "updatedAt" = CURRENT_TIMESTAMP
WHERE "status" = 'BOOKING_IN_PROGRESS';


