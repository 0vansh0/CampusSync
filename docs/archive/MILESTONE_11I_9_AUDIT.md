# Milestone 11I.9 Audit

**Overall assessment: C. BLOCKED — CRITICAL DEFECTS OR MISSING REQUIRED TEST EVIDENCE.** Do not advance to 12A, deploy, or describe the prototype as production-ready.

## Environment and actual verification

Dedicated PostgreSQL 16 QA target was verified as database/role `campussync_qa` / `campussync_qa` at loopback port 55432, with 29 migrations. QA API health returned OK and the QA frontend returned HTTP 200. Main database was not a target of any command. Baseline was captured before source changes: auth integration failed 8/9 because synthetic tests had accumulated twenty non-seed rooms; inventory 9/9, immersion 11/11, and outbox rollback 1/1 passed. After targeted fixes: auth 9/9, inventory 9/9, immersion 13/13, outbox rollback 1/1 passed.

Root unit tests passed 72/72 across 17 files; root typecheck (included in `npm run build`) and lint passed. The final root production build passed: 2,268 modules transformed; entry JavaScript 485.58 kB (151.67 kB gzip); largest secondary chunk 334.64 kB (99.92 kB gzip); CSS 91.87 kB (16.45 kB gzip). Playwright ran ten tests: 6 passed, 4 failed (three authenticated axe scans and login axe scan). Two actual Chromium IndexedDB helper runs passed eight storage assertions.

## Changes

- Offline pass vault uses owner/institute/booking scoping, minimal record fields, explicit save/remove, expiry pruning, logout/account-switch cleanup and online pass identity reconciliation.
- `passMetadata` now returns the institute identifier needed for storage isolation; token hashes remain omitted.
- Service worker handles push display and same-origin notification clicks. There is no push subscription backend/provider or actual delivery.
- Administrator-only interrupted-operation lookup and Recovery page provide an audited, non-replaying supervisor path.
- Auth seed-room expectation ignores extra historical synthetic rooms by checking seed-format identifiers rather than all accumulated institute rooms.

## Requirement classification

| Requirement area | Classification |
|---|---|
| QA database identity and guard | IMPLEMENTED AND VERIFIED |
| Auth/inventory/immersion/outbox integration suites | IMPLEMENTED AND VERIFIED for the listed scenarios |
| Full student browser booking + Digital Pass lifecycle | BLOCKED — not run end-to-end |
| Gender/category direct API enforcement | IMPLEMENTED BUT NOT VERIFIED end-to-end in this run |
| Booking concurrency | PARTIALLY IMPLEMENTED AND VERIFIED by current integration cases; independent browser last-bed test not run |
| Real-time cross-portal browser synchronization | BLOCKED |
| Offline Digital Pass storage | IMPLEMENTED AND VERIFIED at helper/storage assertion level; UI/revocation lifecycle only partial |
| Browser push handler | IMPLEMENTED AND VERIFIED by two unit tests |
| Push subscription/provider/delivery | NOT IMPLEMENTED / NOT CONFIGURED |
| Supervisor recovery lookup | IMPLEMENTED AND VERIFIED for pending lookup and role denial; committed/revoked-assignment scenario not run |
| Physical admission, checkout, shared key custody | BLOCKED — runtime evidence absent |
| Waitlist, room change/swap, emergency allocation | IMPLEMENTED BUT NOT VERIFIED for full milestone scenarios |
| Authenticated accessibility | FAILED: 4 of 10 Playwright tests failed, 6 passed |
| Mobile hardware and manual assistive technology | NOT VERIFIED |
| Root typecheck, lint, unit tests | IMPLEMENTED AND VERIFIED |
| Final production build | PENDING final rerun after last UI file change |

## Remaining release gate

The four axe failures and missing browser-level reservation propagation, physical operations, shared-key, and full offline revocation evidence keep this milestone blocked. External push delivery is explicitly unavailable. No provider messages were sent. Refer to the blocker register and individual reports for details.
