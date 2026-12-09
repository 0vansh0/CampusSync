# Room swap architecture

## Invitation and consent

The initiator must own a valid confirmed reservation. A cryptographically random share token is returned once; only its SHA-256 hash is stored. The invitation expires under `swapInvitationMinutes` policy (demonstration default: 24 hours). A recipient authenticates, must hold a confirmed reservation in the exact same phase, and is shown the limited accommodation details needed to review the exchange.

Recipient consent is bound to the exact two booking IDs. The initiator then separately consents. Both parties are revalidated for phase, dates, category, eligibility, admission state, destination release and active conflicting requests. Both consents remain auditable; no roommate invitation implies swap consent.

## Lifecycle

`AWAITING_RECIPIENT_CONSENT → AWAITING_INITIATOR_CONSENT → UNDER_REVIEW → APPROVED → AWAITING_EXECUTION → COMPLETED`, with declined, cancelled, expired, rejected and conflict-review outcomes. `RoomSwapHistory` records actor, timestamp, reason and relevant reservation IDs without storing invitation secrets.

## Atomic exchange

The administrator execution occurs inside the existing serialized inventory write transaction. Beds are locked in deterministic ID order; both bookings, policies and inventory are revalidated. The existing PostgreSQL exclusion constraint is deferred for this transaction only, then both confirmed booking rows are exchanged in a single `UPDATE ... CASE` statement. The constraint is never disabled; transaction failure rolls back the exchange. Passes for both bookings are revoked and replacement passes are issued before commit. Existing physical admission/occupancy records are not changed.

The exclusion constraint is now `DEFERRABLE INITIALLY IMMEDIATE` to support the atomic permutation. Actual two-reservation execution and injected rollback have not yet been exercised by PostgreSQL integration tests in an isolated `_qa` database; this report does not claim those scenarios verified.

## Physical operations boundary

Checked-in students are excluded from self-service swaps. Staff must use a future authorized relocation workflow that verifies room readiness, physical movement and key custody. A successful reservation swap never marks either student as physically relocated.
