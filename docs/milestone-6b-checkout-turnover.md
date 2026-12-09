# Milestone 6B checkout and turnover foundation

## Physical lifecycle

An academic eligibility record, confirmed booking, pass, admission, checkout, key custody, cleaning, inspection and room readiness remain separate records. A scheduled end time does not release an occupied bed. Only an authorized staff confirmation after identity and physical-vacancy checks changes an admission from `CHECKED_IN` to `CHECKED_OUT`. `REVERSED` remains reserved for reversing an erroneous admission.

Checkout records are individual to a booking and admission, with unique booking, admission and idempotency constraints. The staff operation uses a serializable transaction, checks its hostel, phase and counter assignment, records the actual departure, and audits the operation. If the student has an active key custody, staff must record the key or provide an authorized exception reason. Unresolved keys remain explicitly flagged; penalties are not calculated.

Accommodation periods continue to use half-open time ranges `[start, end)`. A departure request is not an occupancy release. Slot selection and capacity checks run in a serializable transaction; the database excludes overlapping active slots at the same counter.

## Key custody

`KeyReturnEvent` preserves return/exception evidence separately from `KeyCustody`. A good or damaged physical return closes custody. A missing or lost key creates a follow-up case and keeps custody outstanding, so the asset cannot be reassigned. A shared key can transfer to a current occupant of the same room and phase after an explicit acknowledgement; old and new custody records remain in history.

If network service fails after the physical handover, staff should leave the asset in the current safe state, retry with the same idempotency key, and use the custody reconciliation screen/desk before reassignment. Database rollback cannot undo the physical handover.

## Turnover and inspections

The checkout transaction queues a bed-specific housekeeping task only if a later confirmed booking exists for the same bed and a turnover plan already links the phases. Repeated requests reuse the turnover task. A staff member accepts, starts, pauses, records checklist progress and submits work. A staff member assigned `canConfirmReadiness` at the appropriate counter can approve or fail the inspection. Approval is blocked while the bed or room has a current physical occupant, creates phase-scoped readiness, and advances the linked turnover task. Severe condition reports open existing inventory maintenance restrictions; they do not silently change a student's booking.

Administrators can configure departure slots and per-hostel/room-type checklists through the API. A small generic demonstration checklist is used only when a hostel has no matching checklist yet; no bathroom or facility is presumed.

## API additions

All paths are under `/api/immersion/operations` and require the stated session role:

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| GET | `/student/bookings/:bookingId/checkout` | Student | Own departure state, keys and slots |
| POST | `/student/bookings/:bookingId/checkout` | Student | Create/reschedule checkout request |
| POST | `/student/bookings/:bookingId/late-departure` | Student | Request a deadline extension with a reason |
| GET | `/staff/checkouts` | Staff | Paginated current checked-in residents at assigned hostel |
| POST | `/staff/checkouts/confirm` | Staff | Idempotent physical departure confirmation |
| POST | `/staff/key-returns` | Staff | Return or reconcile a key custody |
| POST | `/staff/key-transfers` | Staff | Transfer shared key custody to current roommate |
| GET | `/staff/housekeeping/tasks` | Staff | Paginated tasks for assigned hostel |
| PATCH | `/staff/housekeeping/tasks/:id` | Staff | Accept, start, pause, submit, or block a task |
| POST | `/staff/housekeeping/tasks/:id/inspect` | Staff | Approve/fail inspection with counter permission |
| POST | `/staff/room-condition` | Staff | File a room/bed condition report |
| GET/POST | `/admin/departure-slots` | Admin | View/configure phase hostel departure slots |
| GET/PATCH | `/admin/late-departures` | Admin | Review and decide late-departure requests |
| POST | `/admin/turnover/plans` | Admin | Generate phase-to-phase plan and identify reused beds |
| GET/POST | `/admin/housekeeping/checklists` | Admin | View/configure cleaning checklist items |

Validation failures use the existing API error middleware. Pagination is server-side for staff lists. Staff lookup returns accommodation identity needed for checkout, not academic profile details.

## Migration and verification

The additive migration is `apps/api/prisma/migrations/20261202120000_checkout_housekeeping/migration.sql`. It adds lifecycle tables and indexes, adds `CHECKED_OUT`, and retains all earlier records. It has not been applied to a database in this environment. Apply with `npm run db:migrate` only after verifying the configured database and taking the normal deployment backup. Do not use `migrate reset`.

The migration includes PostgreSQL-only protections for slot periods/capacity and task target integrity, plus exclusion/unique indexes. Validate the SQL against a PostgreSQL test database before production use; the local PostgreSQL service was unavailable during this implementation.

The current UI includes student checkout request status, staff checkout confirmation, key return and task checklist/inspection actions. Full multi-team shift planning, automated scheduled turnover workers, push/realtime event delivery, photo evidence, detailed damage/repair work orders, staff transfer workflow without a current roommate, and admin review queues for exceptions remain future work.
