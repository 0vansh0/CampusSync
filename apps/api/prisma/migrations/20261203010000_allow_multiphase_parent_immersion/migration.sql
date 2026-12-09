-- Multi-phase parent events describe a shared programme set; the child phases
-- carry the authoritative programme, specialization and semester eligibility.
ALTER TABLE "ImmersionEvent" DROP CONSTRAINT "ImmersionEvent_release_dates";
ALTER TABLE "ImmersionEvent" ADD CONSTRAINT "ImmersionEvent_release_dates" CHECK ("releasedAt" IS NULL OR (
  "academicSessionId" IS NOT NULL AND "registrationDeadline" IS NOT NULL
  AND "bookingOpen" IS NOT NULL AND "bookingClose" IS NOT NULL AND "checkInOpen" IS NOT NULL AND "checkInClose" IS NOT NULL
  AND "accommodationStart" IS NOT NULL AND "accommodationEnd" IS NOT NULL
  AND "accommodationStart" <= "startsAt" AND "startsAt" < "endsAt" AND "endsAt" <= "accommodationEnd"
  AND "registrationDeadline" <= "bookingOpen" AND "bookingOpen" < "bookingClose"
  AND "bookingClose" <= "checkInOpen" AND "checkInOpen" < "checkInClose" AND "checkInClose" <= "endsAt"));
