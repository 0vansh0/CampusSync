# QA Database Isolation

## Persistent manual QA environment

QA runs in Compose project `campussync-qa`, service `qa-db`, with `postgres:16-alpine`, host binding `127.0.0.1:55432`, database `campussync_qa`, role `campussync_qa`, and project volume `campussync-qa_qa-pgdata`. Passwords are not recorded in reports. The main service remains in the separate root Compose project on `127.0.0.1:5432` with volume `campusdb`.

Observed before and after Milestone 12C.1 with `npm run qa:status`: the QA container is healthy and maps only port 55432; Prisma identity query returned `campussync_qa` / `campussync_qa`; migration count is 29. The main container and volume were not stopped or modified by QA commands. Current counts are recorded in `QA_BASELINE_CENSUS.md`.

## Disposable automated runs

Automated suites use `docker-compose.qa-run.yml` and unique `campussync-test-<run id>` projects, database/role credentials, run-only environment variables, loopback ports in reserved ranges, volume labels and attachment paths. `scripts/qa-run.mjs` creates the target and invokes the live identity guard before applying the 29 Prisma migrations. It never removes the persistent QA or main Compose project. `npm run qa:run:repeat -- --suite auth --students 8` demonstrated two separate fresh databases with identical baseline census and verified removal. See `QA_FIXTURE_ISOLATION.md` and `QA_FIXTURE_REPEATABILITY_REPORT.md`.

## Guard model

`apps/api/src/config/qa-safety.ts` checks explicit test authorization and exact environment, origin, role, port, storage, external-delivery and `DATABASE_URL` values, then queries PostgreSQL for the actual connected database and user before mutation. A suffix such as `_qa` is not accepted as sufficient proof. Seed scripts and integration suites call this guard before writes. `scripts/qa.mjs` also preflights DB identity before migrations and API startup.

## Migration and schema evidence

All 29 existing migrations applied successfully in order to the empty QA database. They include inventory capacity guards, student overlap protection, accommodation category enforcement, communication tables, feedback/roommate models, gate key custody and the real-time outbox. `prisma generate` completed with Prisma 6.19.3. Migration history was not changed.

No QA migration was applied to the main database as part of this work. The main database's historical migration status and before-reset record counts were not captured before this task; therefore this report does not claim before/after proof for those values.
