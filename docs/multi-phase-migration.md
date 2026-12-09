# Multi-phase migration runbook

Migration: `20261202100000_multi_phase_foundation`.

This is an additive migration: it adds specialization fields, phase and turnover tables, phase foreign keys and indexes; creates one legacy phase per existing event; links existing booking/group/waitlist records; and copies event allocations into the phase ledger. It does not delete or recreate users, student profiles, hostel inventory, reservations, roommate groups, memberships, invitation history, proposals, consent, cancellation requests, waitlist offers, reallocation history or audit logs.

The migration uses a database transaction. If a backfill or constraint fails, PostgreSQL rolls back the migration transaction. Existing legacy timestamps are interpreted as UTC wall-clock values for the new `TIMESTAMPTZ` columns; source timestamp columns are not rewritten. This convention must be checked against the Milestone 5A repair report before deployment. Ambiguous legacy timestamp records still require administrative review; this migration cannot resolve them.

## Required preflight in a deployment environment

1. Stop API writes and scheduled workers.
2. Verify the target host, database name, and current migration table. Do not use the development seed database as a production target.
3. Create a PostgreSQL custom-format backup with `pg_dump -Fc`, then run `pg_restore --list` and retain the backup outside the application host. Record checksum, size, timestamp, and restore destination.
4. Run read-only counts for events, bookings by status, groups, memberships, waitlist entries, allocations, students and beds. Check duplicate active overlapping legacy allocations per bed. Any existing conflict can cause the new exclusion constraint to reject migration.
5. Review and approve the legacy timestamp ambiguity report. Compare representative source values and repaired UTC instants before proceeding.
6. Apply `npm run db:migrate` with the reviewed `DATABASE_URL`.
7. Run post-migration assertions: every event has one deterministic legacy phase; every old booking/group/waitlist row has a phase ID; phase allocation counts match active and inactive legacy rows; all phase dates are ordered; and overlapping active bed ranges fail an isolated constraint probe.
8. Re-enable traffic only after API smoke tests and integrity reports pass.

## Rollback

Do not run `prisma migrate reset`. Stop writes and restore the verified pre-migration backup into a new database, validate it, then update the application connection only after review. The migration journal is not a complete rollback strategy because the migration deliberately preserves data and installs triggers and exclusion constraints.

## Local verification status

The implementation workspace did not have a reachable PostgreSQL server or a verified database backup available during this change. The configured database was unreachable at `127.0.0.1:5432`, and the local database name did not satisfy the repository's integration-test safety suffix. Therefore this migration has not been applied, backed up, previewed against actual records, or integration-tested here. Do not treat the runbook as evidence that the migration succeeded.
