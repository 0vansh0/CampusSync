# Network security test plan — private synthetic staging

**Execution status:** planned, not executed. This plan does not authorize staging exposure. AUTHZ-01 and DEP-01 are prerequisites; CONTAINER-01 also remains open.

| Area | Required test | Expected evidence |
|---|---|---|
| Boundaries | Inspect published ports and host listeners; probe API, worker, DB from outside and from only authorized containers | Only approved edge reachable; internal ports fail from host/external segment |
| TLS | Validate chain, hostname, protocol floor, redirect, expiry/renewal | Trusted HTTPS, no validation bypass; HTTP redirects only where intended |
| Routes | SPA deep-link, unknown API path, `/api`, API error, service worker, offline doc, manifest | SPA fallback only for app routes; API paths never return HTML |
| Socket.IO | Polling and WebSocket handshake, auth, origin, reconnect | Authenticated authorized connection; forged origin rejected; no private cross-scope delivery |
| Headers/cache | HTML, assets, API, health, errors, attachment and SW headers | Expected security headers; immutable only hashed assets; private responses not shared/cached |
| Session/CSRF | Cookie flags, rotation, expiry/revocation, logout, missing/forged Origin and marker on mutations | Secure cookie properties; unauthorized mutation rejected without DB side effect |
| Forwarded spoofing | Forge Host, Forwarded, XFF, XFP and X-Real-IP | App attribution/rate-limit/protocol cannot be overridden by caller |
| Attachments | Cross-student, cross-institute, unassigned staff, traversal filename, download headers | Denied safely, no path disclosure or unauthorized bytes |
| Limits | Body sizes, slow clients, request/socket timeout, auth/search/booking rate limits | Bounded resource use and expected error response; legitimate shared-network students treated fairly |
| Service worker | Controller, scope, private API exclusion and offline pass lifecycle | Public shell available; authenticated API and attachment data absent from shared Cache Storage |
| Operations | API/worker health, migration role, private DB port and worker heartbeat | Health semantics match documented contracts; no credentials in responses |

Run only against a unique authorized disposable/synthetic environment with external delivery disabled. Capture request/response headers with credentials and private bodies redacted. Reconcile DB before cleanup. Public production deployment is a separate approval and workflow.
