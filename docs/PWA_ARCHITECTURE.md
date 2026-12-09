# CampusSync PWA Architecture

## Implemented shell

- `apps/web/public/manifest.webmanifest` declares the CampusSync name, root scope/start URL, standalone display, light background, navy theme, and approved `campussync-mark.svg` for `any` and `maskable` icon use.
- `apps/web/public/sw.js` is registered only in Vite production builds.
- The worker precaches only the offline page, mark, and manifest. It uses cache-first for Vite's content-hashed `/assets/` files and the two approved metadata assets.
- Navigation is network-first and falls back to `offline.html`. `/api/` requests, non-GET requests, and authenticated/private data are never intercepted or cached.
- Old CampusSync shell cache versions are removed on activation. Updates use the browser's normal waiting lifecycle; the worker does not force activation or reload an open app.
- `InstallCampusSyncAction` exposes the native install prompt in authenticated account menus only when the browser emits `beforeinstallprompt`; installed state is detected where supported.

## Limits

The install action is intentionally absent on browsers that do not expose the native prompt; platform-specific manual install instructions and dismissal persistence are not implemented. A waiting-worker update banner and safe-operation update coordination are not implemented. Offline navigation displays a non-authenticated recovery page; it does not render stale dashboard data or the app shell with cached user state. SVG icon handling varies by browser/launcher; installed icon appearance has not been verified on physical Android/iOS devices.

## Verification

Production build emitted `manifest.webmanifest`, `sw.js`, and `offline.html`. The production preview rendered the login route and manifest link. A browser-level service-worker API inspection was unavailable in the current DOM evaluation surface; offline disconnect, installation, update lifecycle, and physical-device icon behavior remain unverified.
