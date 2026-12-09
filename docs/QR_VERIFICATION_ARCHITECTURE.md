# QR Verification Architecture

The QR payload contains a version and opaque pass token. The API hashes the token and validates the stored pass status/expiry and current reservation. `/api/immersion/staff/passes/verify` requires STAFF authentication and a current `canVerify` counter assignment, and rejects a hostel or phase mismatch. QR decoding is only parsing; the API result is the source of truth.

The existing check-in service independently revalidates current confirmed reservation, phase eligibility and active dates, phase check-in window, counter and staff hostel, bed state, latest bed/room readiness, maintenance restrictions and pass status. It requires `identityConfirmed: true`. A unique admission per booking and idempotency key plus transactional locking protect duplicate/concurrent admission. Superseded/revoked/expired passes are rejected by the common pass verifier; a reservation reallocation requires a newly issued current pass.

The desk displays server errors and the confirmed booking summary. It does not display raw token contents. Camera permission failure falls back to exact reference/roll-number lookup, which is also phase/hostel/counter scoped.

## Verification result mapping

| Server result | Desk interpretation |
| --- | --- |
| Current credential and scoped confirmed reservation | Continue to identity and readiness checks |
| Invalid, expired, revoked, superseded or cancelled | Rejected; obtain the current pass or seek assistance |
| Phase/hostel/counter mismatch or staff permission denied | Rejected; use the assigned desk or request authorization |
| Reservation already admitted | Conflict; inspect current occupancy rather than repeat admission |
| Room not ready or maintenance restricted | Assistance required; admission remains blocked |
| Network/backend unavailable | Pending/unverified; no admission is reported |

Detailed QR tamper/replay, revoked-pass and room-swap API tests were not executed against an isolated PostgreSQL environment in this task.
