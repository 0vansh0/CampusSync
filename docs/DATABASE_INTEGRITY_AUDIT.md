# Database Integrity Audit — Milestone 12A

## Scope and target

Read-only source/migration review plus guarded test evidence against PostgreSQL 16 QA (`campussync_qa`, role `campussync_qa`, loopback port 55432). `npm run qa:status` verified the identity and 29 applied migrations. The main database was not changed or used for mutating verification.

## Integrity controls observed

- Prisma schema declares primary keys, foreign keys and uniqueness across users, student profiles, hostel hierarchy, academic structures, reservations, passes, occupancy, support and operations.
- Migrations enable `btree_gist` and PostgreSQL exclusion constraints over overlapping `tsrange`/`tstzrange` reservations/claims, including bed overlap and student overlap constraints. Partial unique indexes protect active claims and idempotency keys in relevant domains.
- Inventory and immersion write paths use transaction helpers; the outbox rollback integration test confirms its row rolls back with the transaction.
- `npm run qa:migrate` has historical evidence of 29/29 migrations on the empty isolated QA database; this audit's QA status confirms the same applied count. It did not recreate a clean database in this pass.
- QA suites: auth 9/9, inventory 9/9, immersion 13/13, realtime outbox rollback 1/1.

## Gaps

No full schema drift comparison, all-FK live catalog dump, `EXPLAIN (ANALYZE, BUFFERS)` workload plan, slow-query capture, pool saturation or clean-database migration replay was performed during this audit. Actual full data discrepancy counts are therefore unavailable. Existing database reset report describes an earlier synthetic main database snapshot and is historical; it is not a current database census.

The overlapping-bed constraints are important protections but do not prove every transition is safe. Waitlist/ordinary allocation races, room change/swap races, physical occupancy, shared-key custody and every cancellation/hold-expiration boundary remain unverified in complete PostgreSQL scenarios. See `TRANSACTION_CONCURRENCY_AUDIT.md`.

## Assessment

No database constraint was removed or weakened. Tested claim/hold conflict cases pass. Comprehensive data integrity and production workload assessment is **PARTIAL**; keep full-simulation readiness blocked until missing transaction scenarios and physical workflows are exercised in isolated QA.
