# Milestone 12D.3 audit — Database protection and recovery

**Assessment: B. PARTIAL — RECOVERY INFRASTRUCTURE PREPARED BUT REQUIRED RUNTIME EVIDENCE REMAINS INCOMPLETE.**

## Baseline and safety

- Git HEAD: `f259c5a15e43e825905cb096b03111136446806e`; working tree was already broadly dirty. The final status snapshot is `12D_3_WORKTREE_MANIFEST.md`; it records the whole tree and is not an attribution of all earlier changes to this milestone.
- Current host check: 7.34 GiB total RAM, approximately 0.65 GiB free; `E:` free space approximately 55.48 GiB. `pg_dump`, `pg_restore`, `pg_isready`, `createdb`, `age`, and OpenSSL were not available on PATH. No container was started.
- Existing Compose config from 12D.2 remains source-only/private, with a PostgreSQL 16.16 image template, separate app/migrator credentials, `prisma migrate deploy`, named DB and private attachment volumes. Runtime verification remains open.
- No main database, persistent `campussync_qa`, development volume, or institutional data was accessed or mutated. No backup or encryption key was generated.

## Implemented

- Added `scripts/db-protection.py` for dedicated backup store initialization, encrypted custom-format logical dump, encrypted support-attachment archive, exact database-to-file attachment key-set checks, signed metadata and restore receipts, target identity/version/migration checks, checksum validation, constrained new-database restore, signed manual reconciliation attestation, and dry-run-first retention. Credentials are accepted through libpq `PGPASSFILE`; no database password is passed on a process command line. Production backup requires `verify-full` TLS settings plus exact interactive confirmation. Restore requires exact interactive target confirmation, a new `campussync_restore_*` DB, and a disposable recovery environment; production-source archives are rejected by this test restore path. Retention never deletes until an operator attests the post-restore business reconciliation.
- Added docs for model dependencies, proposed backup/retention policy, commands, logical restore, PITR design, migrations/rollback, private storage, post-recovery checks, incident runbook, and runtime test reporting. `.gitignore` and `.dockerignore` now exclude generated backup archives/manifests from repository and image contexts.
- Added DR-01 as OPEN in the current release register. No other blocker status is changed.

## Validation

`python --version` returned Python 3.14.6. `python -m py_compile scripts/db-protection.py` and the CLI help commands exited 0; eight in-memory database-name/restore-target/identifier guard cases passed. Staging and production Compose `config --quiet` both exited 0; `git diff --check` exited 0 with pre-existing LF/CRLF notices. No PostgreSQL client, `age`, or OpenSSL executable was available, so no archive, encryption/signature, restore, role, retention deletion, manual reconciliation attestation, or attachment consistency query was possible. No actual RPO/RTO was measured. Local/mounted off-host destination support is configurable by absolute path, but no provider or remote destination is configured. PITR/WAL archiving is not implemented.

## Blocker decisions

- **DR-01: OPEN — implementation prepared, no backup or restoration evidence.**
- **CONTAINER-01: OPEN** — no container runtime test.
- **AUTHZ-01 / DEP-01: OPEN** — continue to gate any staging application exposure.
- **TX-01, OPS-01, OPS-02, RTA-01, OFF-01, A11Y-01, PUSH-01, PERF-01, LOAD-01, ASSET-01 and other blockers:** unchanged; no closure evidence produced here.

The exact Linux synthetic drill commands and limitations are in the backup/restore guides. Public deployment, real-data recovery, and automatic promotion are not authorized.
