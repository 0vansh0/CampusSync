ALTER TABLE "SupportTicket"
  ADD COLUMN "studentRequestedPriority" INTEGER,
  ADD COLUMN "issueLocationType" VARCHAR(30),
  ADD COLUMN "issueLocationDescription" VARCHAR(240),
  ADD COLUMN "issueHostelName" VARCHAR(120),
  ADD COLUMN "issueBlockName" VARCHAR(120),
  ADD COLUMN "issueFloorLabel" VARCHAR(80),
  ADD COLUMN "issueRoomNumber" VARCHAR(80),
  ADD COLUMN "issueBedLabel" VARCHAR(80),
  ADD COLUMN "issueAdmissionState" VARCHAR(40),
  ADD COLUMN "departmentId" TEXT;

CREATE TYPE "MaintenanceTaskStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_STUDENT', 'ESCALATED', 'RESOLVED', 'CANCELLED');

CREATE TABLE "MaintenanceDepartment" (
  "id" TEXT NOT NULL,
  "instituteId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "categories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "MaintenanceDepartment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MaintenanceDepartment_instituteId_fkey" FOREIGN KEY ("instituteId") REFERENCES "Institute"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MaintenanceDepartment_instituteId_code_key" ON "MaintenanceDepartment"("instituteId", "code");
CREATE INDEX "MaintenanceDepartment_instituteId_active_idx" ON "MaintenanceDepartment"("instituteId", "active");

ALTER TABLE "StaffProfile" ADD COLUMN "departmentId" TEXT;
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "MaintenanceDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "MaintenanceDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "SupportAttachment" (
  "id" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "mediaType" VARCHAR(40) NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupportAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SupportAttachment_storageKey_key" ON "SupportAttachment"("storageKey");
CREATE INDEX "SupportAttachment_ticketId_createdAt_idx" ON "SupportAttachment"("ticketId", "createdAt");

CREATE TABLE "MaintenanceTask" (
  "id" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "departmentId" TEXT,
  "assignedStaffId" TEXT,
  "status" "MaintenanceTaskStatus" NOT NULL DEFAULT 'OPEN',
  "priority" INTEGER NOT NULL DEFAULT 2,
  "dueAt" TIMESTAMPTZ(3),
  "startedAt" TIMESTAMPTZ(3),
  "resolvedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "MaintenanceTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MaintenanceTask_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MaintenanceTask_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "MaintenanceDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "MaintenanceTask_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "StaffProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MaintenanceTask_ticketId_key" ON "MaintenanceTask"("ticketId");
CREATE INDEX "MaintenanceTask_departmentId_status_priority_createdAt_idx" ON "MaintenanceTask"("departmentId", "status", "priority", "createdAt");
CREATE INDEX "MaintenanceTask_assignedStaffId_status_dueAt_idx" ON "MaintenanceTask"("assignedStaffId", "status", "dueAt");
