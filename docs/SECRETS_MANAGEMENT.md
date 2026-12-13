# Secrets management — 12D.2

## Configuration boundary

The staging and production Compose templates use file-mounted Compose secrets for PostgreSQL bootstrap, application DB, migrator DB, application/migrator connection URLs, and access-token signing. `.env.staging.example` and `.env.production.example` contain placeholder paths and sample non-secret identifiers only. Real values must be independently generated per environment and kept in ignored local files for the current Compose workflow. Do not copy development or QA credentials into staging or production.

The API, worker and migration process receive only their required secret files. Bootstrap and role-password files are mounted into PostgreSQL initialization; the application receives its runtime DB URL and access-token secret; the migration job receives a separate migrator URL. Notification provider delivery remains disabled/unconfigured. No secret value is reproduced in this report.

Compose file secrets provide file-based injection but are not a production-grade secret manager. The current files were source-reviewed only; container mounts and image layers were not inspected because no image was built.

## Operator procedure (not executed)

1. Create distinct random values using an approved secret generator; do not place values in shell history or tracked files.
2. Store under an ignored, permission-restricted secret directory for the isolated environment.
3. Set only the corresponding `_FILE` variables in ignored environment files.
4. Confirm paths resolve to files before Compose parsing; never put secret contents in `APP_ORIGIN`, command-line flags, or logs.
5. Rotate by issuing new environment-specific credentials, applying a controlled staged rotation, verifying connection, and revoking old credentials.
6. On a secret exposure, revoke/rotate the affected secret and preserve sanitized incident evidence.

Before production, replace file mounts with the approved secret-management facility and establish ownership, access review, rotation intervals, and audit logs. No reusable production credentials were generated here.
