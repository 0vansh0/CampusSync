# Network and Mutation Recovery

## Current behavior

The existing API client uses a 15-second request timeout and normalizes fetch/network failure to a recoverable 503 message. Auth/session restoration remains server-driven. TanStack Query uses a 30-second stale time and disables automatic retries globally.

The new service worker handles offline document navigation with an offline explanation and retry action. It never synthesizes success and does not intercept `/api/` or mutation requests.

The booking service already stores unique `(eventId, studentId, idempotencyKey)` keys for student holds, replays prior hold requests, and returns an existing confirmed booking on repeated confirmation of the same hold. Staff check-in/checkout/key operations also carry operation idempotency keys in the existing API contracts. These controls were reviewed in source, not integration-tested for this milestone.

## Gaps

There is no centralized browser/backend reachability state, slow-network indicator, request reconciliation queue, staff offline draft queue, or idempotency result-recovery UI. Mutations are not blindly replayed. After a timeout during a critical mutation, clients should reload authoritative state or contact support rather than infer success from local state. No mutation behavior was changed here.
