BEGIN;

CREATE TYPE "TurnoverState" AS ENUM (
  'CHECKOUT_PENDING', 'VACATED', 'CLEANING_REQUIRED', 'CLEANING_IN_PROGRESS',
  'INSPECTION_PENDING', 'READY', 'MAINTENANCE_REQUIRED', 'BLOCKED'
);

ALTER TABLE "StudentProfile" ADD COLUMN "specializationCode" TEXT;
ALTER TABLE "StudentAcademicHistory" ADD COLUMN "specializationCode" TEXT;

CREATE TABLE "ImmersionPhase" (
  id TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  name TEXT NOT NULL,
  number INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status "ImmersionStatus" NOT NULL DEFAULT 'DRAFT',
  "accommodationStart" TIMESTAMPTZ(3) NOT NULL,
  "accommodationEnd" TIMESTAMPTZ(3) NOT NULL,
  "bookingOpen" TIMESTAMPTZ(3), "bookingClose" TIMESTAMPTZ(3),
  "groupOpen" TIMESTAMPTZ(3), "groupClose" TIMESTAMPTZ(3),
  "registrationOpen" TIMESTAMPTZ(3), "registrationDeadline" TIMESTAMPTZ(3),
  "checkInOpen" TIMESTAMPTZ(3), "checkInClose" TIMESTAMPTZ(3),
  "checkoutDeadline" TIMESTAMPTZ(3),
  "turnoverBufferMinutes" INTEGER NOT NULL DEFAULT 0,
  instructions TEXT NOT NULL DEFAULT '',
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "publishedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  CONSTRAINT "ImmersionPhase_pkey" PRIMARY KEY (id),
  CONSTRAINT "ImmersionPhase_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ImmersionPhase_dates_check" CHECK ("accommodationStart" < "accommodationEnd"),
  CONSTRAINT "ImmersionPhase_turnover_buffer_check" CHECK ("turnoverBufferMinutes" >= 0)
);
CREATE UNIQUE INDEX "ImmersionPhase_eventId_number_key" ON "ImmersionPhase"("eventId", number);
CREATE UNIQUE INDEX "ImmersionPhase_eventId_name_key" ON "ImmersionPhase"("eventId", name);
CREATE INDEX "ImmersionPhase_eventId_status_accommodationStart_idx" ON "ImmersionPhase"("eventId", status, "accommodationStart");
CREATE INDEX "ImmersionPhase_status_bookingOpen_bookingClose_idx" ON "ImmersionPhase"(status, "bookingOpen", "bookingClose");

CREATE TABLE "PhaseEligibility" (
  "phaseId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  state "EligibilityStatus" NOT NULL,
  reason TEXT NOT NULL,
  manual BOOLEAN NOT NULL DEFAULT false,
  snapshot JSONB NOT NULL,
  "evaluatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT "PhaseEligibility_pkey" PRIMARY KEY ("phaseId", "studentId"),
  CONSTRAINT "PhaseEligibility_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PhaseEligibility_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"(id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PhaseEligibility_phaseId_state_idx" ON "PhaseEligibility"("phaseId", state);
CREATE INDEX "PhaseEligibility_studentId_state_idx" ON "PhaseEligibility"("studentId", state);

CREATE TABLE "PhaseRegistration" (
  "phaseId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  attendance "AttendanceStatus" NOT NULL DEFAULT 'UNDECIDED',
  accommodation BOOLEAN NOT NULL DEFAULT false,
  arrival TIMESTAMPTZ(3), departure TIMESTAMPTZ(3), request TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PhaseRegistration_pkey" PRIMARY KEY ("phaseId", "studentId"),
  CONSTRAINT "PhaseRegistration_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PhaseRegistration_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PhaseRegistration_dates_check" CHECK (arrival IS NULL OR departure IS NULL OR arrival < departure)
);
CREATE INDEX "PhaseRegistration_phaseId_attendance_accommodation_idx" ON "PhaseRegistration"("phaseId", attendance, accommodation);

CREATE TABLE "PhaseBedAllocation" (
  id TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "bedId" TEXT NOT NULL,
  category TEXT NOT NULL,
  pool "InventoryPool" NOT NULL DEFAULT 'GENERAL',
  active BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT "PhaseBedAllocation_pkey" PRIMARY KEY (id),
  CONSTRAINT "PhaseBedAllocation_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PhaseBedAllocation_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PhaseBedAllocation_dates_check" CHECK ("startsAt" < "endsAt")
);
CREATE UNIQUE INDEX "PhaseBedAllocation_phaseId_bedId_key" ON "PhaseBedAllocation"("phaseId", "bedId");
CREATE INDEX "PhaseBedAllocation_phaseId_active_pool_category_idx" ON "PhaseBedAllocation"("phaseId", active, pool, category);
CREATE INDEX "PhaseBedAllocation_bedId_active_idx" ON "PhaseBedAllocation"("bedId", active);

CREATE OR REPLACE FUNCTION campussync_validate_phase_allocation_period() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.active AND NOT EXISTS (
    SELECT 1 FROM "ImmersionPhase" p WHERE p.id = NEW."phaseId"
      AND p."accommodationStart" = NEW."startsAt" AND p."accommodationEnd" = NEW."endsAt"
  ) THEN
    RAISE EXCEPTION 'phase allocation dates must match its phase accommodation interval' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PhaseBedAllocation_period_guard"
  BEFORE INSERT OR UPDATE OF "phaseId", active, "startsAt", "endsAt"
  ON "PhaseBedAllocation" FOR EACH ROW EXECUTE FUNCTION campussync_validate_phase_allocation_period();

CREATE OR REPLACE FUNCTION campussync_prevent_allocated_phase_period_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."accommodationStart", NEW."accommodationEnd") IS DISTINCT FROM (OLD."accommodationStart", OLD."accommodationEnd")
    AND EXISTS (SELECT 1 FROM "PhaseBedAllocation" a WHERE a."phaseId" = OLD.id AND a.active) THEN
    RAISE EXCEPTION 'remove active phase allocations before changing the accommodation interval' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ImmersionPhase_period_guard"
  BEFORE UPDATE OF "accommodationStart", "accommodationEnd" ON "ImmersionPhase"
  FOR EACH ROW EXECUTE FUNCTION campussync_prevent_allocated_phase_period_change();

CREATE TABLE "TurnoverPlan" (
  id TEXT NOT NULL,
  "fromPhaseId" TEXT NOT NULL,
  "toPhaseId" TEXT NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "TurnoverPlan_pkey" PRIMARY KEY (id),
  CONSTRAINT "TurnoverPlan_fromPhaseId_fkey" FOREIGN KEY ("fromPhaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TurnoverPlan_toPhaseId_fkey" FOREIGN KEY ("toPhaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TurnoverPlan_dates_check" CHECK ("startsAt" < "endsAt"),
  CONSTRAINT "TurnoverPlan_phases_check" CHECK ("fromPhaseId" <> "toPhaseId")
);
CREATE UNIQUE INDEX "TurnoverPlan_fromPhaseId_toPhaseId_key" ON "TurnoverPlan"("fromPhaseId", "toPhaseId");
CREATE INDEX "TurnoverPlan_startsAt_endsAt_idx" ON "TurnoverPlan"("startsAt", "endsAt");

CREATE TABLE "TurnoverTask" (
  id TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "roomId" TEXT,
  "bedId" TEXT,
  state "TurnoverState" NOT NULL DEFAULT 'CHECKOUT_PENDING',
  reason TEXT,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT "TurnoverTask_pkey" PRIMARY KEY (id),
  CONSTRAINT "TurnoverTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TurnoverPlan"(id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TurnoverTask_planId_state_idx" ON "TurnoverTask"("planId", state);
CREATE INDEX "TurnoverTask_roomId_state_idx" ON "TurnoverTask"("roomId", state);

ALTER TABLE "StudentBooking" ADD COLUMN "phaseId" TEXT;
ALTER TABLE "RoommateGroup" ADD COLUMN "phaseId" TEXT;
ALTER TABLE "BookingWaitlistEntry" ADD COLUMN "phaseId" TEXT;
ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RoommateGroup" ADD CONSTRAINT "RoommateGroup_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BookingWaitlistEntry" ADD CONSTRAINT "BookingWaitlistEntry_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StudentBooking_phaseId_studentId_status_idx" ON "StudentBooking"("phaseId", "studentId", status);
CREATE INDEX "RoommateGroup_phaseId_status_lastActivityAt_idx" ON "RoommateGroup"("phaseId", status, "lastActivityAt");
CREATE INDEX "BookingWaitlistEntry_phaseId_category_removedAt_createdAt_idx" ON "BookingWaitlistEntry"("phaseId", category, "removedAt", "createdAt");

-- Add one backward-compatible phase for every existing parent event. Legacy timestamps
-- are interpreted as UTC wall-clock values; no existing source timestamp is rewritten.
INSERT INTO "ImmersionPhase" (
  id, "eventId", name, number, description, status,
  "accommodationStart", "accommodationEnd", "bookingOpen", "bookingClose",
  "registrationDeadline", "checkInOpen", "checkInClose", instructions,
  "createdAt", "updatedAt", "publishedAt"
)
SELECT 'legacy-phase-' || e.id, e.id, 'Legacy phase', 1,
  'Backfilled from the existing immersion record.', e.status,
  COALESCE(e."accommodationStart", e."startsAt") AT TIME ZONE 'UTC',
  COALESCE(e."accommodationEnd", e."endsAt") AT TIME ZONE 'UTC',
  e."bookingOpen" AT TIME ZONE 'UTC', e."bookingClose" AT TIME ZONE 'UTC',
  e."registrationDeadline" AT TIME ZONE 'UTC', e."checkInOpen" AT TIME ZONE 'UTC', e."checkInClose" AT TIME ZONE 'UTC',
  e.instructions, now(), now(), CASE WHEN e."releasedAt" IS NOT NULL THEN e."releasedAt" AT TIME ZONE 'UTC' ELSE NULL END
FROM "ImmersionEvent" e
WHERE NOT EXISTS (SELECT 1 FROM "ImmersionPhase" p WHERE p."eventId" = e.id);

UPDATE "StudentBooking" b SET "phaseId" = 'legacy-phase-' || b."eventId" WHERE "phaseId" IS NULL;
UPDATE "RoommateGroup" g SET "phaseId" = 'legacy-phase-' || g."eventId" WHERE "phaseId" IS NULL;
UPDATE "BookingWaitlistEntry" w SET "phaseId" = 'legacy-phase-' || w."eventId" WHERE "phaseId" IS NULL;

INSERT INTO "PhaseBedAllocation" (id,"phaseId","bedId",category,pool,active,"startsAt","endsAt","createdAt")
SELECT 'legacy-allocation-' || a.id, 'legacy-phase-' || a."eventId", a."bedId", a.category, a.pool, a.active,
  a."startsAt" AT TIME ZONE 'UTC', a."endsAt" AT TIME ZONE 'UTC', a."createdAt" AT TIME ZONE 'UTC'
FROM "ImmersionBedAllocation" a
ON CONFLICT ("phaseId","bedId") DO NOTHING;

-- Releasing the same physical bed into overlapping phases is prohibited at the database layer.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "PhaseBedAllocation" ADD CONSTRAINT "PhaseBedAllocation_no_overlapping_active_bed_allocations"
  EXCLUDE USING gist ("bedId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE (active);

-- Preserve the existing event-level ledger while phase-aware paths are being migrated.
-- Cross-ledger checks protect separate events; rows duplicated into their own legacy phase
-- are intentionally treated as the same historical claim.
CREATE OR REPLACE FUNCTION campussync_guard_phase_legacy_bed_overlap() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  phase_event_id TEXT;
BEGIN
  IF NOT NEW.active THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW."bedId", 5183));
  SELECT "eventId" INTO phase_event_id FROM "ImmersionPhase" WHERE id = NEW."phaseId";
  IF EXISTS (
    SELECT 1 FROM "ImmersionBedAllocation" a
    WHERE a."bedId" = NEW."bedId" AND a.active
      AND (a."eventId" <> phase_event_id OR NEW."id" <> ('legacy-allocation-' || a.id))
      AND tstzrange(a."startsAt" AT TIME ZONE 'UTC', a."endsAt" AT TIME ZONE 'UTC', '[)')
        && tstzrange(NEW."startsAt", NEW."endsAt", '[)')
  ) THEN
    RAISE EXCEPTION 'bed allocation overlaps a legacy immersion allocation' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PhaseBedAllocation_legacy_overlap_guard"
  BEFORE INSERT OR UPDATE OF "bedId", "phaseId", active, "startsAt", "endsAt"
  ON "PhaseBedAllocation" FOR EACH ROW EXECUTE FUNCTION campussync_guard_phase_legacy_bed_overlap();

CREATE OR REPLACE FUNCTION campussync_guard_legacy_phase_bed_overlap() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW.active THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW."bedId", 5183));
  IF EXISTS (
    SELECT 1 FROM "PhaseBedAllocation" a JOIN "ImmersionPhase" p ON p.id = a."phaseId"
    WHERE a."bedId" = NEW."bedId" AND a.active
      AND (p."eventId" <> NEW."eventId" OR a.id <> ('legacy-allocation-' || NEW.id))
      AND tstzrange(a."startsAt", a."endsAt", '[)')
        && tstzrange(NEW."startsAt" AT TIME ZONE 'UTC', NEW."endsAt" AT TIME ZONE 'UTC', '[)')
  ) THEN
    RAISE EXCEPTION 'legacy immersion allocation overlaps a phase allocation' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ImmersionBedAllocation_phase_overlap_guard"
  BEFORE INSERT OR UPDATE OF "bedId", "eventId", active, "startsAt", "endsAt"
  ON "ImmersionBedAllocation" FOR EACH ROW EXECUTE FUNCTION campussync_guard_legacy_phase_bed_overlap();

COMMIT;
