CREATE TABLE "RealtimeOutbox" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "phaseId" TEXT,
    "hostelId" TEXT,
    "instituteId" TEXT NOT NULL,
    "userId" TEXT,
    "category" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMPTZ(3),
    "publishedAt" TIMESTAMPTZ(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    CONSTRAINT "RealtimeOutbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RealtimeOutbox_publishedAt_availableAt_lockedUntil_createdAt_idx"
ON "RealtimeOutbox"("publishedAt", "availableAt", "lockedUntil", "createdAt");

CREATE INDEX "RealtimeOutbox_eventId_createdAt_idx"
ON "RealtimeOutbox"("eventId", "createdAt");
