# QA Fixture Isolation

## Purpose and boundaries

This change addresses only SIM-01: persistent automated-test fixture contamination and unreliable simulation baselines. The persistent manual QA database is still `campussync_qa`; its existing rows were preserved. Automated runs now use a distinct PostgreSQL Compose project, database, non-superuser role, credentials, ports, attachment directory and explicit run authorization. They do not reuse or clean `campussync_qa`.

## Contamination root cause

Before this change, guarded integration tests connected to the single long-lived QA database and committed their writes. The guards proved that writes were aimed at the QA DB, but did not give each run ownership of the written records or a cleanup boundary. Tests generated random IDs and some fixture builders used stable identifiers/upserts; test records, generated inventory and related reservations/invitations/passes accumulated across executions. The active API in that same manual environment could also run its embedded scheduled worker against persistent QA records. The inventory benchmark is an exception: its synthetic writes are inside a rolled-back transaction.

No cleanup was attempted on the historical QA data because ownership is ambiguous and it can contain useful manual fixtures.

## Environments

| Environment | Intended use | Persistence | Isolation |
|---|---|---|---|
| Manual QA (`campussync_qa`, 127.0.0.1:55432) | Human review and manually configured synthetic records | Persistent | Existing `campussync-qa` Compose project and volume |
| Automated integration | Auth, inventory, immersion, outbox and multi-process test suites | Disposable per run | Unique DB/role/credentials/project/volume/ports |
| Browser E2E | Authenticated browser tests and API/UI servers | Disposable per run | Same run identity; dedicated API/web ports and attachment directory |
| Load fixture preparation | Configurable synthetic population for later load work | Disposable per run | Shared fixture builder and run-owned disposable database |

No full load test is run by this milestone. A worker must receive the selected run environment; a worker still configured with `.env.qa` is not part of a disposable run and must not be started for one.

## Guard behavior

`assertQaEnvironment()` supports two explicitly distinct modes. Persistent isolated mode retains the exact manual QA allowlist. Disposable mode requires `QA_TESTS_ALLOWED=true`, `QA_ENVIRONMENT=disposable`, `QA_DISPOSABLE_AUTHORIZATION=DISPOSABLE-<run id>`, matching run-bound database and role names, loopback host, reserved DB/API/web port ranges, run-scoped origins and attachment path, strong run-only secrets, and `QA_EXTERNAL_DELIVERY=false`. `assertQaDatabaseIdentity()` then queries PostgreSQL itself for database, role, server port and superuser status before migration, fixture generation, or test mutation. Name suffix checks alone are not considered authorization.

The Compose bootstrap role only creates the isolated database and restricted owner role. The application/test credentials are non-superuser. Each run uses a separate Compose project and named volume; cleanup names the exact project and verifies labels and absence of its containers/volumes afterward.

## Implemented commands

```powershell
npm run qa:run -- --suite auth --students 8
npm run qa:run -- --suite inventory --students 8
npm run qa:run -- --suite immersion --students 8
npm run qa:run -- --suite realtime --students 8
npm run qa:run:integration -- --students 8
npm run qa:run:e2e -- --students 8
npm run qa:run -- --suite browser-smoke --students 8
npm run qa:run:repeat -- --suite auth --students 8
npm run qa:run:clean -- --id <12-hex-run-id>
```

Supported `--suite` values are `auth`, `inventory`, `immersion`, `realtime`, `integration`, `e2e`, `browser-smoke`, and `all`; population is 8–5000. `integration` runs the four integration suites sequentially within one disposable database. `e2e` runs the configured browser/a11y suite; `browser-smoke` runs only the authenticated synthetic-student login/profile smoke. `all` adds the full browser suite after integrations. `repeat` creates two independent databases and compares the full baseline census. Cleanup is automatic after a run; `qa:run:clean` is for a previously interrupted run and refuses unknown/non-run-owned targets. Do not substitute root `docker compose down -v`.

The persistent manual environment remains managed by existing `qa:start`, `qa:status`, `qa:report`, and `qa:stop`; do not use manual QA commands as automated test targets.

## Artifacts and privacy

Run records under `.qa-runs/<run-id>/` include a redacted manifest, per-suite census snapshots, test logs, result, and cleanup evidence. The ignored `compose.env` contains generated credentials while the run is live and is deleted after verified cleanup. `.qa-runs/` and the generated Prisma schema marker are ignored by Git. Reports contain counts and run/database identifiers only, not student rows or credentials. Test evidence should be copied to approved documentation only after review/redaction.

## Limitations

The current role schema does not represent scoped/restricted administrators as a distinct permission grant, so the generator does not label a broad `ADMIN` account as a restricted administrator. Some staff responsibilities are represented through assignments/counters rather than distinct role enums. This is recorded as a fixture-coverage limitation and does not justify inventing authority in test accounts. External message delivery is always disabled for disposable runs.
