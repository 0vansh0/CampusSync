# Reverse proxy configuration — 12D.2

## Current implementation

The existing unprivileged Nginx web image remains the only published service in the staging template. Its upstream is the API at `api:3001`. The API remains the single Socket.IO endpoint and transactional outbox publisher. The worker and database are internal only. Staging is loopback-published at `127.0.0.1:8443` and redirects its internal HTTP listener to HTTPS; production template defaults to loopback HTTP for a separately authorized TLS edge.

Changes in this milestone:

- Added exact `/api` and `/socket.io` proxy matches as well as their slash-prefixed paths so neither falls through to SPA `index.html`.
- Added separate proxy snippets for API and Socket.IO. They use HTTP/1.1, Upgrade/Connection headers, bounded 60s API and 75s Socket.IO timeouts, and overwrite forwarded address/protocol/host metadata instead of extending client-supplied forwarding chains.
- Added immutable one-year caching only for Vite's hashed `/assets/` output; `/`, `index.html`, `sw.js`, `offline.html`, and the manifest revalidate/no-cache. API and socket traffic have no proxy cache configured.
- Added baseline Nginx response headers: `nosniff`, strict-origin referrer policy, frame denial, and a Permissions-Policy allowing same-origin camera for the staff scanner while denying unused capabilities.
- Added the snippets to the web image build context. The staging Compose bind mount still replaces only the server configuration; both configurations reference the snippets baked into the image.

## Routing contract

| Path | Destination/behavior | Cache |
|---|---|---|
| `/api`, `/api/…` | API upstream; API's normal JSON 404 behavior for unknown routes | API sets `no-store`; Nginx proxy cache is absent |
| `/socket.io`, `/socket.io/…` | API upstream, polling and WebSocket upgrade | Buffering off; proxy cache absent |
| `/assets/…` | Hashed static build files, 404 if missing | `public, max-age=31536000, immutable` |
| `/sw.js`, `/index.html`, `/offline.html`, `/manifest.webmanifest` | Static files, 404 if missing | `no-cache`/revalidation |
| Other app routes | SPA fallback to `index.html` | HTML no-cache |
| `/healthz` | Nginx-local liveness response only | `no-store` |

Private support attachments remain served by authorized API routes; no attachment storage path is mapped by Nginx. The exact private retrieval authorization and cross-institute checks remain open under AUTHZ-01.

## Forwarded headers and trust proxy

Express does not enable `trust proxy` (`apps/api/src/app.ts` leaves Express's default false). Nginx overwrites `X-Forwarded-For` and `X-Real-IP` with its immediate peer address and sets forwarded host/protocol to its own request values. This prevents arbitrary caller-provided values from being accepted as trusted client metadata by the current API. In a future outer TLS-proxy topology, Nginx's observed scheme/address may describe the internal hop; the application must continue not to trust those values until the exact proxy addresses and sanitization path are configured and spoofing tests pass. Do not set `trust proxy: true` as a shortcut.

This has an operational consequence: IP-based application limits may see a shared proxy address and group many users. No coordinated/distributed rate-limit change was made. Validate fairness under the approved topology before exposure.

## CSP and HSTS

No enforced CSP or HSTS was added without an actual browser/runtime policy review. The app has inline bootstrap code, Google Fonts, service worker, local QR/camera functionality, and Socket.IO (`ws:`/`wss:`), so an untested restrictive policy could break functionality. API responses use Helmet defaults; static Nginx headers were added as listed above. CSP should be introduced in report-only mode first after reviewing all origins and then runtime-checking all critical routes. HSTS belongs only on the authorized HTTPS production edge; do not enable preload during this preparation milestone.

## Validation boundary

The Nginx image was not built, and `nginx -t`, response-header inspection, TLS negotiation, SPA/API behavior, WebSocket handshake, size/timeouts, and cache behavior were not executed. Compose parsing and source/diff checks are recorded in `archive/MILESTONE_12D_2_AUDIT.md` only if actually run. Do not treat this file as runtime proof.
