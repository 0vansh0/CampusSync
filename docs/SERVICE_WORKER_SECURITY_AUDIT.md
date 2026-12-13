# Service Worker Security Audit — Milestone 12C.5B Update

`apps/web/public/sw.js` retains the shell cache version `campussync-shell-v2`, cleanup of older CampusSync shell caches on activation, a network-first navigation fallback to `/offline.html`, and static asset caching. It bypasses non-GET, cross-origin, and `/api/` requests.

Disposable browser run `2adce79a2429` inspected actual Cache Storage. The test saw the offline shell, logo, manifest, and hashed static app assets and asserted that no cached key was an `/api/` path. Offline route navigation and refresh passed while the worker controlled the page.

The test did not upgrade from a prior worker/cache version, inspect storage after logout/account change, or exercise a real private attachment/report flow. Such migration and account lifecycle claims remain unverified. Static administration JavaScript chunks are public build assets; no authenticated API response was present in the inspected cache inventory. Browser storage is not a secure enclave.
