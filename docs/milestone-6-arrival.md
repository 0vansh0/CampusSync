# Milestone 6: digital passes and arrival operations

CampusSync remains an unofficial prototype using synthetic records. No institutional authentication, identity provider, email/SMS gateway, turnstile, or physical key cabinet is integrated.

## Current request flows

1. A student with a confirmed booking linked to a non-terminal immersion phase requests a pass. The server issues a versioned opaque token, stores only its SHA-256 hash, and returns a QR image. A replacement pass supersedes the prior version. Cancellation revokes active passes.
2. The student can download an A5 PDF pass. The endpoint issues a fresh pass version before rendering it so its QR remains verifiable. Treat both QR and PDF as bearer credentials; do not share them.
3. Students see future, active, category-compatible arrival slots for the hostel assigned to their confirmed booking. Slot reservations are serialized and capacity checked inside a transaction. A reservation can be changed or cancelled. A student can report an estimated arrival and request assistance.
4. An administrator creates phase-scoped counters and appointment slots. Counter assignments grant individual staff capabilities for pass verification, check-in, key issue, and room readiness.
5. Staff can scan a QR payload or look up an exact booking reference/roll number in the counter's hostel scope. The QR carries only a version and random token. The server verifies current pass state, phase, booking, bed operational state, maintenance/readiness, assigned counter, and active check-in window. Staff must attest that the synthetic institute identity was checked.
6. Check-in writes a physical admission record with a client idempotency key and audit event. A room/bed readiness failure blocks check-in and can create an assistance case. The staff desk includes a manual reference lookup if browser camera access is unavailable.

## Time and allocation behavior

All server timestamps are instants (`timestamptz`). Immersion phase times carry the configured IANA timezone for display. Slot intervals use `[startsAt, endsAt)` semantics. Slot capacity has database checks for positive capacity and a valid interval. PostgreSQL exclusion constraints prevent overlapping appointments at the same counter. The booking engine's protected allocations remain the source for bed conflicts; M6 pass issuance does not create or change a booking.

Check-in currently requires the phase accommodation period and check-in window to be active. Scheduled future arrival is handled through an appointment; admission is not recorded before the allowed window. Duplicate admission of a bed is constrained by a partial unique index for active `CHECKED_IN` records.

## API endpoints

All endpoints are under `/api/immersion` and require the listed role. JSON mutations use the existing CSRF request header convention and standard API errors.

| Role | Endpoint | Purpose |
|---|---|---|
| Admin | `GET/POST /admin/arrival/counters` | List/create counters |
| Admin | `PATCH /admin/arrival/counters/:id` | Update counter |
| Admin | `POST /admin/arrival/counters/:id/staff` | Assign staff capabilities |
| Admin | `GET/POST /admin/arrival/slots` | List/create capacity-limited appointment slots |
| Admin | `PATCH /admin/arrival/slots/:id/status` | Pause/cancel/activate a slot with reason |
| Admin | `POST /admin/arrival/keys` | Register a synthetic physical key asset |
| Student | `GET /student/bookings/:bookingId/pass` | Read pass metadata (never token) |
| Student | `POST /student/bookings/:bookingId/pass/issue` | Issue a QR pass |
| Student | `POST /student/bookings/:bookingId/pass.pdf` | Issue and download PDF pass |
| Student | `GET/POST/DELETE /student/bookings/:bookingId/arrival-slot` | View, reserve or cancel a slot |
| Student | `POST /student/bookings/:bookingId/delay` | Report estimated arrival and optionally ask for assistance |
| Staff | `GET /staff/check-in/counters` | List counters assigned to current staff |
| Staff | `POST /staff/passes/verify` | Verify token within counter scope |
| Staff | `GET /staff/lookup?counterId=…&value=…` | Exact reference/roll lookup, hostel scoped |
| Staff | `POST /staff/check-in` | Record identity-attested admission idempotently |
| Staff | `POST /staff/readiness` | Record room or bed readiness |
| Staff | `POST /staff/keys/issue` | Issue a registered key to a checked-in student |
| Staff | `GET/POST /staff/assistance-cases` | View/create hostel-scoped assistance cases |

## Migration and local operation

Run `npm run db:generate`, inspect the SQL migration, make a verified database backup, then run `npm run db:migrate` against the intended database. Do not run `db:reset`. The migration adds new tables and enums, a phase deadline field, indexes, check constraints, partial unique indexes, and a PostgreSQL GiST exclusion constraint. The migration has not been applied in the current environment because the configured PostgreSQL service is unavailable and no verified backup is present.

## Explicit limitations / follow-up

- The browser scanner depends on camera permission and HTTPS or localhost; no physical-device test was performed.
- There is no automated scheduler that closes counters or sends upcoming-slot reminders. Student-selected appointments and delay reports persist; scheduled notification delivery remains future work.
- Slot generation is one slot per API request; there is not yet a recurring/bulk schedule builder.
- The check-in admin page creates counters, slots, staff assignments, and basic key assets. Counter edit/status management, key inventory table/status editing, key return, lost/damaged asset workflows, and key custody history UI are not exposed yet.
- PDF passes currently create a replacement token on every download. The endpoint is no-store; repeat downloads invalidate the earlier QR. A future token-safe artifact design should permit safe re-download without issuing a new version.
- Passes are tied to existing confirmed bookings. The milestone does not change the legacy event-level booking and roommate-group paths to guarantee that every reservation is phase-linked; such bookings are rejected by pass issuance.
- Physical admission does not integrate with institutional identity records, campus access systems, or an authoritative occupancy system. Staff identity confirmation is an operational attestation, not identity-provider verification.
- Capacity, scheduling, authorization, and migration behavior still require PostgreSQL integration tests after a QA database is made available.
