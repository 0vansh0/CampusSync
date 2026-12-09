# Milestone 11I.6 audit

## Executive summary

Source audit found a shared IndexedDB queue that loaded all account rows before filtering and automatically deleted unresolved operational references older than 30 days. Student profile preferences also used a global localStorage key and serialized phone/guardian contact data. These defects were corrected. Cross-tab logout/account-change signals, query cache cleanup, a local logout tombstone, account-scoped local preferences, IndexedDB user indexing, counter assignment filtering, and resolved-only retention were added.

The service worker already bypasses `/api/`; Express already sets `Cache-Control: no-store` for all API routes. No offline pass vault or browser push handler was found. Authenticated runtime, PostgreSQL, physical-device, and screen-reader testing remain unverified; milestone completion cannot be claimed.

## Requirement classification

| Area | Status |
|---|---|
| Browser storage source inventory | IMPLEMENTED BUT NOT VERIFIED at runtime |
| IndexedDB read scoping by account/institute/current counter | IMPLEMENTED; pure unit-tested, browser migration not verified |
| Unresolved operation retention | IMPLEMENTED; pure unit-tested, runtime persistence not verified |
| Account-scoped UI preferences / legacy cleanup | IMPLEMENTED BUT NOT VERIFIED in browser |
| Local logout and cross-tab invalidation | IMPLEMENTED BUT NOT VERIFIED in independent authenticated contexts |
| Prevent cross-account 401 retry | IMPLEMENTED BUT NOT VERIFIED with auth integration |
| Service-worker API cache restriction | IMPLEMENTED AND VERIFIED in public browser Cache Storage inspection |
| Offline Digital Pass store/revocation | NOT IMPLEMENTED |
| Safe manual operation reconciliation | PARTIALLY IMPLEMENTED; runtime lost-response tests blocked |
| Full offline booking and staff operation test matrix | BLOCKED |
| Public-page/login accessibility automation | IMPLEMENTED AND VERIFIED: 6 Playwright tests passed; 2 axe page scans reported no violations |
| Login keyboard focus at 320px | IMPLEMENTED AND VERIFIED: passed |
| Full keyboard-only authenticated workflow coverage | BLOCKED |
| Manual screen-reader coverage | BLOCKED / NOT VERIFIED |
| Accessibility CI | IMPLEMENTED for public pages only |

## Commands and evidence

Actual local results: `npm test` passed, 15 test files / 66 tests; `npm run typecheck` passed; `npm run lint` passed; `npm run build` passed (2,266 modules transformed; main JS 482.98 kB / 150.92 kB gzip; CSS 91.87 kB / 16.45 kB gzip); `npm run test:a11y` passed, 6 Playwright tests including public axe checks, service-worker cache inspection, login keyboard focus, language persistence, and reduced motion. The preview logged `ECONNREFUSED` for `/api/auth/refresh` and `/api/public/schedule` because API was not running; these tests did not exercise private routes.

Database-backed tests are only run if their safety guard confirms an isolated test database; the seed-dependent authentication suite was not run against the unverified workspace. No database reset or deployment was performed.

No before/after authenticated IndexedDB dump or screenshots are claimed. The source-level issue and correction are described in `INDEXEDDB_ACCOUNT_ISOLATION.md`. The browser Cache Storage assertion inspects public assets only.

## Remaining blockers

Offline saved pass/revocation synchronization is absent. Staff assignment revocation may leave an inaccessible local unresolved record without a separate authorized recovery surface. Full independent-tab logout/account-switch tests, server-committed lost-response recovery tests, PostgreSQL concurrency tests, authenticated axe/manual keyboard routes, and assistive technology testing need an isolated running test environment.
