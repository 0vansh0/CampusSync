# Container database roles — 12D.1B

## Verification status

**Static review only; no staging PostgreSQL container was started and no roles were created or exercised.** The active `campussync-db-1` development container and the exited persistent QA container were left untouched. AUTHZ-01 and DEP-01 remain open; no staging application workflow was started.

## Intended privileges

`apps/api/prisma/container-init/create-roles.sh` reads bootstrap, app and migrator secrets from files without printing them. It creates distinct app and migrator roles, assigns the database and `public` schema to the migrator, gives the app role `CONNECT`, schema `USAGE`, CRUD on current/future tables and sequence `USAGE/SELECT/UPDATE`, and does not grant superuser, database creation or role creation to the app. `scripts/container-migrate.sh` executes only `prisma migrate deploy` against the migrator URL; it does not seed, reset or schema-push.

## Required runtime verification (not performed)

In a newly authorized unique synthetic staging run, prove by login and SQL checks that the app role can perform required application operations but cannot create/alter/drop schema objects, the migrator can apply the committed migration and retains the expected ownership, bootstrap credentials are absent from API/worker containers, and default privileges cover newly migrated tables and sequences. Test a second `migrate deploy` as a no-op. Preserve SQL output with credential values redacted. Never point this test at `campussync` or `campussync_qa`.
