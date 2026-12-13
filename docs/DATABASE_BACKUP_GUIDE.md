# Database backup guide — 12D.3

The backup command is implemented but was **not executed**. It requires Python 3, matching-major PostgreSQL client tools (`psql`, `pg_dump`, `pg_restore`), `age`, `openssl`, an initialized dedicated destination, and an authorized quiesced environment. It never receives a DB password in an argument: libpq reads credentials from an absolute, permission-restricted `PGPASSFILE`.

## Initialize a dedicated destination

Choose a new empty absolute directory outside the repository, source tree, database volume and private uploads. Prefer an approved off-host mounted destination. The initializer refuses a non-empty or symlink path.

```sh
python3 scripts/db-protection.py init-store --root /secure/offhost/campussync-backups
```

## Prepare the client environment

Supply `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSFILE`; set `PGPASSFILE` to an absolute file readable only by the authorized backup operator. Set `PGSSLMODE=verify-full` and `PGSSLROOTCERT` for production. Do not set `PGPASSWORD`, place credentials in a connection URI argument, or print environment variables. `PGDATABASE` must be unset or agree with the explicit expected database.

Before backup, stop/fence API and worker writes using the approved maintenance procedure, confirm pending transactions have settled, disable external delivery, and prepare the corresponding support-attachment directory. `--attachments-quiesced` is an operator assertion, not an automated quiescence detector. No current application fence coordinates filesystem and PostgreSQL snapshots atomically.

## Create a paired encrypted set

```sh
AGE_RECIPIENT='age1replace_with_the_reviewed_public_recipient'
python3 scripts/db-protection.py backup \
  --environment synthetic-staging \
  --expected-database campussync_staging \
  --backup-root /secure/offhost/campussync-backups \
  --age-recipient "$AGE_RECIPIENT" \
  --signing-key /secure/backup-keys/campussync-manifest-signing-key \
  --attachment-dir /secure/staging/support-attachments \
  --attachments-quiesced \
  --backup-class pre-migration \
  --label migration-r2026_12
```

The recipient above is an illustrative placeholder and must be replaced with a valid reviewed public recipient before execution.

For routine backups select `--backup-class regular`. Production use additionally requires `--confirm-production` and interactive entry of `PRODUCTION BACKUP <exact-db-name>`; the current milestone did not authorize or perform such a backup. Each successful set contains age-encrypted PostgreSQL custom and attachment archives, a JSON manifest, and an OpenSSL SHA-256 detached signature. The signing private key is separate from age encryption keys and archives; retain its public verification key with recovery instructions. The helper checks DB identity, PostgreSQL client/server major, Prisma migration state, archive TOC, attachment UUID filenames and checksums. It includes large objects (`pg_dump --blobs`). No row data, credentials or raw attachment content are printed.

If the command fails, preserve the sanitized error and inspect only the dedicated namespace. Temporary `.incomplete-*` directories are removed by the script; a process/power interruption may leave them for manual review. Retention considers only completed manifest-backed sets.

## Backup role design (not provisioned or tested)

Use a dedicated `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT` role with an operator-entered password (`\password` in an authorized psql session; never in SQL history). Grant only database `CONNECT`, schema `USAGE`, `SELECT` on current tables/views and sequences, plus matching default `SELECT` privileges for the migration owner that creates future objects. Do not grant ownership, writes, schema DDL, role administration or `BYPASSRLS`. No RLS policies were found in the inspected schema/migration history; `pg_dump` should fail if new RLS prevents a complete dump rather than exporting filtered rows. If large objects are introduced, validate their ACLs separately.

These grants are a reviewed design, not SQL already applied. Role completeness, future defaults, RLS behavior and large-object behavior remain unverified.

## Retention preview

```sh
python3 scripts/db-protection.py retention \
  --backup-root /secure/offhost/campussync-backups \
  --verify-key /secure/backup-keys/campussync-manifest-public.pem
```

Preview is the default. The helper fails closed without a checksum-valid set that has both a technical restore receipt and a signed manual business-reconciliation attestation. To remove only expired regular sets after review, use `--apply` and type the exact prompt. Pre-migration sets and the newest such reconciled recovery point are never removed by this helper. A technical `pg_restore` success alone cannot authorize deletion.
