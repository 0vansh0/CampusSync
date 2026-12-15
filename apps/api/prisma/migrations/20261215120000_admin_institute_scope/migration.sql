ALTER TABLE "User" ADD COLUMN "instituteId" TEXT;

CREATE INDEX "User_instituteId_role_idx" ON "User"("instituteId", "role");

ALTER TABLE "User"
  ADD CONSTRAINT "User_instituteId_fkey"
  FOREIGN KEY ("instituteId") REFERENCES "Institute"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Existing administrators are deliberately not auto-assigned. An authorized owner must
-- map each existing administrator to the institute they administer before admin access.
