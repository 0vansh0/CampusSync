CREATE TABLE "WorkerHeartbeat" (
    "id" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "heartbeatAt" TIMESTAMPTZ(3) NOT NULL,
    "lastJobSuccessAt" TIMESTAMPTZ(3),
    "lastFailureCode" TEXT,
    "status" TEXT NOT NULL,
    "leaseUntil" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "WorkerHeartbeat_pkey" PRIMARY KEY ("id")
);

INSERT INTO "WorkerHeartbeat" ("id", "instanceId", "startedAt", "heartbeatAt", "status", "leaseUntil")
VALUES ('background', 'unclaimed', NOW(), NOW(), 'STOPPED', NOW() - INTERVAL '1 second');
