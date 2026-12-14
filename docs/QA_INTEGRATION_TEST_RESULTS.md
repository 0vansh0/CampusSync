# QA Integration Test Results

Environment: Windows local workspace, Node 24.17.0, npm 12.2.1, PostgreSQL 16 QA container, Prisma 6.19.3. All database-mutating integration suites passed the shared environment and live database identity guard.

| Command | Result | Evidence |
|---|---|---|
| `npm run qa:migrate` | PASS | 29/29 existing migrations applied to `campussync_qa` |
| `npm run qa:generate` | PASS | Prisma Client generated |
| `npm run qa:seed` | PASS | 1,000 students; 600 rooms; 1,500 beds; December phase release completed |
| `npm run qa:test:integration` | PASS | 9 tests |
| `npm run qa:test:inventory` | PASS after fixture correction | 9 tests; invalid `audience: All` changed to valid synthetic `MEN` |
| `npm run qa:test:immersion` | PASS after fixture/expectation corrections | 11 tests; female inventory now uses the synthetic women hostel; importer expectation matches field-specific validation |
| `npm run qa:test:realtime` | PASS after reseeding | 1 PostgreSQL rollback/outbox test |
| `npm test` | PASS | 70 unit tests across 16 files |
| `npm run typecheck` | PASS | Root command; API, seed TS config, and web typechecks |
| `npm run build` | PASS | Root command; API and web production builds |

The first inventory run had 6 failures caused by stale test inputs; after corrections all 9 passed. The first immersion run had 8 failures due to women’s beds assigned to a men’s hostel and stale expectations; after corrections the suite passed. The first outbox run failed because the previous immersion suite had modified a shared seeded student; rerunning the guarded seed restored the fixture and the outbox test passed. This reveals cross-suite fixture coupling and means repeatable suite ordering/cleanup is not yet fully resolved.

## Playwright

The first authenticated Playwright run against QA preview/API observed 3 passes and 7 failures, followed by one worker teardown error after about 11 minutes. It found contrast issues and a hang awaiting `navigator.serviceWorker.ready`. The harness was changed to one worker and to inspect registered cache storage without waiting indefinitely.

The second `npm run qa:test:e2e` run observed 6 passes and 4 failures in about 1 minute 30 seconds. Passed checks: public landing axe scan, service worker cache API exclusion, keyboard focus, 320px reflow, language persistence, and reduced motion. Failed checks: Student axe scan (29 color-contrast nodes), Administrator axe scan (2 color-contrast nodes and 1 `label-content-name-mismatch` node), Staff axe scan (1 color-contrast node), and approved Login axe scan (1 color-contrast node). Student, Administrator and Staff login flows reached their protected pages. These are actual accessibility findings; the approved login design was not changed in this infrastructure milestone.

Existing Playwright tests captured `test-results/campussync-login-en.png` and `test-results/campussync-login-hi.png`. Failure traces/contexts remain in ignored `test-results/`; do not include them in distributable archives.

The final read-only QA census after suites ran found 1,003 student profiles, 2 admins, 5 staff, 6 hostels across Unspecified/Women/Men variants, 926 rooms, 2,633 beds, 24 booking records, 1 active hold, 12 invitations, 12 passes, no physical admissions, and 6 demo phases. These counts include test-generated records, not an initial clean seed or institutional data.

Integration tests do not substitute for cross-browser reservation propagation or full physical check-in, key custody, offline, and mobile-device workflows. Those remain unverified.

## Milestone 12C.1 disposable-run execution (2026-12-10)

The 12C.1 lifecycle creates a new disposable PostgreSQL database, non-superuser role and Compose volume for each automated run; it does not use the persistent manual QA DB described by earlier rows above. The historical accumulated census and test results above are retained as evidence of the original SIM-01 problem.

| Command / run | Result |
|---|---|
| `npm run qa:run:repeat -- --suite auth --students 8` | Exit 0; two distinct DBs (`0d5f5c53b8bf`, `a33b6bbafdb7`), auth 9/9 each, identical full baseline count map, per-run volume/container cleanup verified |
| `npm run qa:run:integration -- --students 8` | Auth 9/9, inventory 9/9, immersion 13/13 passed; the realtime test initially failed because confirmation used actual time. Captured census and verified disposable cleanup. |
| `npm run qa:run:integration -- --students 8` (`8a79d36e1f22`) | Exit 0; auth 9/9, inventory 9/9, immersion 13/13 and realtime outbox 1/1 passed in one isolated run. Baseline and post-test census captured; disposable container/volume cleanup verified. |
| `npm run qa:run -- --suite realtime --students 8` | 1/1 passed after passing the same explicit test time into hold creation and confirmation. The forced transaction rollback left no confirmation outbox event. Cleanup verified. |
| `npm run qa:run -- --suite browser-smoke --students 8` | 1/1 authenticated browser smoke passed: synthetic student login, `/student/overview`, profile 200, expected synthetic name, email and roll; census unchanged; cleanup verified. |
| `npm run qa:run:e2e -- --students 8` | 6 passed, 4 failed; login and three authenticated portal axe scans found existing serious contrast violations (the administrator scan also found a label/name mismatch in the previous detailed report). API and web services used the disposable run. Cleanup verified. |

During the first smoke attempt, the browser found `seed-immersions.ts` replacing the synthetic account name with a developer's real name. That override was removed. A concurrent quality run also caused the synthetic inventory-release transaction to exceed the default 30-second seed timeout; only the phase seed call now uses a 120-second limit. A subsequent fresh isolated browser run passed.

The persistent manual `campussync_qa` database was independently checked before/after; it remained at 1,008 students, 14 hostels, 2,167 rooms, 6,753 beds, 58 bookings, 27 invitations, 27 passes, 0 admissions and 0 custody rows. See `QA_BASELINE_CENSUS.md` and `archive/MILESTONE_12C_1_AUDIT.md`.

## Milestone 11I.9 follow-up execution (2026-12-09)

The audit reran suites through `scripts/qa.mjs` after verifying the database identity. The first pre-change baseline run of `npm run qa:test:integration` failed 8/9 because accumulated synthetic operation rooms inflated the test's broad institute room count to 620. `tests/auth.integration.test.ts` now counts canonical seed-format room numbers; the guarded rerun passed 9/9. This change does not delete the extra synthetic test rooms or alter database state.

Current guarded results: `qa:test:inventory` PASS 9/9; `qa:test:immersion` PASS 13/13 (including supervisor recovery authorization and pass metadata institute scope); `qa:test:realtime` PASS 1/1 PostgreSQL outbox rollback test. Root unit tests passed 72/72, root lint passed, and root build/typecheck passed. A browser-based IndexedDB helper test passed owner scope, cross-account denial, cleanup, and expiry assertions. The current Playwright run completed 6/10; three authenticated axe scans and the login axe scan failed on contrast/label findings. It did not perform the requested cross-browser booking propagation or physical operation workflows.
