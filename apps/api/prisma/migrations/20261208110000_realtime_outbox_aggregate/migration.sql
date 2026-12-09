ALTER TABLE "RealtimeOutbox" ADD COLUMN "aggregateId" TEXT;

CREATE INDEX "RealtimeOutbox_type_aggregateId_idx"
ON "RealtimeOutbox"("type", "aggregateId");
