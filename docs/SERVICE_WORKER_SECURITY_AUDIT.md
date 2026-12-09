# Service worker security audit

Source inspected: `apps/web/public/sw.js`, production registration in `apps/web/src/main.tsx`, and API middleware.

- The worker handles same-origin GET resources only and explicitly bypasses `/api/`.
- Navigation requests use network-first and fall back to `/offline.html`; authenticated API JSON is not used as the offline shell.
- Runtime cache is limited to Vite `/assets/`, approved mark and manifest; install precaches offline fallback, mark and manifest. No admin/scanner route preload is configured.
- `activate` removes older `campussync-shell-*` caches and claims clients. Update application is user-message driven; no forced reload was found.
- API middleware applies `Cache-Control: no-store` to every `/api` response.

Playwright cache inspection passed in the public browser context and found no `/api/` URLs in Cache Storage. It does not inspect caches after authenticated workflows. Offline startup/update behavior and account-switching cache inspection remain unverified. No authenticated response was intentionally cached.
