# Gate Staff Mode

## Entry and assignment context

Authorized staff can open `/staff/gate`. The page reads the authenticated user's active counter assignments from `GET /api/immersion/staff/check-in/counters` and exposes arrival and checkout workflows only for assigned operations. The server remains authoritative for permissions; the route is behind the existing STAFF guard. Each operation screen continues to require an explicitly selected assigned counter.

## Arrival sequence

Use the arrival desk to scan a current pass or submit an exact booking reference/roll number. Pass verification resolves the credential on the server and limits the reservation to the assigned counter's phase and hostel. Staff must attest to visual institute identity, record current room readiness, and wait for the server-confirmed check-in before access/key handover. A QR decode alone is never admission.

The scanner dependency remains dynamically imported. Its cleanup stops the scanner and camera when the scan flow closes or unmounts. The scanner requests the environment-facing camera. Manual lookup remains available when camera access is unsupported or denied.

## Checkout and keys

The gate workspace links to the existing checkout and turnover desk. Physical checkout still requires a currently checked-in reservation, an assigned counter, identity attestation, actual departure time, and key reconciliation or an authorized exception. Individual/shared key handling remains in the existing key-custody service. New key issues carry an idempotency key; legacy custody rows remain valid with a null key. Key issues and returns can be reconciled after an interrupted response.

## Operational boundaries

No physical admission, departure, key custody mutation, assisted booking, room change, or allocation is finalized offline. The local queue records only operation type, resource/counter references, a random idempotency identifier, timestamps, and status, scoped to the current user. It excludes QR tokens, identity fields, names, roll numbers, and session credentials. Staff must use online workflows for new consequential operations.

## Limits

The gate page is an operational launchpad, not a replacement for the authoritative arrival/checkout forms. Counter shift schedules, staff handovers, live arrival statistics, and walk-in accommodation allocation are not added here. No physical device camera or scanner latency measurements were available during implementation.
