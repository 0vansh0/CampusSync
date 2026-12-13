# Service Worker Control Diagnostics — Milestone 12C.5B

## Finding

The service worker was absent from the disposable production-preview bundle. This was a QA build-mode defect, not a missing worker file, wrong scope, insecure origin, or a `clients.claim()` failure.

`scripts/qa-run.mjs` intentionally gives the API `NODE_ENV=development`. Playwright's web-server process inherits that value and runs the default `vite build`. The web entry used `import.meta.env.PROD` to gate registration. Vite therefore substituted `false` and tree-shook the registration block, even though the resulting bundle was served by the production preview server. The worker script was copied to `dist/sw.js`, but the application never requested it.

## Reproduction and evidence

- Prior run `08068583f552`: a real booking, pass issuance, explicit save, and IndexedDB metadata check passed. The registration was active but the refreshed tab had no controller; the offline navigation assertion did not run.
- Baseline repeat `9719e822b474`: reproduced the same appended offline assertion failure; baseline census was 15 users / 8 students / 3 hostels / 600 rooms / 1,500 beds / 0 bookings / 0 outbox. Cleanup removed only its disposable database and volume.
- A production-preview browser probe against the bundle produced with `NODE_ENV=development` found no service-worker registration and no `/sw.js` request.
- After correction, a production-preview probe found a secure `http://127.0.0.1` context, root scope, active script at `/sw.js`, and that worker controlling both the initial app page and the refreshed page.
- Disposable offline lifecycle runs `2adce79a2429`, `a9ffd72177ee`, and final diagnostic run `a57942fbb9bf` independently confirmed: origin `http://127.0.0.1:5170`, scope `http://127.0.0.1:5170/`, active state `activated`, controller `http://127.0.0.1:5170/sw.js`; offline navigation and refresh passed. In `a57942fbb9bf`, an explicit same-origin probe received HTTP 200 with `text/javascript`; the test captured no registration warning, service-worker console error, or page error. Playwright did not surface the worker's own script request as a page response event, so the report does not claim that it did.

The worker response in preview was served with `Content-Type: text/javascript`; `apps/web/dist/sw.js` was present. Registration and scope matched the app origin. `clients.claim()` already existed and required no change.

## Correction

`apps/web/src/main.tsx` now gates registration on Vite's build mode (`import.meta.env.MODE === 'production'`) instead of `import.meta.env.PROD`. This includes the worker in the production web bundle when the QA API's development environment is inherited, while the normal Vite development mode remains unregistered. No forced reload, update flow, API caching, or offline admission capability was introduced.

`tests/a11y/realtime-booking.spec.ts` no longer contains pass-vault/offline assertions. The independent real-time test reaches its own reconnection and rendered-state assertions. `tests/a11y/offline-pass-lifecycle.spec.ts` and the `offline-pass` disposable suite selector own the offline browser checks.

## Remaining limitations

The browser lifecycle test verifies an issued/saved pass, offline navigation and refresh, expiry display, and Cache Storage keys. Remote revocation/replacement reconciliation, same-profile account switching/logout cleanup, legacy-cache migration across worker versions, and physical-device behavior remain unverified. The browser does not promise remote deletion of an offline copy while disconnected.
