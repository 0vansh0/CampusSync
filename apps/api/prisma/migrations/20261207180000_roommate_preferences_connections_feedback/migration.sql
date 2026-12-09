CREATE TABLE "RoommatePreference" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sleepSchedule" TEXT,
    "studyEnvironment" TEXT,
    "communication" TEXT,
    "cleanliness" TEXT,
    "socialInteraction" TEXT,
    "roomTemperature" TEXT,
    "discoveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoommatePreference_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StudentProfile_verification_academicStatus_accommodationCategory_idx" ON "StudentProfile"("verification","academicStatus","accommodationCategory");
CREATE UNIQUE INDEX "RoommatePreference_studentId_key" ON "RoommatePreference"("studentId");
CREATE INDEX "RoommatePreference_discoveryEnabled_updatedAt_idx" ON "RoommatePreference"("discoveryEnabled","updatedAt");
ALTER TABLE "RoommatePreference" ADD CONSTRAINT "RoommatePreference_values_check" CHECK (
  ("sleepSchedule" IS NULL OR "sleepSchedule" IN ('EARLY','NIGHT_OWL','FLEXIBLE','NO_PREFERENCE')) AND
  ("studyEnvironment" IS NULL OR "studyEnvironment" IN ('QUIET','SOCIAL','FLEXIBLE','NO_PREFERENCE')) AND
  ("communication" IS NULL OR "communication" IN ('HINDI','ENGLISH','BOTH','OTHER','NO_PREFERENCE')) AND
  ("cleanliness" IS NULL OR "cleanliness" IN ('VERY_TIDY','NEAT','FLEXIBLE','NO_PREFERENCE')) AND
  ("socialInteraction" IS NULL OR "socialInteraction" IN ('QUIET','FRIENDLY','VERY_SOCIAL','FLEXIBLE','NO_PREFERENCE')) AND
  ("roomTemperature" IS NULL OR "roomTemperature" IN ('COOL','NEUTRAL','WARM','FLEXIBLE','NO_PREFERENCE'))
);
ALTER TABLE "RoommatePreference" ADD CONSTRAINT "RoommatePreference_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RoommateConnection" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "leftStudentId" TEXT NOT NULL,
    "rightStudentId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "respondedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "respondedAt" TIMESTAMPTZ(3),
    CONSTRAINT "RoommateConnection_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoommateConnection_no_self_check" CHECK ("leftStudentId" <> "rightStudentId"),
    CONSTRAINT "RoommateConnection_status_check" CHECK ("status" IN ('PENDING','ACCEPTED','DECLINED','CANCELLED','REMOVED','BLOCKED')),
    CONSTRAINT "RoommateConnection_requester_participant_check" CHECK ("requestedById" IN ("leftStudentId","rightStudentId")),
    CONSTRAINT "RoommateConnection_responder_participant_check" CHECK ("respondedById" IS NULL OR "respondedById" IN ("leftStudentId","rightStudentId"))
);
CREATE UNIQUE INDEX "RoommateConnection_phaseId_leftStudentId_rightStudentId_key" ON "RoommateConnection"("phaseId","leftStudentId","rightStudentId");
CREATE INDEX "RoommateConnection_leftStudentId_status_updatedAt_idx" ON "RoommateConnection"("leftStudentId","status","updatedAt");
CREATE INDEX "RoommateConnection_rightStudentId_status_updatedAt_idx" ON "RoommateConnection"("rightStudentId","status","updatedAt");
ALTER TABLE "RoommateConnection" ADD CONSTRAINT "RoommateConnection_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateConnection" ADD CONSTRAINT "RoommateConnection_leftStudentId_fkey" FOREIGN KEY ("leftStudentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateConnection" ADD CONSTRAINT "RoommateConnection_rightStudentId_fkey" FOREIGN KEY ("rightStudentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateConnection" ADD CONSTRAINT "RoommateConnection_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateConnection" ADD CONSTRAINT "RoommateConnection_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "RoommateConnectionHistory" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "actorStudentId" TEXT NOT NULL,
    "fromStatus" VARCHAR(20),
    "toStatus" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoommateConnectionHistory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoommateConnectionHistory_status_check" CHECK (("fromStatus" IS NULL OR "fromStatus" IN ('PENDING','ACCEPTED','DECLINED','CANCELLED','REMOVED','BLOCKED')) AND "toStatus" IN ('PENDING','ACCEPTED','DECLINED','CANCELLED','REMOVED','BLOCKED'))
);
CREATE INDEX "RoommateConnectionHistory_connectionId_createdAt_idx" ON "RoommateConnectionHistory"("connectionId","createdAt");
CREATE INDEX "RoommateConnectionHistory_actorStudentId_createdAt_idx" ON "RoommateConnectionHistory"("actorStudentId","createdAt");
ALTER TABLE "RoommateConnectionHistory" ADD CONSTRAINT "RoommateConnectionHistory_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "RoommateConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateConnectionHistory" ADD CONSTRAINT "RoommateConnectionHistory_actorStudentId_fkey" FOREIGN KEY ("actorStudentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "RoommateBlock" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoommateBlock_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoommateBlock_no_self_check" CHECK ("blockerId" <> "blockedId")
);
CREATE UNIQUE INDEX "RoommateBlock_blockerId_blockedId_key" ON "RoommateBlock"("blockerId","blockedId");
CREATE INDEX "RoommateBlock_blockedId_blockerId_idx" ON "RoommateBlock"("blockedId","blockerId");
ALTER TABLE "RoommateBlock" ADD CONSTRAINT "RoommateBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateBlock" ADD CONSTRAINT "RoommateBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RoommateReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "details" VARCHAR(2000),
    "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "RoommateReport_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoommateReport_no_self_check" CHECK ("reporterId" <> "subjectId"),
    CONSTRAINT "RoommateReport_status_check" CHECK ("status" IN ('OPEN','REVIEWING','CLOSED'))
);
CREATE INDEX "RoommateReport_status_createdAt_idx" ON "RoommateReport"("status","createdAt");
CREATE INDEX "RoommateReport_reporterId_createdAt_idx" ON "RoommateReport"("reporterId","createdAt");
ALTER TABLE "RoommateReport" ADD CONSTRAINT "RoommateReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoommateReport" ADD CONSTRAINT "RoommateReport_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "StayFeedback" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "onlineBooking" INTEGER,
    "checkIn" INTEGER,
    "cleanliness" INTEGER,
    "roomFacilities" INTEGER,
    "utilities" INTEGER,
    "staffAssistance" INTEGER,
    "issueResolution" INTEGER,
    "overallExperience" INTEGER,
    "notApplicable" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "recommendation" INTEGER,
    "comments" VARCHAR(2000),
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "StayFeedback_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StayFeedback_bookingId_key" UNIQUE ("bookingId"),
    CONSTRAINT "StayFeedback_rating_check" CHECK (
      ("onlineBooking" IS NULL OR "onlineBooking" BETWEEN 1 AND 5) AND
      ("checkIn" IS NULL OR "checkIn" BETWEEN 1 AND 5) AND
      ("cleanliness" IS NULL OR "cleanliness" BETWEEN 1 AND 5) AND
      ("roomFacilities" IS NULL OR "roomFacilities" BETWEEN 1 AND 5) AND
      ("utilities" IS NULL OR "utilities" BETWEEN 1 AND 5) AND
      ("staffAssistance" IS NULL OR "staffAssistance" BETWEEN 1 AND 5) AND
      ("issueResolution" IS NULL OR "issueResolution" BETWEEN 1 AND 5) AND
      ("overallExperience" IS NULL OR "overallExperience" BETWEEN 1 AND 5) AND
      ("recommendation" IS NULL OR "recommendation" BETWEEN 0 AND 10)
    ),
    CONSTRAINT "StayFeedback_not_applicable_check" CHECK (
      (NOT ('onlineBooking'=ANY("notApplicable")) OR "onlineBooking" IS NULL) AND
      (NOT ('checkIn'=ANY("notApplicable")) OR "checkIn" IS NULL) AND
      (NOT ('cleanliness'=ANY("notApplicable")) OR "cleanliness" IS NULL) AND
      (NOT ('roomFacilities'=ANY("notApplicable")) OR "roomFacilities" IS NULL) AND
      (NOT ('utilities'=ANY("notApplicable")) OR "utilities" IS NULL) AND
      (NOT ('staffAssistance'=ANY("notApplicable")) OR "staffAssistance" IS NULL) AND
      (NOT ('issueResolution'=ANY("notApplicable")) OR "issueResolution" IS NULL) AND
      (NOT ('overallExperience'=ANY("notApplicable")) OR "overallExperience" IS NULL)
    )
);
CREATE INDEX "StayFeedback_instituteId_phaseId_submittedAt_idx" ON "StayFeedback"("instituteId","phaseId","submittedAt");
CREATE INDEX "StayFeedback_instituteId_hostelId_submittedAt_idx" ON "StayFeedback"("instituteId","hostelId","submittedAt");
ALTER TABLE "StayFeedback" ADD CONSTRAINT "StayFeedback_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudentBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StayFeedback" ADD CONSTRAINT "StayFeedback_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StayFeedback" ADD CONSTRAINT "StayFeedback_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "ImmersionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StayFeedback" ADD CONSTRAINT "StayFeedback_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StayFeedback" ADD CONSTRAINT "StayFeedback_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
