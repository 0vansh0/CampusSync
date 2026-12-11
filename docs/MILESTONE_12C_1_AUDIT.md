# Milestone 12C.1 — Deterministic QA Fixture Isolation Audit

**Scope:** SIM-01 only. No production infrastructure, unrelated features, or other blocker closures are included.

## Assessment

**A. SIM-01 RESOLVED AND VERIFIED.** Automated runs now use disposable per-run PostgreSQL databases and deterministic fixture generation, and the required repeatability, integration and authenticated browser smoke checks executed against isolated targets. The persistent `campussync_qa` database was retained and its reported census was unchanged. Other release blockers remain open; this assessment does not approve Milestones 12A, 12B or 12C, and is not production readiness.

## Source revision and environment

- Source revision recorded in the test manifests: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; the working tree was dirty, so this is not a commit of the changes audited here.
- Runtime: Windows 11, Node v24.17.0, Prisma 6.19.3, PostgreSQL 16 Alpine in Docker Desktop, Playwright Chromium headless.
- Existing manual QA: `campussync_qa`, role `campussync_qa`, host loopback port 55432, 29 migrations. No reset or direct test mutation was performed against it.
- Automated runs: unique `campussync_test_<run id>` database and non-superuser role, reserved loopback DB/API/web ports, independent Compose project and volume, generated run-only secrets, run-scoped attachment directory, and `QA_EXTERNAL_DELIVERY=false`.

## Root cause

Previous guarded integration suites correctly rejected the production/main DB but all targeted the one persistent `campussync_qa` database. Their committed fixtures and test writes had no per-run ownership boundary or final cleanup. Stable fixture upserts mixed with random test records accumulated across runs; the shared QA API also had an embedded worker operating against the persistent QA DB. The inventory benchmark alone rolled its writes back. The guard answered “is this QA?” but not “does this test run own the records?”

Historical rows in `campussync_qa` were not deleted because ownership is ambiguous and the user explicitly required preserving that database.

## Implemented changes

- Added a fail-closed disposable-mode branch to `apps/api/src/config/qa-safety.ts`; validates explicit authorization, run-bound DB/role, exact `DATABASE_URL`, loopback and reserved port/origin/storage settings, external delivery disabled and live PostgreSQL identity/non-superuser status.
- Added isolated PostgreSQL lifecycle in `docker-compose.qa-run.yml`, `scripts/qa-run-init.sh`, `scripts/qa-preflight.ts`, `scripts/qa-run.mjs` and `scripts/qa-census.ts`. Each run owns its Compose project, named DB volume, generated credentials, ports, attachment path, logs, manifest, census and cleanup.
- Added deterministic synthetic enrichment in `apps/api/prisma/qa-run-fixtures.ts`; uses the existing base and immersion seed builders. Synthetic Asima Girls Hostel is identified as QA-only, not factual capacity.
- Added schema fingerprint-aware Prisma generation in `scripts/prisma-generate.mjs`, and routed the root generation command and disposable runner through it. It reuses the generated client only when the current schema hash marker matches and the client exists; otherwise it runs Prisma generation.
- Allowed a seed-only 120-second transaction timeout for releasing large synthetic phase inventory; the application transaction default remains 30 seconds.
- Removed a developer real-name overwrite from `seed-immersions.ts`; the browser smoke had caught that synthetic seed privacy/determinism defect.
- Added authenticated Playwright smoke test `tests/a11y/authenticated-smoke.spec.ts`; retained the full axe suite and its failures without weakening assertions.
- Added disposal paths/commands and ignored `.qa-runs/` plus the local Prisma schema hash marker.
- Added the fixture, lifecycle, census and repeatability documentation listed below.

## Fixture and isolation evidence

`npm run qa:run:repeat -- --suite auth --students 8` exited 0. Both runs used fixture version `12c1-v1`, applied 29 migrations, generated the same full model census, passed authentication integration tests 9/9, and removed their own container and volume:

| Run | Database | Fixture baseline and final census | Auth | Cleanup |
|---|---|---|---:|---|
| `88d4b232f193` | `campussync_test_88d4b232f193` | Identical all-model counts; 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings, 0 outbox | 9/9 | Verified |
| `f6d9d73b48d7` | `campussync_test_f6d9d73b48d7` | Identical to run 1 baseline/final | 9/9 | Verified |

The first run's only after-suite delta was the expected `AuditLog` increase 20→25 from auth audit writes. The second baseline was identical to the first. Its `repeatability-2026-12-10T09-14-41-000Z.json` records `identicalBaselineCensus: true`. An earlier pair also passed before the developer-name seed correction.

Fixture summary for each 8-student run: 6 verified and 2 pending/incomplete synthetic students, both female phases, both configured phases, 5 staff, 2 admin accounts, synthetic male/female hostel examples, 15 floors, 600 rooms, 1,500 beds, 2,660 phase bed allocations, and a shared physical key. A restricted administrator is not represented because current schema permissions have no restricted admin scope model; this is not fabricated as a role.

## Runtime results

| Command / run | Actual result |
|---|---|
| `npm run qa:run:repeat -- --suite auth --students 8` | Exit 0; auth 9/9 in each isolated run; identical baselines; both cleanups verified |
| `npm run qa:run:integration -- --students 8` (`c2c4acf447c4`) | Auth 9/9, inventory 9/9, immersion 13/13 passed; realtime initially failed because test time was passed to hold creation but omitted from confirmation. The disposable run was censused and cleaned. |
| `npm run qa:run:integration -- --students 8` (`8a79d36e1f22`) | Exit 0; auth 9/9, inventory 9/9, immersion 13/13 and realtime outbox 1/1 passed in one disposable database after the test clock correction. Baseline/post-test census captured; run-owned container and volume cleanup verified. |
| `npm run qa:run -- --suite realtime --students 8` (`36220d9ce105`) | After correcting the test clock at confirmation, 1/1 PostgreSQL outbox rollback test passed; no confirmation event persisted for the rolled-back transaction; disposable cleanup verified. |
| `npm run qa:run -- --suite browser-smoke --students 8` (`a8dc7cb64429`) | 1 authenticated browser test passed in 5.9s: login, student overview route, API profile 200, synthetic name/email/roll identity; before/after census identical; cleanup verified. |
| `npm run qa:run:e2e -- --students 8` (`bdc6ab8cbb3e`) | 6 passed, 4 failed; all failed checks are existing axe contrast violations on login and authenticated portal screens. The configured authenticated portal routes rendered, but those scans did not pass. Run cleanup verified. This A11Y finding remains open and is not part of SIM-01. |
| `npm test` | Exit 0; 74 unit tests across 17 files passed, including QA safety guard tests. |
| `npm run typecheck` | Root command exit 0; Prisma generation wrapper, API typecheck, seed TS config and web typecheck passed. |
| `npm run lint` | Exit 0 across apps, packages and tests. |
| `npm run build` | Root command exit 0; API and web production builds passed. Vite emitted its existing large-chunk warning in browser-run logs; bundle optimization is out of scope. |
| `git diff --check`, `node --check scripts/prisma-generate.mjs`, `node --check scripts/qa-run.mjs` | Exit 0; no whitespace or script syntax errors. |
| `npm run qa:status`, `npm run qa:report` after runs | Exit 0; manual QA counts stayed at the baseline below. Local API health returned HTTP 200 after restart. |

Failed attempts are retained in local ignored `.qa-runs` evidence; each failed disposable environment captured post-test census and verified cleanup. The final combined integration run passed all four suites in one disposable database. Earlier failure evidence is retained and does not replace the final successful run result.

## Persistent QA preservation

Before and after disposable runs, `npm run qa:status` and `npm run qa:report` verified the same manual QA database identity and 29 migration records. Counts remained: 1,008 students, 2 admins, 5 staff, 14 hostels, 2,167 rooms, 6,753 beds, 58 bookings, 0 holds, 27 invitations, 27 passes, 0 admissions and 0 custody records. This establishes count stability, not a row-level checksum of all manual QA records.

## Worker isolation

The application worker loops are embedded in `apps/api/src/server.ts` and use the API process's single Prisma client. Disposable E2E launched that API process with the generated disposable environment, so its worker database client targets the same run-owned DB. Playwright shut down its run-scoped API before the lifecycle removed that database. No independently deployed worker service exists in the repository or was tested here; external communication delivery stayed disabled.

## Safety guard tests

`tests/qa-safety.test.ts` runs within the unit suite and covers valid manual/disposable configs, main URL rejection, absent authorization, mismatched host/role/environment/DB URL/credentials, delivery enablement and invalid disposable identity. Live preflight then verified each successful run's actual DB/role/server identity before migrations. Forbidden targets were validation-only; no mutation was attempted against `campussync`.

## Documentation

- `QA_FIXTURE_ISOLATION.md`
- `QA_TEST_RUN_LIFECYCLE.md`
- `DETERMINISTIC_FIXTURE_MANIFEST.md`
- `QA_BASELINE_CENSUS.md`
- `QA_FIXTURE_REPEATABILITY_REPORT.md`
- `LOAD_TEST_FIXTURE_SETUP.md`
- `QA_DATABASE_ISOLATION.md`
- `QA_DATABASE_SAFETY_GUARD.md`
- `RELEASE_BLOCKERS.md`

## Limitations and unrelated blockers

The full axe E2E suite still has four failures, restricted-admin fixture coverage is unavailable in the current permission schema, and larger population profiles were not exercised. This milestone does not resolve RTA-01, AUTHZ-01, OPS-01/02, TX-01, OFF-01, DEP-01, LOAD-01, PERF-01, A11Y-01 or PUSH-01. No load test, broad concurrency test, physical operations, all-role E2E or production readiness is claimed.
