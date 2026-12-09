ALTER TABLE "KeyCustody" ADD COLUMN "idempotencyKey" TEXT;
CREATE UNIQUE INDEX "KeyCustody_idempotencyKey_key" ON "KeyCustody"("idempotencyKey");
