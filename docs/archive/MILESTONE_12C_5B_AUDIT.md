# Milestone 12C.5B — Service Worker Control and Offline Security Audit

**Assessment: B. PARTIAL — the confirmed worker-control failure is corrected and offline navigation, refresh, and expiry passed; OFF-01 lifecycle evidence is still incomplete.** A11Y-01 and PUSH-01 remain separate and open/not configured as appropriate.

## Proven root cause and correction

The disposable QA runner keeps `NODE_ENV=development` for the API and inherits it into Playwright's Vite build. The app used `import.meta.env.PROD` to conditionally register the service worker. Vite therefore removed the registration block from the production-preview bundle. The public `/sw.js` file existed with the expected JavaScript response and the root-scope worker already called `clients.claim()`. Origin, secure context and scope were correct. The actual defect was the build-mode predicate.

`apps/web/src/main.tsx` now checks `import.meta.env.MODE === 'production'`; production web preview registers the worker regardless of API `NODE_ENV`, while Vite development mode does not. `tests/a11y/realtime-booking.spec.ts` now tests real-time synchronization independently. New `tests/a11y/offline-pass-lifecycle.spec.ts` is selected through `npm run qa:run -- --suite offline-pass --students 8`.

## Runtime evidence

- Historical repeat `9719e822b474` failed at the controller assertion after booking; cleanup verified.
- Offline pass run `2adce79a2429` passed 1/1. It created a real booking and pass, saved the record explicitly, inspected owner metadata, confirmed an active root-scoped controller, navigated/refreshed offline, verified the stale/advisory warning and expiry behavior, and inspected Cache Storage without finding `/api/` entries.
- Screenshot rerun `a9ffd72177ee` passed the same 1/1 lifecycle assertions and generated screenshots with QR images masked.
- Final diagnostic run `a57942fbb9bf` passed 1/1, asserted IndexedDB persistence, verified `/sw.js` HTTP 200 with JavaScript content type, confirmed the worker still controlled the refreshed page, and recorded zero registration warnings, service-worker console errors, or page errors. It generated the sanitized screenshots used in the lifecycle report.
- The test's actual PostgreSQL assertion found the confirmed synthetic booking and issued pass before cleanup. Baseline: 0 bookings / 0 outbox; final before cleanup: 1 booking / 2 outbox. Disposable DB and volume cleanup verified.
- Realtime regression run `572276cdcd52` passed 1/1 independently. Admin reservation/metric, assigned staff expected arrivals, and Student B availability updated; unrelated student received zero private domain events. Its single outbox-created-to-render-assertion proxy was 1,784 ms. This is not a percentile.
- Root `npm test`: 17 files / 74 tests passed. Root `npm run lint`, `npm run typecheck`, and `npm run build` passed. Build still reports the existing 485.78 kB entry chunk and a 334.64 kB secondary chunk; this milestone did not optimize them.

## Working-tree files changed

- `apps/web/src/main.tsx`
- `scripts/qa-run.mjs`
- `tests/a11y/realtime-booking.spec.ts`
- `tests/a11y/offline-pass-lifecycle.spec.ts`
- This report and the service-worker/offline evidence reports listed below.

Source revision at the start of work was `f259c5a15e43e825905cb096b03111136446806e`; working tree was clean. Current changes are local and uncommitted.

## Requirement status

| Requirement | Status | Evidence / gap |
|---|---|---|
| Diagnose controller failure and correct root cause | IMPLEMENTED AND VERIFIED | Build-mode predicate fixed; preview and QA controller evidence |
| Independent offline browser suite | IMPLEMENTED AND VERIFIED | `offline-pass` selector; run `2adce79a2429`, 1/1 |
| Backend-issued pass and explicit save | IMPLEMENTED AND VERIFIED | Actual browser/API/DB-backed synthetic journey |
| Offline navigation and refresh | IMPLEMENTED AND VERIFIED | Real browser offline mode and worker-controlled navigation |
| Stale validity warning and expiry QR hiding | IMPLEMENTED AND VERIFIED | Browser clock advanced beyond actual pass expiry; QR hidden |
| Cache Storage API exclusion | IMPLEMENTED AND VERIFIED | Actual cache inventory assertion found no `/api/` entries |
| Remote revocation and replacement reconciliation | NOT VERIFIED | No cancellation/room-change/swap browser scenario in this run |
| Same-profile logout/account switching cleanup | NOT VERIFIED | No second-account browser storage lifecycle executed |
| Legacy service-worker cache upgrade | NOT VERIFIED | No old/new worker migration browser scenario |
| Realtime regression after split | IMPLEMENTED AND VERIFIED | `572276cdcd52`, 1/1; one timing sample only |
| A11Y-01 | OPEN | Existing 3 portal scans passed historically; login/admin-name and broad/manual matrix remain |
| PUSH-01 | BLOCKED / NOT CONFIGURED | Provider and subscription ownership remain unavailable; no delivery claimed |
| OFF-01 | OPEN — PARTIAL | Core offline view verified; required revocation/replacement/account-isolation evidence remains |

No main or persistent QA database was targeted. External notification delivery remained disabled. The single-instance tests do not assert distributed Socket.IO behavior.
