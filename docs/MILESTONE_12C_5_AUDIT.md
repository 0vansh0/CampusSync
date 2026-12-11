# Milestone 12C.5 Audit — Offline Security, Accessibility and Browser Push

**Assessment: B. PARTIAL — REQUIRED VERIFICATION OR REMEDIATION REMAINS INCOMPLETE.**

## Environment and change provenance

- Source revision captured by disposable runner: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; working tree was dirty and already held prior-milestone changes.
- All mutating browser runs used `npm run qa:run -- --suite <suite> --students 8` with disposable `campussync_test_<run-id>` DB and matching restricted role, loopback PostgreSQL, run-owned volume, fixture version `12c1-v1`, and external delivery disabled.
- Successful smoke: `733b0474291c`, baseline 8 students/600 rooms/1,500 beds; 1/1 authenticated profile test passed, no booking records, cleanup verified.
- Accessibility baseline: `a83f5e674d9f`, all three authenticated portal scans failed contrast. Follow-up `4a9071eea8ab` passed 3/3 student/admin/staff portal axe scans after targeted muted-slate tokens and reduced-motion stable-state scanning. Both disposable runs captured unchanged census and verified cleanup.
- Offline browser extension: `a9e41ca98284` exposed a test expectation error (pass issuance endpoint returned 201, not expected 200); cleanup verified. `e7a17ba813e8` then reached the save stage but no active worker was found. `08068583f552` verified a real booking, pass issuance, explicit save and IndexedDB pass metadata, plus pass recovery after online refresh; the active worker still did not control the refreshed page, so the test stopped before going offline. Booking/outbox records were captured in final census before run-owned cleanup. Persistent main and manual QA databases were not used.
- Root unit tests: `npm test` — 17 files, 74 tests passed.
- Root lint: `npm run lint` — exit 0 after removing one unused test variable in the existing physical-operations integration test.
- Root typecheck: `npm run typecheck` — exit 0; Prisma generation was current and API seed/web TypeScript checks passed.
- Root production build: `npm run build` — exit 0. Web output had a 485.78 kB entry JS chunk (151.75 kB gzip), 334.64 kB largest secondary chunk (99.92 kB gzip), and 90.44 kB CSS (16.05 kB gzip); no >500 kB chunk warning in this final root build.

## Implemented changes

- `apps/web/public/offline.html`: supports a minimal pass display for the Digital Pass route using only the current tab's owner selector and user+institute filtered IndexedDB data; it warns that validity is unknown and admission requires online verification. Expired QR output is hidden. Text is assigned via `textContent`.
- `apps/web/public/sw.js`: cache version advanced to v2, preserves API bypass and activation cleanup.
- `apps/web/src/main.tsx`: registers the production service worker at app startup rather than waiting for the `load` event.
- `apps/web/src/services/offline-pass-vault.ts`, `apps/web/src/services/api.ts`, `apps/web/src/services/AuthIsolation.tsx`, `apps/web/src/features/immersion/portals.tsx`: tab-scoped owner selector, logout/account-change cleanup request, expired pass explanatory state, online/offline display, and authoritative booking/pass fetch before online reconciliation.
- `apps/web/src/styles.css`: accessible slate muted-text tokens for low contrast surfaces.
- `tests/a11y/authenticated-portals.spec.ts`: reduced-motion stable authenticated scans with detailed node diagnostics.
- `tests/a11y/realtime-booking.spec.ts`: authentic booking/pass save path, sanitized IndexedDB check and offline-refresh attempt.
- `scripts/qa-run.mjs`: added a dedicated `authenticated-a11y` disposable browser suite selector.

## Blocker decisions

| Blocker | Decision | Evidence / outstanding requirement |
|---|---|---|
| OFF-01 | OPEN — PARTIAL | Backend-issued pass, explicit save and IndexedDB metadata verified. Browser did not become service-worker-controlled after refresh; offline refresh, expiry lifecycle, revocation/replacement, two-account logout isolation and actual Cache Storage inventory remain unverified. |
| A11Y-01 | OPEN — PARTIAL | 3/3 authenticated portal axe scans pass after contrast correction. Historical admin accessible-name mismatch and login contrast were not independently proven resolved; full protected route/state coverage, keyboard workflows, English/Hindi, responsive reflow and assistive technology remain unrun. |
| PUSH-01 | BLOCKED / NOT CONFIGURED | Worker handler exists; no subscription ownership API/storage, provider/VAPID configuration or authorized sandbox delivery. No permission request or delivery was attempted. In-app notifications remain available. |

## Accessibility findings

Pre-fix authenticated scan reported `color-contrast`, including 4.48:1 (`#62748e` on `#f7f8fc`), 4.34:1 on `#f1f5f9`, and 2.56:1 (`#90a1b9` on `#fbfcfd`). The slate neutral token adjustment resolved those three authenticated dashboard scans. The previously reported administrator accessible-name mismatch was not reported by this current three-route scan; it is not claimed fixed.

## Offline limitations

The local QR image is browser-origin data, not encrypted device storage. A same-origin script or someone controlling the profile can read it. Offline display uses the device clock for an advisory expiration label only and cannot know a remote revocation until reconnecting. A downloaded PDF, screenshot or copied QR image cannot be remotely removed. No offline state permits physical admission.

## Push status

`WEB_PUSH_DELIVERY_TEST_REPORT.md` records the unavailable provider path. Existing worker tests are unit tests only. No real delivery, subscription, user permission, or notification click from a push payload was tested.

## Quality gate status

| Command/scenario | Actual result |
|---|---|
| `npm test` | PASS — 17 files / 74 tests |
| `npm run lint` | PASS — exit 0 |
| `npm run typecheck` | PASS — exit 0 |
| `npm run build` | PASS — exit 0; output sizes recorded above |
| Disposable authenticated profile | PASS — 1/1 |
| Disposable authenticated student/admin/staff axe | PASS — 3/3 after remediation |
| Real pass explicit save and IndexedDB metadata | Reached and passed in `08068583f552` |
| Offline refresh via controlling service worker | FAILED — no controller after online refresh |
| Expiration/revocation/replacement/cross-account offline browser | NOT RUN / NOT VERIFIED |
| Browser push end-to-end delivery | BLOCKED — no configured provider |
| Physical keyboard / screen reader / device | NOT RUN |

No main database reset, production deployment, real notification or physical-device test occurred. The overall milestone remains partial; do not close OFF-01, A11Y-01 or PUSH-01 based on these results.
