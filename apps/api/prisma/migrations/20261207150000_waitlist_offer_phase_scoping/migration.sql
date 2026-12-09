-- A bed can have independent non-overlapping allocations in different phases.
-- Pending offers must be unique within a phase, not globally across the immersion.
DROP INDEX IF EXISTS "WaitlistOffer_active_bed_key";
CREATE UNIQUE INDEX "WaitlistOffer_active_phase_bed_key"
  ON "WaitlistOffer"("phaseId", "bedId")
  WHERE "status" = 'PENDING';
