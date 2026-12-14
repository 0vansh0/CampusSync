# Milestone 11C audit

## Summary

Milestone 11C was implemented as additive extensions to the existing individual booking and inventory architecture. It adds waitlist offers, student room-change requests and two-party consensual swaps, admin review routes, request interfaces, scheduled expiry handling, durable history and in-app notifications. No database reset or booking/student deletion was performed.

## Environment and data safety

The target was verified as the local Docker Compose PostgreSQL database `campussync` (PostgreSQL 16.16). Migration status: 23 migrations, schema up to date. Before applying the Milestone 11C migrations the observed counts were 302 student profiles and 5 bookings (0 confirmed); after migration they remained 302 and 5. New tables currently contain 0 room-change requests, 0 room-swap requests, 0 waitlist entries and 0 offers. No real institutional environment was accessed.

## Requirement status

| Area | Status | Evidence / limitation |
|---|---|---|
| Existing architecture and reservation extension | IMPLEMENTED AND VERIFIED | Existing schema inspected; additive migration applied and `migrate status` is current. Existing student and booking counts remained unchanged. |
| Waitlist eligibility, preferences, queue and history | IMPLEMENTED BUT NOT VERIFIED | Service and schema added; no authenticated workflow run against isolated test fixtures. |
| Canonical temporary offer and expiry | IMPLEMENTED BUT NOT VERIFIED | Offer references canonical individual booking hold; scheduled job processing added; actual contention/expiry integration tests not run. |
| Offer acceptance and idempotent response | IMPLEMENTED BUT NOT VERIFIED | Ownership/status/expiry/eligibility revalidated in service and route; API scenario not run. |
| Student request tracking UI | IMPLEMENTED BUT NOT VERIFIED | `/student/requests` lazy route compiled; no browser screenshots/session test. |
| Admin request centre and metrics | IMPLEMENTED BUT NOT VERIFIED | `/admin/accommodation-requests` compiled, permissions follow existing admin router; no browser/auth test. |
| Room-change request lifecycle | IMPLEMENTED BUT NOT VERIFIED | Original booking preserved until execution; target bed revalidated; no database execution scenario. |
| Replacement-bed reservation during proposal | PARTIALLY IMPLEMENTED | Proposal validates current availability but does not create a temporary replacement claim; execution rechecks and fails safely while retaining original booking. |
| Two-party explicit swap consent | IMPLEMENTED BUT NOT VERIFIED | Separate recipient and initiator consent tied to booking IDs; secure hashed invitation token; not exercised end-to-end. |
| Atomic PostgreSQL reservation exchange | IMPLEMENTED BUT NOT VERIFIED | Deterministic locks, single CASE update and deferred existing exclusion constraint inside transaction; actual PostgreSQL swap and rollback tests not run. |
| Pass invalidation/reissue | IMPLEMENTED BUT NOT VERIFIED | Both passes are revoked/reissued in successful service path; old-pass verification not exercised. |
| Physical occupancy/key custody | IMPLEMENTED AND VERIFIED (scope boundary) | Reservation-only changes do not update occupancy; checked-in students are rejected from self-service paths. Not a verification of staff relocation operations. |
| In-app notification integration | IMPLEMENTED BUT NOT VERIFIED | Existing notification records are created; no delivery/client read test. External channels remain configuration-dependent and unverified. |
| Regression unit tests | IMPLEMENTED AND VERIFIED | `npm test`: 7 files, 35 tests passed. |
| API typecheck and build | IMPLEMENTED AND VERIFIED | `npm run typecheck -w @campussync/api` and `npm run build -w @campussync/api` exited 0. |
| Web typecheck and build | IMPLEMENTED AND VERIFIED | `npm run typecheck -w @campussync/web` and `npm run build -w @campussync/web` exited 0. |
| Focused lint | IMPLEMENTED AND VERIFIED | ESLint on changed request page passed after removing its `any` types. |
| Full repository lint | PARTIALLY IMPLEMENTED | Full `npm run lint` reports 9 existing unused-variable/import findings in unrelated files; focused lint on changed files passes. |
| Existing PostgreSQL integration suite | PARTIALLY IMPLEMENTED | Ran against separate `campussync_qa` after applying its 3 pending migrations: 9/11 tests passed, 2 failed on existing fixture/assertion mismatches (student import category diagnostic and expected eligibility count). This suite does not directly test the new offer/swap flows. |
| New PostgreSQL waitlist/swap concurrency and rollback scenarios | BLOCKED | The QA suite has no 11C scenarios yet. No actual swap/rollback scenario was run; implementation must not be treated as transaction-verified. |
| Browser/mobile/accessibility screenshots | NOT IMPLEMENTED | No authenticated browser session was exercised in this turn; screenshots are not available. |

## Changed files

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261207140000_waitlist_room_change_and_swap/migration.sql`
- `apps/api/prisma/migrations/20261207150000_waitlist_offer_phase_scoping/migration.sql`
- `apps/api/src/modules/immersion/waitlist.ts`
- `apps/api/src/modules/immersion/accommodation-requests.ts`
- `apps/api/src/modules/immersion/booking.ts`
- `apps/api/src/modules/immersion/router.ts`
- `apps/api/src/modules/immersion/model.ts`
- `apps/api/src/modules/immersion/service.ts`
- `apps/api/src/modules/inventory/router.ts`
- `apps/web/src/features/immersion/accommodation-requests.tsx`
- `apps/web/src/features/immersion/wizard.tsx`
- `apps/web/src/routes/app.tsx`
- `apps/web/src/routes/metadata.ts`
- `docs/WAITLIST_ARCHITECTURE.md`
- `docs/WAITLIST_ALLOCATION_POLICY.md`
- `docs/ROOM_CHANGE_WORKFLOW.md`
- `docs/ROOM_SWAP_ARCHITECTURE.md`
- `docs/ACCOMMODATION_REQUESTS.md`
- `docs/MILESTONE_11C_AUDIT.md`

## Verification and limitations

The Prisma client generation command encountered a Windows `EPERM` while replacing the query-engine DLL, consistent with a file lock. The already available generated client supported successful API typecheck/build, but regeneration should be retried after the locking process is stopped normally. Web output still warns that the main JavaScript chunk is 628.50 kB (196.09 kB gzip); this is not a Milestone 11C correctness failure.

The isolated PostgreSQL integration run changed only `campussync_qa`; the main `campussync` database was deliberately not used for test mutations. The two failing assertions were not caused by the 11C code paths, but remain unresolved suite failures and should be reviewed before release. New transaction, lock, exclusion-constraint, invitation, offer-expiry, pass-revocation and authorization paths still need dedicated tests. No external provider delivery, browser screenshots, physical device testing or staff physical relocation was claimed.

## Release status

**Not fully verified.** Source compilation and existing unit regressions pass. A separate `_qa` PostgreSQL database is available, but the existing integration suite has two failing assertions and no dedicated 11C swap/offer concurrency or rollback cases yet. Resolve those and run authenticated browser scenarios before treating the feature as release-verified. No claim of production readiness is made.
