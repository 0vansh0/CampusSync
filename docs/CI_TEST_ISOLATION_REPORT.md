# CI Test Isolation Report

## Source CI tests

`npm test` expands to 18 explicitly listed Vitest files, including `tests/qa-safety.test.ts` and `tests/assistant.test.ts`. Inspection found that this root suite does not instantiate `PrismaClient`, create an Express API backed by PostgreSQL, call `supertest`, or require Redis/SMTP/push/external services. The QA safety unit test uses synthetic URL strings to test target guards; it does not connect to a database.

The source job therefore starts no PostgreSQL, Redis, API, worker, browser, or Docker service. Prisma generation receives a dummy local `DATABASE_URL`; the root typecheck/build scripts also regenerate the client. A failed accidental connection can only target the job's unused `127.0.0.1:5432` endpoint.

PostgreSQL-dependent tests are separate: `tests/*.integration.test.ts` and authenticated browser suites are not included in `npm test`. The existing `disposable-integration.yml` uses `npm run qa:run` with the isolated synthetic QA runner, and sets `QA_EXTERNAL_DELIVERY=false`. No persistent `campussync` or `campussync_qa` target is configured in Source CI.

## Test evidence

On the local Windows host, the full root `npm test` completed with 18 files and 79 tests passing. No PostgreSQL integration or browser test was run as part of this CI implementation.

The hosted Linux behavior, clean-clone installation, and workflow-level database isolation remain unverified until an authorized GitHub Actions run exists.
