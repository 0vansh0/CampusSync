# Database restore guide — 12D.3

The restore workflow is implemented but **not executed**. It does not overwrite a database, promote a recovered database, run migrations, start API/worker processes, or send messages. It restores only to a new `campussync_restore_*` database in a separately designated disposable recovery environment and rejects manifests marked as production. Synthetic-source testing is the only permitted test use. Restoring production records to a test environment is prohibited; real incident recovery requires an approved incident procedure and custodians.

## Preconditions

1. Establish a unique private recovery PostgreSQL instance and verify its host, port, `postgres` maintenance database and version. Use a dedicated admin login with only the required `CREATEDB` permission; do not use superuser as a convenience.
2. Ensure PostgreSQL major version matches the manifest. Ensure the target owner role exists as a restricted `LOGIN` and has a separate entry in the protected `PGPASSFILE`.
3. Obtain the age identity from the separately controlled recovery key store. Its path must be absolute and file permissions must exclude group/other access.
4. Obtain the trusted manifest verification public key and the separately protected private signing key used for restore receipts.
5. Ensure the attachment destination is new, absolute, outside the source repository and named `campussync_restore_attachments_*`.
6. Keep API, worker, scheduler and external delivery disabled.

## Restore command

```sh
python3 scripts/db-protection.py restore \
  --backup-root /secure/offhost/campussync-backups \
  --backup-id 20261212T010000Z_migration-releaseid \
  --target-environment disposable-recovery \
  --target-database campussync_restore_20261212_qa01 \
  --target-owner campussync_restore_owner \
  --attachment-target /secure/recovery/campussync_restore_attachments_20261212_qa01 \
  --age-identity /secure/recovery-keys/campussync-age-identity \
  --verify-key /secure/backup-keys/campussync-manifest-public.pem \
  --signing-key /secure/backup-keys/campussync-manifest-signing-key \
  --admin-user campussync_recovery_admin
```

The operator must type the exact target database name. The script verifies the dedicated store marker, manifest signature, encrypted archive hashes, decryption, PostgreSQL version, custom archive TOC, target absence, and attachment member/content checksums. It creates only a new database owned by the target-owner role and connects as that role for `pg_restore --exit-on-error --no-owner --no-acl`. The admin and target-owner credentials are read from the protected `PGPASSFILE`, not command-line values. On success it writes a signed technical restore receipt. This does **not** attest application/business reconciliation and is not sufficient for retention deletion. It intentionally does not drop a partially restored target after failure; preserve it as evidence and clean it only through a separately verified disposable-resource procedure.

Logical restore does not restore database roles/passwords or establish production ownership/grants. Provision reviewed roles separately, verify least privilege, keep the target inactive, and complete `POST_RECOVERY_RECONCILIATION.md` before any application process may connect.
