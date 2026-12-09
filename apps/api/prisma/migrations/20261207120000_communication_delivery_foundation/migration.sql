CREATE TYPE "CommunicationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS', 'WHATSAPP');
CREATE TYPE "CommunicationDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED');

CREATE TABLE "CommunicationPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "emailVerifiedAt" TIMESTAMPTZ(3),
  "phoneVerifiedAt" TIMESTAMPTZ(3),
  "emailConsentAt" TIMESTAMPTZ(3),
  "smsConsentAt" TIMESTAMPTZ(3),
  "whatsappConsentAt" TIMESTAMPTZ(3),
  "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
  "smsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "CommunicationPreference_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunicationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CommunicationPreference_userId_key" ON "CommunicationPreference"("userId");

CREATE TABLE "NotificationDelivery" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "channel" "CommunicationChannel" NOT NULL,
  "status" "CommunicationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "provider" TEXT,
  "providerMessageId" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claimedAt" TIMESTAMPTZ(3),
  "sentAt" TIMESTAMPTZ(3),
  "deliveredAt" TIMESTAMPTZ(3),
  "readAt" TIMESTAMPTZ(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NotificationDelivery_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "NotificationDelivery_notificationId_channel_key" ON "NotificationDelivery"("notificationId", "channel");
CREATE INDEX "NotificationDelivery_status_availableAt_idx" ON "NotificationDelivery"("status", "availableAt");
CREATE INDEX "NotificationDelivery_provider_providerMessageId_idx" ON "NotificationDelivery"("provider", "providerMessageId");

-- Transactional delivery record creation: every recipient-scoped in-app notice
-- carries durable per-channel delivery state in the same PostgreSQL transaction.
CREATE FUNCTION "createNotificationDeliveryRecords"() RETURNS trigger AS $$
DECLARE
  preference "CommunicationPreference"%ROWTYPE;
  recipient_phone TEXT;
BEGIN
  SELECT * INTO preference FROM "CommunicationPreference" WHERE "userId" = NEW."userId";
  SELECT "deskPhone" INTO recipient_phone FROM "User" WHERE "id" = NEW."userId";
  INSERT INTO "NotificationDelivery" ("id", "notificationId", "channel", "status", "availableAt", "sentAt", "createdAt", "updatedAt")
  SELECT md5(NEW."id" || ':' || channel::text), NEW."id", channel,
    CASE WHEN channel = 'IN_APP' THEN 'SENT'::"CommunicationDeliveryStatus"
      WHEN allowed THEN 'PENDING'::"CommunicationDeliveryStatus" ELSE 'SUPPRESSED'::"CommunicationDeliveryStatus" END,
    CURRENT_TIMESTAMP, CASE WHEN channel = 'IN_APP' THEN CURRENT_TIMESTAMP ELSE NULL END, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM (VALUES
    ('IN_APP'::"CommunicationChannel", true),
    ('EMAIL'::"CommunicationChannel", COALESCE(preference."emailEnabled" AND preference."emailConsentAt" IS NOT NULL AND preference."emailVerifiedAt" IS NOT NULL, false)),
    ('SMS'::"CommunicationChannel", COALESCE(preference."smsEnabled" AND preference."smsConsentAt" IS NOT NULL AND preference."phoneVerifiedAt" IS NOT NULL AND recipient_phone IS NOT NULL, false)),
    ('WHATSAPP'::"CommunicationChannel", COALESCE(preference."whatsappEnabled" AND preference."whatsappConsentAt" IS NOT NULL AND preference."phoneVerifiedAt" IS NOT NULL AND recipient_phone IS NOT NULL, false))
  ) AS channels(channel, allowed)
  ON CONFLICT ("notificationId", "channel") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Notification_createDeliveryRecords"
AFTER INSERT ON "Notification"
FOR EACH ROW EXECUTE FUNCTION "createNotificationDeliveryRecords"();
