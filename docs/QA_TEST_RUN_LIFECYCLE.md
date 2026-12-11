# QA Test-Run Lifecycle

## Run phases

1. Generate a 12-hex run ID, secret values, run-scoped database/role/project, and free ports in reserved loopback ranges. Record source revision, dirty-tree flag, fixture version, seed, suite, population and timestamps in the manifest.
2. Run the centralized preflight before Docker or database writes.
3. Start only `docker-compose.qa-run.yml` under the unique `campussync-test-<id>` project. The project owns a separate named volume.
4. Wait for PostgreSQL, then verify actual `current_database()`, `current_user`, server port and non-superuser identity before applying migrations.
5. Generate/use the Prisma client matching the schema fingerprint, deploy the existing migration history, then create base, phase and run-owned fixtures. `scripts/prisma-generate.mjs` skips generation only when a local SHA-256 marker matches the current schema and the generated client is present; otherwise it invokes Prisma generation and writes the marker only after success. This avoids replacing a Windows query-engine DLL that is locked by a running API when the schema is unchanged.
6. Capture the complete DMMF model-count baseline. Capture counts immediately before and after each suite and at run end.
7. Run the selected suite. External delivery is disabled. E2E API/web processes inherit the same run identity, ports, DB and private attachment location.
8. Persist logs and census evidence, then remove only the named run project and volume. Verify that no labeled container or volume remains. Remove the run-only attachment directory and secret env file only after successful cleanup.
9. For repeat runs, use two new run IDs and compare all baseline model counts. A mismatch or cleanup failure fails the repeatability check.

## Transaction boundaries

The existing inventory benchmark remains transaction-rollback based. Integration suites that exercise independent HTTP connections, concurrent operations, the outbox, workers or browser/API processes use committed state in the disposable database; a transaction opened by the test process would be invisible to those connections and is not used as cleanup. Their database and run-owned volume are the cleanup unit.

## Interrupted runs

If cleanup is interrupted, retain the manifest and `compose.env` so the exact run can be verified. Use `npm run qa:run:clean -- --id <run-id>`. The cleanup command checks the run manifest, project, database, host, process state and Compose labels and fails closed when ownership cannot be proved. Do not delete the old manual QA database or use an unrestricted volume cleanup.

## Worker isolation

Disposable browser API processes inherit the test-run environment, so the embedded worker (if started by the API) is bound to that run database and storage. Integration tests that do not launch a worker use direct service/test processes and do not share the manual QA queue. A separately started worker must be launched with the run environment and stopped before run cleanup; this lifecycle does not claim a separately deployed worker process was runtime-tested.
