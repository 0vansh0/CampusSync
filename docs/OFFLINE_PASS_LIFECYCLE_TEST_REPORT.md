# Offline Digital Pass Lifecycle — Milestone 12C.5B Update

## Executed disposable browser run

Command: `npm run qa:run -- --suite offline-pass --students 8`

Run `2adce79a2429` passed 1/1 Playwright test against isolated database/role `campussync_test_2adce79a2429`, loopback port 55433, fixture version `12c1-v1`, and external delivery disabled. Baseline census was 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings, and 0 outbox rows. Final pre-cleanup census recorded 1 synthetic booking and 2 outbox events. The runner verified cleanup of the run-owned database container and volume; the manual QA project was untouched.

Sanitized diagnostic rerun `a57942fbb9bf` passed 1/1 with identical baseline/final census and verified cleanup. Its screenshots mask QR images; use these files for review and sharing. The diagnostic captured the worker script probe (HTTP 200, `text/javascript`), activated root-scoped worker, controller before and after refresh, and zero worker-registration warnings, worker console errors, or page errors. The service-worker script fetch is not exposed as a page response event by Playwright, so the test uses an explicit same-origin script probe alongside the actual controller evidence.

The browser signed in the synthetic Phase 2 student, booked released compatible inventory, retrieved an API-issued pass, explicitly saved it, and inspected IndexedDB metadata without logging the QR payload. The saved row was owned by `demo-student-0001` / `demo-institute`, associated with the committed booking and issued pass, and had original saved/expiry timestamps.

Worker diagnostic: secure context `http://127.0.0.1:5170`; scope `http://127.0.0.1:5170/`; script `/sw.js`; state `activated`; controller `/sw.js` before and after refresh. The browser navigated to the pass route and refreshed while network was disabled. The offline document showed the saved pass, synchronization/expiration information, and the warning that it cannot authorize admission. A clock-only browser test advanced beyond the recorded expiry; the expiry warning appeared and the QR image was hidden.

Sanitized screenshots (synthetic pass only):

![Online Digital Pass with QR image masked](../.qa-runs/a57942fbb9bf/artifacts/offline-pass-online.png)

![Saved Digital Pass displayed offline with QR image masked](../.qa-runs/a57942fbb9bf/artifacts/offline-pass-offline.png)

![Expired offline pass with QR hidden](../.qa-runs/a57942fbb9bf/artifacts/offline-pass-expired.png)

Cache Storage contained the `campussync-shell-v2` offline shell, manifest, logo, and hashed static app assets. The test asserted no cached URL began with `/api/`. It did not find private API data in the inspected cache keys. Screenshots are retained with the run artifacts at `.qa-runs/2adce79a2429/artifacts/offline-pass-online.png`, `offline-pass-offline.png`, and `offline-pass-expired.png`.

## Historical attempts retained

| Run | Result | Finding | Cleanup |
|---|---|---|---|
| `a9e41ca98284` | Failed | Test expected 200 where pass issuance returned 201 | Verified |
| `e7a17ba813e8` | Failed | No active worker surfaced in the test | Verified |
| `08068583f552` | Failed | Active worker did not control refreshed page | Verified |
| `9719e822b474` | Failed | Current baseline repeated worker-control failure; booking had committed before assertion | Verified |
| `90fdb3f1b348` | Failed | Test helper incorrectly expected a student URL after admin login | Verified |
| `c415df684d3b` | Failed | Selector expected “Get QR pass”; UI correctly showed “Refresh QR pass” | Verified |
| `deb61e178fc7` | Failed after lifecycle assertions | Test used non-existent Prisma delegates for final DB assertion; offline navigation/refresh and expiry assertions had passed | Verified |
| `8b721d1cea0d` | Failed before booking | Full-page navigation/refresh-token behavior returned to login; no booking was committed | Verified |
| `2adce79a2429` | **Passed** | Dedicated offline scenario, worker control, offline refresh, expiry, Cache Storage inventory and DB record assertions | Verified |
| `a9ffd72177ee` | **Passed** | Repeated full lifecycle and generated QR-masked screenshots | Verified |
| `737564ce3af9` | Failed after lifecycle assertions | Test incorrectly expected the worker's network fetch to appear as a page response event | Verified |
| `43006c2a59aa` | Failed before IndexedDB persistence assertion | IndexedDB row was not visible on the immediate read; run captured a transient save/read timing race | Verified |
| `a57942fbb9bf` | **Passed** | Full lifecycle, explicit eventual IndexedDB persistence assertion, script probe, worker/controller/error diagnostics, and QR-masked screenshots | Verified |

All runs used generated disposable resources. No persistent `campussync_qa` or main `campussync` database was targeted.

## Closure status

Offline refresh and expiry are now demonstrated in a real browser. OFF-01 remains **OPEN — PARTIAL**: revocation after reconnect, replacement after room change/swap, account switching/logout cleanup, legacy worker/cache migration, and multi-tab behavior still lack end-to-end evidence. Offline data is origin-readable and a disconnected device cannot learn remote revocation.
