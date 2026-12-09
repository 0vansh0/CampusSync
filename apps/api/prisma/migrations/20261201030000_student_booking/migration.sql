BEGIN;

CREATE TYPE "StudentBookingStatus" AS ENUM ('HOLD', 'CONFIRMED', 'CANCELLED', 'EXPIRED');

CREATE TABLE "StudentBooking" (
  id TEXT NOT NULL,
  reference TEXT,
  "eventId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "bedId" TEXT NOT NULL,
  status "StudentBookingStatus" NOT NULL DEFAULT 'HOLD',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "holdExpiresAt" TIMESTAMP(3),
  "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "cancelledAt" TIMESTAMP(3),
  CONSTRAINT "StudentBooking_pkey" PRIMARY KEY (id),
  CONSTRAINT "StudentBooking_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StudentBooking_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StudentBooking_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StudentBooking_dates_check" CHECK ("startsAt" < "endsAt"),
  CONSTRAINT "StudentBooking_hold_expiry_check" CHECK (status <> 'HOLD' OR "holdExpiresAt" IS NOT NULL)
);

CREATE UNIQUE INDEX "StudentBooking_eventId_studentId_idempotencyKey_key" ON "StudentBooking"("eventId", "studentId", "idempotencyKey");
CREATE UNIQUE INDEX "StudentBooking_reference_key" ON "StudentBooking"(reference);
CREATE INDEX "StudentBooking_eventId_studentId_status_idx" ON "StudentBooking"("eventId", "studentId", status);
CREATE INDEX "StudentBooking_bedId_startsAt_endsAt_status_idx" ON "StudentBooking"("bedId", "startsAt", "endsAt", status);
CREATE INDEX "StudentBooking_status_holdExpiresAt_idx" ON "StudentBooking"(status, "holdExpiresAt");

CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_no_overlapping_active_bed_claims"
  EXCLUDE USING gist ("bedId" WITH =, tsrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE (status IN ('HOLD', 'CONFIRMED'));

CREATE TABLE "BookingWaitlistEntry" (
  id TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  category TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "removedAt" TIMESTAMP(3),
  CONSTRAINT "BookingWaitlistEntry_pkey" PRIMARY KEY (id),
  CONSTRAINT "BookingWaitlistEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BookingWaitlistEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"(id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BookingWaitlistEntry_eventId_studentId_key" ON "BookingWaitlistEntry"("eventId", "studentId");
CREATE INDEX "BookingWaitlistEntry_eventId_category_removedAt_createdAt_idx" ON "BookingWaitlistEntry"("eventId", category, "removedAt", "createdAt");

CREATE TABLE "StudentBookingHistory" (
  id TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "actorId" TEXT,
  "from" "StudentBookingStatus",
  "to" "StudentBookingStatus" NOT NULL,
  reason TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudentBookingHistory_pkey" PRIMARY KEY (id),
  CONSTRAINT "StudentBookingHistory_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StudentBookingHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "StudentBookingHistory_bookingId_createdAt_idx" ON "StudentBookingHistory"("bookingId", "createdAt");

COMMIT;
