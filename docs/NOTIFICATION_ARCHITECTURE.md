# Notification architecture

## Current implementation

Notifications are PostgreSQL records scoped to an immersion and recipient user. The unique `(eventId, userId, key)` constraint prevents duplicate records for the same event key. `notify()` targets eligible students in that event and may narrow to a batch or explicit student set. Booking confirmation and cancellation create recipient-only notices in the booking transaction. Retrieval and read-state changes are limited to the signed-in student's eligible events and their own user ID.

The student centre supports paginated history, unread count, per-item read/unread, an All/Unread filter, and Mark all read. The unread filter changes the server query; unread count remains the total for the authorized scope. Notifications currently contain title/body and event reference only. Category, institution, resource reference, expiry, and destination are not persisted as first-class fields. Admin/staff do not yet have a shared notification feed. The top header's admin/staff badge count is supplied by its layout; it is not proof of an integrated feed.

## Delivery and privacy

In-app records are the only verified delivery channel. No push or email delivery is claimed. Notification links are navigation conveniences; destination routes retain their own authorization. Messages should not contain invitation tokens, QR credentials, or sensitive complaint content. Current event eligibility scoping must be reviewed before introducing recipients outside student eligibility.

## Event inventory observed

- Event publication, registration opening, schedule updates, cancellation, and scheduled announcement publication.
- Individual booking confirmed/cancelled.
- Existing phase, invitation and hold lifecycle notices where implemented by the domain service.
- Arrival delay is recorded through the authenticated booking route; delivery to assigned staff is not verified.

The inventory is partial: pass changes, waitlist offers, support updates, operational assignments and admin/staff alerts are not all wired to notifications.

## Reliability limits

The current worker polls durable `ScheduledJob` rows every 15 seconds, processes up to 100 due rows, and notification insertion is deduplicated. A distributed lease/claim protocol, bounded retry policy, dead-letter handling, and multi-worker concurrency verification were not established in this audit. Do not run multiple workers against production on the assumption that jobs are leased.

## Verification

Static inspection confirms recipient predicates, unique constraint and endpoint ownership filters. API and web TypeScript/build checks are recorded in the milestone audit. No live PostgreSQL or browser notification test was run because the configured database is not an isolated test database.
