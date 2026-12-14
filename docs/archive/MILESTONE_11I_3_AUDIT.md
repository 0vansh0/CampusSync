# Milestone 11I.3 Audit

Date: 9 December 2026.

## Audit findings and corrections

- Staff landing previously presented itself only as gate operations and did not show the authenticated staff member's department/primary-hostel context. The existing authenticated `/staff/dashboard` response now includes that staff member's title, department, primary hostel inventory and active counter permissions; the command home presents those assignments and corresponding authorized-workspace links.
- The staff home previously linked to the sync queue but did not surface unresolved local operations. It now reads the user/institute-scoped IndexedDB queue and shows persistent interrupted/review-required counts with a direct queue link.
- The shared query hook polled selected `/staff/...` routes while Socket.IO was unavailable, but excluded actual `/operations/staff/checkouts` and `/operations/staff/housekeeping` endpoints. Those existing staff operational endpoints now use bounded 20-second fallback polling when realtime is not live.
- Scanner, admission, checkout, key custody and reconciliation APIs/components exist, but their runtime and multi-counter behaviour cannot be inferred from source presence. No broad operational service was rebuilt.

## Requirement classification

- **IMPLEMENTED AND VERIFIED:** authenticated staff API data shaping at compile time; assignment-aware home UI; current counter permissions drive counter actions; local unresolved-operation alert; bounded staff fallback polling; unit test suite, lint, web/API typechecks and production builds (see results below).
- **IMPLEMENTED BUT NOT VERIFIED:** assignment-specific rendering, queue alert persistence after navigation/refresh, realtime queue invalidation and recovery, scanner camera cleanup, manual lookup permissions, key issuance/return paths, check-in/checkout operation recovery.
- **PARTIALLY IMPLEMENTED:** assignment-specific operational home (department/hostel/counter represented, but role-specific housekeeping/maintenance task summaries and supervisor command metrics are not consolidated); live queue refresh (booking events plus fallback, while not all operational mutations publish outbox events); offline reconciliation alerts (home and queue, not every staff route).
- **NOT IMPLEMENTED:** actual camera switching/torch controls, physical-device/one-handed test evidence, and a verified live queue propagation time measurement.
- **BLOCKED:** authenticated synthetic staff scenarios, scanner/QR outcomes, actual key custody and checkout workflows, multi-counter PostgreSQL concurrency, account-switch/logout IndexedDB tests, independent browser-context realtime tests, and mobile viewport workflow tests.

## Verification evidence

| Check | Result |
|---|---|
| `npm test` | PASS — 61 tests in 13 files |
| `npm run lint` | PASS |
| Web typecheck | PASS |
| API typecheck | PASS |
| Web production build | PASS — entry `index-CuS9XYi-.js` 474.71 kB raw / 148.84 kB gzip; gate-operations chunk 13.96 kB / 4.59 kB gzip; arrival desk remains a separate lazy chunk |
| API production build | PASS |
| Existing Playwright/axe suite | PASS — 4 public/login tests; these are not staff workflow tests |
| PostgreSQL integration | BLOCKED — safety guard requires a seeded database ending `_qa` or `_test`; no database mutation occurred |
| Authenticated staff Playwright/axe workflows | BLOCKED — API session backend unavailable; no synthetic staff browser accounts could be exercised |
| Camera or physical device | NOT RUN — no device/browser camera workflow evidence available |

The staff command home now queries `/staff/check-in/counters` and `/staff/dashboard`. `staff.title`, department and primary hostel originate from the authenticated staff profile; operational permissions remain server-enforced. Existing code comments and inaccessible environment are not treated as runtime proof.

## Release status

This is a partial stabilization checkpoint, not a verified operational release. Use only isolated synthetic QA accounts until the blocked assignment, camera, check-in, checkout, key, concurrency, offline and mobile scenarios have been completed. No database reset was performed.
