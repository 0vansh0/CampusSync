# Communication delivery architecture (Milestone 11B foundation)

## Existing behavior retained

The existing `Notification` table remains the in-app inbox and remains the source for recipient-scoped read acknowledgements. Its `(eventId, userId, key)` uniqueness and existing eligibility-scoped recipient query are unchanged. Existing booking and announcement writes continue to persist notices inside their existing database transactions.

## Durable channel delivery state

Migrations `20261207120000_communication_delivery_foundation` and `20261207130000_backfill_notification_delivery` add `CommunicationPreference` and `NotificationDelivery`. A PostgreSQL `AFTER INSERT` trigger creates one delivery record per channel as part of the same transaction that inserts each notification. Existing notifications were backfilled. The in-app delivery begins as `SENT`; its explicit read state follows the existing notification acknowledgement. External delivery starts as `PENDING` only when that recipient has verified contact information, an explicit channel consent timestamp, and that channel enabled. Otherwise it is `SUPPRESSED`.

The dispatcher claims work with `FOR UPDATE SKIP LOCKED`, sends outside a database transaction, records provider IDs, recovers expired two-minute claims, and uses bounded exponential retry with a five-attempt limit. If no adapter is registered, the delivery is suppressed and marked `PROVIDER_NOT_CONFIGURED`; the system does not claim an external send occurred. Provider adapters are injected through the `CommunicationProvider` interface and receive a stable delivery ID for provider idempotency where supported. Exactly-once delivery is not guaranteed.

## Contact safety

`GET/PATCH /api/communication/preferences` is authenticated and scoped to the current account. Users can opt out at any time. Enabling an external channel is rejected until the corresponding contact is verified. The current repository has no email/phone verification flow, so these fields remain unset through ordinary API operations. Existing `deskPhone` is not treated as verified. Provider delivery is not enabled.

## Current delivery capability and limitations

- In-app notification creation, listing, read/unread, and mark-all-read remain implemented.
- Delivery state, consent/verification gates, recipient preferences, bounded queue processing, provider interface and no-provider suppression are implemented.
- No external email, SMS, or WhatsApp provider is configured or registered. No external delivery or webhook receipt is claimed.
- Official WhatsApp template registration, Indian SMS sender/template registration, verified contact workflows, preference UI, provider health UI, webhook signature verification, and message-specific responsive templates remain unimplemented pending approved provider configuration and policy.
- No private QR credential, password, invitation secret, or support complaint should be put into a notification body.

## Operations

The additive migrations have been applied to the verified local Docker Compose development database `campussync` (PostgreSQL 16.16). No records were deleted or reset. For another environment, review and apply the migrations through the normal deployment process after verifying the target and backup. Provider secrets belong only in server environment configuration; do not expose them to browser code or settings responses. Use synthetic recipients and an isolated provider sandbox before any live delivery.
