# Milestone 5B implementation status

## Implemented in this change

- Additive Prisma model and migration for immersion phases, eligibility snapshots, attendance registrations, dated bed allocations, and turnover plans/tasks.
- Specialization code on student profiles and academic history.
- Backfill of a legacy phase per existing event and relation of existing booking/group/waitlist rows to it.
- Structured phase eligibility evaluation, pending verification, manual approval/exclusion, reason reporting, and cross-phase match detection.
- Admin endpoints and detail-page controls for phase drafts, eligibility previews, manual decisions, exact-bed release previews, inventory releases, publication, cancellation and archival.
- Student endpoints to list eligible published phases, inspect their own phase and submit attendance/accommodation responses before the deadline.
- Audited, deduplicated in-app phase publication and cancellation notices.
- Phase-level half-open bed interval exclusion constraint, legacy-ledger overlap triggers, stable per-bed transaction locks and draft interval protection.
- API and migration runbooks describing the compatibility boundary.

## Not implemented or not verified

This change is a phase architecture foundation and does not satisfy the full Milestone 5B acceptance criteria yet.

- No December 2026 event/phase seed configuration was run or committed as data. The supplied combinations/dates are documented; actual deadlines and capacity remain unset.
- Existing individual booking, roommate group, waitlist, consent, reallocation and staff flows remain event-scoped. `phaseId` is backfilled/available in the schema but those workflows do not consistently enforce phase identity, rules, windows and exact phase allocations.
- No full canonical claim unification across phase allocations, event allocations, bookings and administrative reservations.
- No automatic phase scheduler, operational transition queue, full phase policy model, reserve conversion, turnover task interface, phase analytics dashboard or phase-aware staff portal.
- The phase page is a foundation admin editor, not the requested end-to-end multi-step configuration wizard.
- No live database migration, migration preview/count report, post-migration verification, PostgreSQL integration test, concurrent database test, UI end-to-end test, or representative performance benchmark was run. The local PostgreSQL endpoint was unavailable and the development database fails the integration test safety-name guard.
- Existing integration tests already failed in the initial baseline because PostgreSQL was unavailable; inventory/immersion integration suites stop before tests because the configured database name is not `_qa` or `_test`.

Do not enable phase booking for production until phase-aware reservation and group workflows, cross-ledger transactional protection, and real PostgreSQL integration tests are complete.
