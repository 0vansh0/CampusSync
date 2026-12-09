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
