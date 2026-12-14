# Backup and restore drill 01

**Status: NOT RUN — no authorized disposable staging snapshot or scratch database was available.**

## Evidence collected

- Repository HEAD at inspection: `fbb18ae` on `main`; the working tree already contains extensive unrelated and prior milestone changes.
- The existing database backup tooling is `scripts/db-protection.py` (`backup` and `restore` commands). It requires a dedicated database identity, a matching-major PostgreSQL client, an initialized backup namespace, age recipient/identity, signing/verification keys, a protected `PGPASSFILE`, and a quiesced private attachment directory.
- The only running database container observed was `campussync-db-1` (healthy). It was not identified as a run-owned staging or scratch resource and was not touched.
- Host snapshot at inspection: approximately 0.69 GiB free RAM, 0.30 GiB free on C:, and 54.96 GiB free on E:. Docker Engine and Compose were present. No staging services were started.
- Secret/config values and database contents were not inspected. No owner-approved synthetic backup set, recovery-key authorization, seed, or verified staging snapshot was provided for this run.

## No drill results claimed

Backup creation, archive encryption/signing, corruption injection, restoration, attachment recovery, table counts, integrity checks, and cleanup were **not executed**. RTO and RPO are **not measured**. There is no timestamped execution log or restore receipt. This report is an evidence record of the blocked attempt, not a successful drill.

The schema equivalents requested for row-count checks are `StudentProfile` (student identity), `Hostel`, `Room`, `Bed`, and `StudentBooking` (individual holds/reservations; this schema has no `BedClaim` model). Counts must be captured from the synthetic source and restored target without exposing rows.

## Required authorized drill sequence

1. Obtain an owner-authorized Linux host with at least 4 GiB free RAM and 10 GiB free disk; use a unique staging run ID and unique database/role/volume names.
2. Seed only the synthetic staging database and verify database identity, migration state, and owned attachment directory. Disable external delivery and application writes for the backup window.
3. Run the documented `scripts/db-protection.py backup` command with `--environment synthetic-staging`, the exact run-specific database, a dedicated backup namespace, reviewed age recipient, signing key, and `--attachments-quiesced`.
4. Restore using the documented `restore` command into a **new** `campussync_restore_<run-id>` database and a new attachment path. The restore tool refuses overwriting an existing target; corruption should be introduced only in a separately owned disposable scratch copy, never the backup set or source.
5. Record UTC start/end, archive checksum/signature/encryption validation, attachment checksums, and source/restore counts for `StudentProfile`, `Hostel`, `Room`, `Bed`, and `StudentBooking`. Run `docs/POST_RECOVERY_RECONCILIATION.md` read-only checks and preserve failed evidence.
6. Record measured RTO as restore start to reconciliation completion. Logical backup interval is not PITR: RPO must be reported as the age of the selected backup point. Do not claim PITR from this logical drill.
7. Verify run ownership before cleanup. Preserve sanitized manifests and signed receipts according to the approved retention policy.

Do not use `campussync`, persistent `campussync_qa`, the running `campussync-db-1` volume, actual student records, or unowned attachments for this drill.
