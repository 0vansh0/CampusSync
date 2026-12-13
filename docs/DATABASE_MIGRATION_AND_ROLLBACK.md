# Database migration and rollback — 12D.3

The container path uses a one-shot migration service and `prisma migrate deploy` with the separate migrator URL. It does not seed, reset, or use `db push`. Runtime role/migration verification remains open under CONTAINER-01.

## Pre-migration gates

Before a future authorized migration: verify environment/database identity and source release manifest; inspect every migration SQL statement; classify table rewrites, locks, destructive changes and compatibility; check disk and connection budget; ensure a restorable verified recovery point; test the migration against a version-matched synthetic copy; and confirm old/new application compatibility. A backup merely present on disk is not sufficient.

## Recovery choices

- **Application-only rollback:** use only if the previous image is schema-compatible with the already-applied schema.
- **Expand/contract migration:** prefer additive/backward-compatible changes, deploy compatible code, backfill/reconcile, then remove obsolete schema in a separately approved later release.
- **Failed migration:** inspect `_prisma_migrations` and actual schema state; preserve evidence and use a reviewed forward-fix or Prisma's documented failed-migration resolution. Do not blindly mark a migration applied/rolled back.
- **Database restore:** only into an isolated target first. Replacing active state can discard newer committed bookings, admissions, custody, audit and revocation data, so it needs incident-level approval and reconciliation.
- **Forward fix:** preferred when it preserves valid post-backup operations and can safely correct schema/data.

Never automatically run `migrate reset`, `db push`, or reverse a schema because an older application image exists. Restore is not an automatic migration rollback.
