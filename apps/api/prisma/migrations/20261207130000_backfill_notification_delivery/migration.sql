INSERT INTO "NotificationDelivery" ("id", "notificationId", "channel", "status", "availableAt", "sentAt", "readAt", "createdAt", "updatedAt")
SELECT md5(n."id" || ':' || channel::text), n."id", channel,
  CASE
    WHEN channel = 'IN_APP'::"CommunicationChannel" AND n."readAt" IS NOT NULL THEN 'READ'::"CommunicationDeliveryStatus"
    WHEN channel = 'IN_APP'::"CommunicationChannel" THEN 'SENT'::"CommunicationDeliveryStatus"
    WHEN allowed THEN 'PENDING'::"CommunicationDeliveryStatus"
    ELSE 'SUPPRESSED'::"CommunicationDeliveryStatus"
  END,
  n."createdAt",
  CASE WHEN channel = 'IN_APP'::"CommunicationChannel" THEN n."createdAt" ELSE NULL END,
  CASE WHEN channel = 'IN_APP'::"CommunicationChannel" THEN n."readAt" ELSE NULL END,
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Notification" n
JOIN "User" u ON u."id" = n."userId"
LEFT JOIN "CommunicationPreference" p ON p."userId" = n."userId"
CROSS JOIN LATERAL (VALUES
  ('IN_APP'::"CommunicationChannel", true),
  ('EMAIL'::"CommunicationChannel", COALESCE(p."emailEnabled" AND p."emailConsentAt" IS NOT NULL AND p."emailVerifiedAt" IS NOT NULL, false)),
  ('SMS'::"CommunicationChannel", COALESCE(p."smsEnabled" AND p."smsConsentAt" IS NOT NULL AND p."phoneVerifiedAt" IS NOT NULL AND u."deskPhone" IS NOT NULL, false)),
  ('WHATSAPP'::"CommunicationChannel", COALESCE(p."whatsappEnabled" AND p."whatsappConsentAt" IS NOT NULL AND p."phoneVerifiedAt" IS NOT NULL AND u."deskPhone" IS NOT NULL, false))
) AS channels(channel, allowed)
ON CONFLICT ("notificationId", "channel") DO NOTHING;
