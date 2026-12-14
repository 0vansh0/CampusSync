-- Legacy collective booking schema removal.
-- Run the companion export script against an explicitly authorized source first.
-- Individual StudentBooking rows, beds, allocations and reservation history remain.

BEGIN;

-- Preserve each booking and its current authoritative status while removing only
-- the legacy links to collective group/proposal metadata.
ALTER TABLE "StudentBooking" DROP CONSTRAINT IF EXISTS "StudentBooking_groupId_fkey";
ALTER TABLE "StudentBooking" DROP CONSTRAINT IF EXISTS "StudentBooking_proposalId_fkey";
ALTER TABLE "StudentBooking" DROP COLUMN IF EXISTS "groupId";
ALTER TABLE "StudentBooking" DROP COLUMN IF EXISTS "proposalId";

DROP TABLE IF EXISTS "GroupBookingConsent";
DROP TABLE IF EXISTS "ProposedBedAssignment";
DROP TABLE IF EXISTS "RoommateGroupPreference";
DROP TABLE IF EXISTS "GroupInvitation";
DROP TABLE IF EXISTS "GroupMembership";
DROP TABLE IF EXISTS "GroupBookingProposal";
DROP TABLE IF EXISTS "RoommateGroup";

DROP TYPE IF EXISTS "GroupConsentDecision";
DROP TYPE IF EXISTS "GroupProposalStatus";
DROP TYPE IF EXISTS "GroupInvitationType";
DROP TYPE IF EXISTS "GroupInvitationStatus";
DROP TYPE IF EXISTS "GroupMemberStatus";
DROP TYPE IF EXISTS "RoommateGroupStatus";

ALTER TABLE "ImmersionPhase" DROP COLUMN IF EXISTS "groupOpen";
ALTER TABLE "ImmersionPhase" DROP COLUMN IF EXISTS "groupClose";

UPDATE "BookingPolicy"
SET "settings" = "settings" - 'groups' - 'maxGroupSize'
WHERE "settings" ? 'groups' OR "settings" ? 'maxGroupSize';

UPDATE "ImmersionPhase"
SET "policy" = "policy" - 'groups' - 'maxGroupSize'
WHERE "policy" ? 'groups' OR "policy" ? 'maxGroupSize';

UPDATE "ImmersionEvent"
SET "draft" = jsonb_set("draft", '{policy}', ("draft"->'policy') - 'groups' - 'maxGroupSize')
WHERE jsonb_typeof("draft"->'policy') = 'object'
  AND (("draft"->'policy') ? 'groups' OR ("draft"->'policy') ? 'maxGroupSize');

COMMIT;
