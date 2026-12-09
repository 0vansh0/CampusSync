-- One active roommate group per student and immersion, enforced under concurrent writes.
CREATE UNIQUE INDEX "RoommateGroup_id_eventId_key"
  ON "RoommateGroup" ("id", "eventId");

ALTER TABLE "GroupBookingProposal"
  ADD CONSTRAINT "GroupBookingProposal_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "ImmersionEvent" ("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProposedBedAssignment"
  ADD CONSTRAINT "ProposedBedAssignment_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "StudentProfile" ("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GroupMembership"
  DROP CONSTRAINT "GroupMembership_groupId_fkey";
ALTER TABLE "GroupMembership"
  ADD CONSTRAINT "GroupMembership_groupId_eventId_fkey"
  FOREIGN KEY ("groupId", "eventId") REFERENCES "RoommateGroup" ("id", "eventId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "GroupMembership_one_active_per_event_student"
  ON "GroupMembership" ("eventId", "studentId")
  WHERE status = 'ACTIVE';
