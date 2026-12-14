# Milestone 12E.3A.3 — Student Assistant Test Coverage

**Date:** 2026-12-12  
**Scope:** Test code and isolated QA runner wiring only. No runtime verification is claimed.

## Repository safety and baseline

- HEAD: `f259c5a15e43e825905cb096b03111136446806e`, branch `main`.
- The repository had extensive modified and untracked work before this milestone. Those pre-existing changes were preserved. No reset, clean, stash, Docker cleanup, process stop, migration, test run, build, or GitHub Actions trigger occurred.
- Before creation, `tests/assistant.integration.test.ts`, `tests/a11y/student-assistant.spec.ts`, and this report path were confirmed absent.
- The previous host audit measured 0.26 GiB RAM free and 0.46 GiB on C:. A refreshed read-only sample during this milestone showed 0.48 GiB RAM free and 0.46 GiB on C:, with the local API, Vite processes, and development PostgreSQL still active. This remains below the 4 GiB RAM / 10 GiB disk run floor in the QA environment plan. No Docker service was started.

## Files created or modified

- Created `tests/assistant.integration.test.ts` — real Prisma-backed API integration test using the established Vitest, Supertest, `createApp`, and QA identity guards.
- Created `tests/a11y/student-assistant.spec.ts` — dedicated Playwright browser specification using the current dock and accessible roles.
- Modified `scripts/qa-run.mjs` — adds `assistant` and `assistant-e2e` run selectors. The combined selector runs the API suite before the browser spec in the **same** disposable run/database.
- Modified `package.json` — adds `qa:run:assistant` and `qa:run:assistant-e2e` commands. No dependency was added.
- Updated `docs/MILESTONE_12E_3A_2_QA_ENVIRONMENT_PLAN.md` and `docs/MILESTONE_12E_3A_AUDIT.md` with this coverage and its unexecuted status.

## API integration scenarios implemented

The integration file asserts real HTTP status/body behavior and PostgreSQL rows. It requires `QA_ENVIRONMENT=disposable`, connects a real Prisma client, calls `assertQaDatabaseIdentity`, and uses the synthetic demo login accounts created by the runner. It does not mock Prisma delegates.

- Student A and Student B each create an independent conversation; the latest-history endpoint is scoped to each identity.
- Student A and B each obtain a booking through the canonical phase availability → hold → confirmation API. The fixed synthetic schedule is opened using the existing process-local development clock seam at `2026-12-05T12:00:00Z`; the seam is reset in `afterAll`. This does not change OS time or authentication/session expiration.
- Student A’s assistant booking, phase, pass, and eligible-accommodation responses are checked against the confirmed database fixture. The returned pass response is checked for credential-bearing fields.
- Another student’s booking reference is requested through Student A’s assistant conversation; the response must remain Student A’s booking. Student A’s direct pass metadata request for Student B’s booking must return `null`; Student A’s booking list must not include Student B’s reference.
- Foreign conversation message/delete attempts must be hidden as 404; Student B’s message rows must remain untouched. Conversation deletion is confirmed in PostgreSQL, including cascaded message removal and post-delete denial.
- Client-supplied `studentId`, role, institute, admin tool, and staff tool fields are rejected with 400 and no persisted message. Admin/staff sessions are denied from student conversation creation. Unauthenticated and malformed requests are rejected.

The seeded fixture has students in one demo institute, not a verified second institute. Therefore this coverage tests rejection of a client-provided `instituteId` and session-scoped conversation behavior, but does not claim a cross-institute database fixture test.

## 12E.3A.4B — Cross-institute test preparation

The assistant suite now opts into a synthetic Institute B fixture through `QA_ASSISTANT_CROSS_INSTITUTE=true`. The fixture creates Student C with a valid StudentProfile → Batch → Programme → Institute B chain, plus an Institute B hostel/room/bed, published event/phase, confirmed synthetic booking, and active pass metadata. These are isolated QA rows, not a canonical booking transaction or an institutional schedule. Other QA suites do not opt into this fixture.

The integration suite now verifies Institute A conversation ownership against Student B and Institute B Student C; asserts the saved conversation institute IDs; rejects cross-institute message/delete attempts without changing source messages; verifies Student C can read their own booking/pass but Student A cannot; checks Student A's assistant reply/list does not reveal Student C's booking; and sends the actual Institute B ID and Student C ID as rejected client override fields. The Playwright spec additionally signs Student C in through a separate browser context, attempts message/delete on Student A's conversation and expects 404, and verifies Student C sees only their own booking.

The suite and fixture remain unexecuted. `instituteId` spoof requests are still expected to fail strict input validation, but actual cross-institute isolation is separately represented by persisted Institute B records and authenticated foreign-owner route attempts. No runtime authorization result is claimed.

## Browser scenarios implemented

- Student A signs in, sees the empty assistant state, asks about booking, phase/schedule, pass status, and accommodation, then verifies the source/observation time, allowlisted booking navigation, and booking/phase/availability text against authenticated API responses.
- The browser test reloads and checks persisted assistant history. A second isolated browser context signs in as Student B and verifies Student B sees their own booking/conversation but not Student A’s booking reference.
- The test observes the pending status during a deliberately delayed real assistant request and checks that the mobile assistant panel fills the viewport.
- Student `student0007`, seeded as incomplete/unverified by QA fixtures, sees an honest unavailable-accommodation answer. A separate intercepted 503 verifies the visible alert state; the simulated failure is not presented as a successful API response.
- Admin and staff sign in separately and exercise the existing role-specific assistant panels/response paths to detect accidental regressions.
- On test failure, Playwright attaches a screenshot. Trace capture remains disabled in the disposable runner because traces can retain authenticated request headers. Test output must not print tokens, pass payloads, or private records.

## Commands and required environment

New commands, not run during this milestone:

```sh
npm run qa:run:assistant -- --students 8
npm run qa:run:assistant-e2e -- --students 8
```

The combined `assistant-e2e` command creates one run-owned PostgreSQL database and executes the assistant API suite before building the web preview and running `tests/a11y/student-assistant.spec.ts` against the same run. It then uses the existing ownership-checked cleanup. The API-only command also performs the runner’s normal migrations, seed, census, and cleanup. Neither command is safe against a persistent database; run only on the authorized Linux environment described in the updated QA plan.

The runner supplies run-specific values. Relevant environment variable **names** include `QA_ENVIRONMENT`, `QA_TEST_RUN_ID`, `QA_DISPOSABLE_AUTHORIZATION`, `QA_DATABASE_NAME`, `QA_DB_HOST`, `QA_DB_PORT`, `QA_DB_USER`, `QA_DB_PASSWORD`, `DATABASE_URL`, `ACCESS_TOKEN_SECRET`, `APP_ORIGIN`, `QA_API_ORIGIN`, `QA_API_PORT`, `QA_APP_ORIGIN`, `QA_WEB_PORT`, `QA_EXTERNAL_DELIVERY`, `QA_ARTIFACT_DIR`, `QA_FIXTURE_VERSION`, `DEMO_SEED`, `DEMO_STUDENTS`, and `DEMO_PASSWORD`. Do not copy local `.env` or `.env.qa`; do not print variable values.

Cleanup remains run-owned: the runner proves run ID/database/role/project/host-port identity and Compose labels before deleting that run’s containers, volume, attachment directory, and temporary environment file. It does not invoke broad Docker prune or target `campussync`/`campussync_qa`. Runtime cleanup was not exercised here.

## Verification status and remaining limitations

No test, lint, typecheck, browser, migration, build, or runner command was executed. The current host remained under the resource floor; the API remained active with the Prisma engine DLL loaded. This milestone prepares coverage but does not establish that the new test files compile or pass.

Before execution, confirm a reviewed private source snapshot includes the dirty worktree, provide an authorized Linux/hosted environment with sufficient resources, and keep external delivery disabled. AUTHZ-01 and 12E.3A remain open until actual disposable PostgreSQL tests and the browser flow pass. No AI provider is configured; these tests exercise the deterministic local assistant only.
