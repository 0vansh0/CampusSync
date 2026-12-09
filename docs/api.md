# CampusSync API

Dynamic hostel inventory, bulk operations and maintenance are documented in the [inventory API reference](inventory-api.md).

All endpoints use the `/api` prefix. JSON responses set `Cache-Control: no-store`. Protected endpoints accept `Authorization: Bearer <accessToken>`.

## Endpoints

| Method | Path | Access | Response |
| --- | --- | --- | --- |
| GET | `/health` | Public | Database readiness |
| POST | `/auth/login` | Same-origin | Accepts `{ email, password }`. Returns user identity and access token and sets a refresh cookie. |
| POST | `/auth/refresh` | Same-origin with refresh cookie | Rotates the cookie and returns a fresh identity and access token. |
| POST | `/auth/logout` | Same-origin | Revokes the session, clears the cookie and returns 204. |
| GET | `/profile` | Signed-in user | Current user and associated student or staff profile. |
| GET | `/student/dashboard` | STUDENT | Programme immersion events and institute hostel counts. |
| GET | `/admin/dashboard` | ADMIN | Student, hostel, room and bed counts with upcoming events. |
| GET | `/admin/overview?phaseId=<id>` | ADMIN | Phase-filtered December 2026 eligibility, released inventory, reservations, arrivals, utilization and per-hostel capacity. Omit `phaseId` for all phases. |
| GET | `/admin/hostels` | ADMIN | Per-hostel block, floor, room and bed counts. |
| GET | `/admin/students` | ADMIN | Total and first 50 student records ordered by registration number. |
| GET | `/admin/immersions` | ADMIN | Immersion events ordered by start time. |
| GET | `/staff/dashboard` | STAFF | Assigned hostel and scoped inventory counts. |

All auth POST requests require the configured `Origin` and `X-Campus-Request: 1`. API errors have the shape `{ "error": { "code": "...", "message": "..." } }`. Expected statuses include 400 for invalid input, 401 for invalid credentials or sessions, 403 for role or origin restrictions, 404 for unknown endpoints, 429 for login rate limiting, and 503 when the database health check fails.

## Student bookings (Milestone 4)

Student booking routes are mounted below `/api/immersion`. All require an authenticated STUDENT identity; the server derives the profile from that identity and checks eligibility, verification, academic status, attendance, accommodation request, effective booking window, policy, and exact published bed release.

## Multi-phase immersion foundation (Milestone 5B)

Administrative phase routes are nested below `/api/immersion/admin/events/:eventId`. They require an ADMIN role, use request validation, and writes run through the existing transaction wrapper.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/events/:eventId/phases` | List phases in configured order. |
| POST | `/admin/events/:eventId/phases` | Create a draft phase with UTC schedule instants and structured academic rules. |
| PATCH | `/admin/events/:eventId/phases/:phaseId` | Edit a draft phase. Published phase schedules are immutable through this endpoint. |
| POST | `/admin/events/:eventId/phases/:phaseId/eligibility/preview` | Evaluate up to 20,000 institute student records, return reasons, counts and multi-phase conflicts. |
| PUT | `/admin/events/:eventId/phases/:phaseId/eligibility/:studentId` | Apply an audited MANUALLY_APPROVED, EXCLUDED or PENDING_VERIFICATION exception with a reason. |
| POST | `/admin/events/:eventId/phases/:phaseId/inventory/preview` | Validate 1–3,000 exact bed IDs for operational, maintenance, reservation and allocation conflicts. |
| POST | `/admin/events/:eventId/phases/:phaseId/inventory/release` | Transactionally release valid exact beds with an inventory pool and category. |
| POST | `/admin/events/:eventId/phases/:phaseId/transition` | Publish, cancel or archive a phase. A reason is required; publishing requires eligible students and released beds. |
| GET | `/student/phases` | List this student's published eligible phases. |
| GET | `/student/phases/:phaseId` | Read own eligibility, registration and general accommodation option counts. |
| PUT | `/student/phases/:phaseId/attendance` | Create or update own attendance and accommodation response before the registration deadline. |

Phase rule objects use `programmeCode`, `specializationMode` (`UNRESTRICTED`, `ANY`, or `SELECTED`), `semesterOrdinals`, and optional `specializationCodes`, `batchIds`, `cohortIds`, `requireVerified`, and `requireActive`. Rules are ORed, and conditions within a rule are ANDed. Manual exceptions are retained during eligibility refresh. A student matching more than one active phase blocks publication pending administrator resolution.

Phase dates are stored as PostgreSQL `TIMESTAMPTZ`; bed periods use half-open `[start, end)` intervals. A PostgreSQL exclusion constraint prevents overlapping active phase allocations for a physical bed. Advisory-lock triggers coordinate writes against the existing event allocation table. Legacy event booking routes remain event-scoped pending the phase-aware reservation migration; do not enable a new phase for student booking on the assumption that all booking paths are phase-aware yet.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/student/events/:id/booking/availability` | Up to 500 operational GENERAL-pool beds released to the student's category and allowed by policy. |
| GET | `/student/events/:id/bookings` | The requesting student's booking and hold history for the immersion. |
| GET | `/student/bookings` | The authenticated student's booking history across immersions. |
| POST | `/student/events/:id/bookings/hold` | Create a short-lived hold. Body: `{ "bedId": "...", "idempotencyKey": "uuid" }`. |
| POST | `/student/events/:id/bookings/:bookingId/confirm` | Confirm an owned, unexpired hold. |
| DELETE | `/student/events/:id/bookings/:bookingId` | Cancel an owned hold or confirmed booking within the booking period. |
| POST | `/student/events/:id/bookings/waitlist` | Join the event waitlist when enabled and eligible. |
| DELETE | `/student/events/:id/bookings/waitlist` | Withdraw the requesting student's active waitlist entry. |
| GET | `/admin/bookings?eventId=...` | Paginated administrative reservation/hold search; optional status, hostelId and q filters. |
| GET | `/admin/bookings/stats?eventId=...` | Database-backed booking, remaining capacity, waitlist and hostel distribution summary. |
| POST | `/admin/bookings/:id/cancel` | Admin cancellation; requires `{ "reason": "..." }` and writes audit/history/notification records. |

Booking records use a unified active claim lifecycle (`HOLD` → `CONFIRMED`; or `CANCELLED` / `EXPIRED`). PostgreSQL GiST exclusion constraints prevent overlapping claims for the same bed or student, using half-open accommodation intervals `[start, end)`. Mutations also use the existing transaction-scoped advisory lock, re-check availability, and write lifecycle history and notifications in the same transaction. Persistent scheduled jobs expire holds after restart; API reads and writes enforce expiration timestamps directly.


## Roommate groups (Milestone 5 foundation)

Group booking uses `StudentBooking` as the sole inventory claim: a group creates one claim per member, each with its own booking ID, reference and history. Group holds and confirmation run inside the same `inventoryWrite` advisory lock as individual bookings and inventory changes. A transaction failure rolls the whole group operation back. The PostgreSQL claim exclusion constraints therefore protect individual and group reservations together.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/student/events/:id/groups` | Create an immersion group; body `{ name, targetSize }`. Eligibility, verification, accommodation request and immersion group policy are checked by the API. |
| GET | `/student/events/:id/groups/current` | Return the caller's own active group, accepted members, saved preferences and latest proposal. |
| GET | `/student/events/:id/groups/invitations` | List unexpired invitations addressed to the caller. |
| POST | `/student/events/:id/groups/invitations/accept` | Accept by `{ invitationId }` for roll-number invitations or `{ token }` for a secure code/link. |
| POST | `/student/events/:id/groups/invitations/decline` | Decline an addressed invitation or secure invitation token. |
| POST | `/student/events/:id/groups/:groupId/invitations/roll-number` | Invite one exact registration number without student directory search. |
| POST | `/student/events/:id/groups/:groupId/invitations/code` | Create a 24-hour single-use join code. The token is returned only at creation. |
| POST | `/student/events/:id/groups/:groupId/invitations/link` | Create a 24-hour single-use token suitable for a signed-in invitation URL. |
| PUT | `/student/events/:id/groups/:groupId/preferences` | Save hostel, room-capacity and split-room preferences. |
| GET | `/student/events/:id/groups/:groupId/recommendations` | Return current eligible same-room and, when allowed, same-floor or same-hostel bed combinations. |
| POST | `/student/events/:id/groups/:groupId/proposals` | Create a new numbered proposal with exactly one distinct bed per active member. |
| POST | `/student/events/:id/groups/:groupId/proposals/:proposalId/consent` | Record `APPROVED` or `REJECTED` consent for that exact proposal version. |
| POST | `/student/events/:id/groups/:groupId/hold` | Revalidate every member, window, bed and conflict, then create all individual holds atomically. A retry returns the active hold. |
| POST | `/student/events/:id/groups/:groupId/confirm` | Confirm all unexpired member holds together; body `{ "acknowledged": true }`. |
| GET | `/admin/groups` | Paginated administrative group, proposal, member and claim overview; optional `eventId` and `status`. |
| POST | `/admin/groups/:id/cancel` | Reasoned administrative cancellation of active group claims; body `{ "reason": "..." }`. |
| GET | `/staff/groups` | Paginated read-only groups with claims in the staff member's assigned hostel; optional `eventId`. |

Group lifecycle: `FORMING` becomes `READY` when the configured target count has accepted; a new proposal enters `AWAITING_CONSENT`; unanimous member approval makes that version `READY_FOR_HOLD`; group hold moves the group to `BOOKING_IN_PROGRESS`; atomic confirmation makes it `BOOKED`. A changed proposal receives a new version, so prior consent cannot approve the new bed set. If a member cancels an individual group booking, their own claim is cancelled, remaining individual claims are preserved, and the group moves to `REALLOCATION_REQUIRED`.

Active membership uniqueness is enforced by a PostgreSQL partial unique index on `(eventId, studentId) WHERE status='ACTIVE'`; a composite foreign key verifies that each membership's event matches its group. Invitation tokens are random 256-bit values stored as SHA-256 hashes. The join code is not recoverable after creation. Rate limits apply to group mutations. Member views omit email addresses and administrative notes.

Limitations: group formation currently requires the student to have already confirmed attendance and requested accommodation. Group creation does not have its own configurable pre-booking window. The recommendation algorithm searches released beds, recommends one room first, and can pack multiple rooms on the same floor (or within a hostel when configured); it does not infer physical adjacency. Preferences are partially used for ranking/filtering. Full member departure/removal, leadership transfer, invitation revocation, group waitlist/offers, WebSocket updates, capacity-wide admin tooling, cancellation requests/consent flows and performance/load testing are not implemented. The administrator view provides group inspection and reasoned cancellation; the staff view is read-only. Neither is a complete management suite. Actual reservations are available only within the existing server-evaluated booking window.

## Arrival, passes and check-in (Milestone 6 foundation)

All paths below are prefixed by `/api/immersion`. The detailed semantics and current limitations are in [arrival scheduling](arrival-scheduling.md), [check-in operations](check-in-operations.md), and the [M6 audit](milestone-6-completion-audit.md).

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/admin/arrival/counters` | ADMIN | List/create phase or hostel check-in counters |
| PATCH | `/admin/arrival/counters/:id` | ADMIN | Update counter configuration/status |
| POST | `/admin/arrival/counters/:id/staff` | ADMIN | Assign staff with per-counter capabilities |
| GET | `/admin/arrival/hostels` | ADMIN | List active hostels for counter/key configuration |
| GET | `/admin/arrival/staff-directory` | ADMIN | List staff profiles for counter assignment |
| GET | `/admin/arrival/rooms?hostelId=...` | ADMIN | List active rooms for key registration |
| GET/POST | `/admin/arrival/slots` | ADMIN | List/create capacity-limited arrival slots |
| PATCH | `/admin/arrival/slots/:id/status` | ADMIN | Activate, pause or cancel with reason |
| POST | `/admin/arrival/keys` | ADMIN | Register room or bed key asset |
| GET | `/student/bookings/:bookingId/pass` | STUDENT | Current pass metadata; QR token is never returned |
| POST | `/student/bookings/:bookingId/pass/issue` | STUDENT | Issue/replace the caller's pass and return QR image data |
| POST | `/student/bookings/:bookingId/pass.pdf` | STUDENT | Issue/replace and download a PDF pass |
| GET/POST/DELETE | `/student/bookings/:bookingId/arrival-slot` | STUDENT | List slots, reserve/reschedule, or cancel appointment |
| POST | `/student/bookings/:bookingId/delay` | STUDENT | Report estimated arrival and optionally request assistance |
| GET | `/staff/check-in/counters` | STAFF | List assigned active counters and capabilities |
| POST | `/staff/passes/verify` | STAFF | Verify QR token within an assigned phase/hostel scope |
| GET | `/staff/lookup` | STAFF | Exact reference or roll lookup scoped to phase and counter |
| POST | `/staff/check-in` | STAFF | Identity-attested, idempotent physical admission |
| POST | `/staff/readiness` | STAFF | Record phase-scoped room/bed readiness |
| GET | `/staff/keys` | STAFF | List eligible room keys for a checked-in booking |
| POST | `/staff/keys/issue` | STAFF | Record acknowledged key issue and custody |
| GET/POST | `/staff/assistance-cases` | STAFF | List or create hostel-scoped assistance cases |

Important limitation: pass generation is restricted to phase-linked confirmed reservations. Existing event-scoped booking paths do not guarantee every booking has phaseId, and no M6 transaction/E2E suite has run against PostgreSQL.
# Support and operations (Milestone 7 foundation)

The new `/api/support` routes and access rules are documented in [student-support.md](student-support.md). Admin operations counts and the read-only phase closure check are documented in [admin-command-centre.md](admin-command-centre.md). This surface is partial and does not implement full Milestone 7 command, exception, allocation, approval, reporting or archival workflows; see the [coverage audit](milestone-7-completion-audit.md).

