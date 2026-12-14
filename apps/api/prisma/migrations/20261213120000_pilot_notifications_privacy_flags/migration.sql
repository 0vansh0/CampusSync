ALTER TYPE "CommunicationChannel" ADD VALUE IF NOT EXISTS 'PUSH';

ALTER TABLE "CommunicationPreference"
  ADD COLUMN "pushConsentAt" TIMESTAMPTZ(3),
  ADD COLUMN "pushEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CommunicationConsentEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "channel" VARCHAR(16) NOT NULL,
  "enabled" BOOLEAN NOT NULL,
  "consentedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source" VARCHAR(32) NOT NULL DEFAULT 'student-profile',
  CONSTRAINT "CommunicationConsentEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunicationConsentEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CommunicationConsentEvent_userId_consentedAt_idx" ON "CommunicationConsentEvent"("userId", "consentedAt");

CREATE TABLE "PushSubscription" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "preferenceId" TEXT NOT NULL,
  "endpointHash" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" VARCHAR(256) NOT NULL,
  "auth" VARCHAR(128) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PushSubscription_preferenceId_fkey" FOREIGN KEY ("preferenceId") REFERENCES "CommunicationPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PushSubscription_endpointHash_key" ON "PushSubscription"("endpointHash");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

CREATE TABLE "FeatureFlag" (
  "id" TEXT NOT NULL,
  "scopeKey" VARCHAR(220) NOT NULL,
  "flagKey" VARCHAR(80) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "role" "Role",
  "hostelId" TEXT,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FeatureFlag_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FeatureFlag_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeatureFlag_scopeKey_key" ON "FeatureFlag"("scopeKey");
CREATE INDEX "FeatureFlag_flagKey_hostelId_role_idx" ON "FeatureFlag"("flagKey", "hostelId", "role");

CREATE TABLE "PilotTelemetry" (
  "id" TEXT NOT NULL,
  "hostelId" TEXT,
  "kind" VARCHAR(40) NOT NULL,
  "durationMs" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotTelemetry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PilotTelemetry_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "PilotTelemetry_durationMs_check" CHECK ("durationMs" IS NULL OR ("durationMs" >= 0 AND "durationMs" <= 86400000))
);
CREATE INDEX "PilotTelemetry_kind_createdAt_idx" ON "PilotTelemetry"("kind", "createdAt");
CREATE INDEX "PilotTelemetry_hostelId_kind_createdAt_idx" ON "PilotTelemetry"("hostelId", "kind", "createdAt");

CREATE TABLE "StudentPrivacyRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMPTZ(3),
  "decisionNote" VARCHAR(500),
  CONSTRAINT "StudentPrivacyRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudentPrivacyRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StudentPrivacyRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "StudentPrivacyRequest_status_requestedAt_idx" ON "StudentPrivacyRequest"("status", "requestedAt");
CREATE INDEX "StudentPrivacyRequest_userId_requestedAt_idx" ON "StudentPrivacyRequest"("userId", "requestedAt");
