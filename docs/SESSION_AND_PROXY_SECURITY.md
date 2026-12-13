# Session and proxy security — 12D.2

## Source-reviewed behavior

- Express proxy trust remains disabled by default in `apps/api/src/app.ts`.
- Production refresh cookie is `__Secure-campus_refresh`; it is `HttpOnly`, `Secure` in production, `SameSite=Strict`, scoped to `/api/auth`, and expires with the server-side refresh session (seven-day maximum in `apps/api/src/modules/auth.ts`).
- Access tokens are short-lived bearer tokens (10 minutes) and authentication looks up the backing refresh session on each authenticated request. Refresh rotates the token hash transactionally; logout deletes the server session and clears the cookie.
- Auth routes enforce exact configured `APP_ORIGIN` and the application request marker for login, refresh and logout. Socket.IO uses the configured origin allowlist. No Express CORS middleware was found in the reviewed app entry point; same-origin deployment is the intended model.
- The production Compose template sets production mode and requires secret-file inputs, but these properties have not been exercised in a container runtime.

## CSRF boundary

Cookie-authenticated auth routes perform explicit Origin and request-marker checks. The browser's ordinary API authentication uses bearer access tokens; consequential route inventory and CSRF behavior have not received complete end-to-end verification. SameSite and CORS are not treated as a complete CSRF audit. Before staging exposure, enumerate all state-changing endpoints, verify cookie/bearer use, origin behavior, content types, and rejection of missing/forged Origin and marker headers. Do not weaken refresh rotation or use wildcard credentialed CORS.

## Forwarded metadata

Nginx now replaces caller-provided forwarded chains. Express remains `trust proxy=false`, so `req.ip`, `req.protocol`, and secure-request inference do not trust those headers. A future outer proxy must be explicitly modeled and tested before trust is enabled. Test forged `Forwarded`, `X-Forwarded-For`, `X-Forwarded-Proto`, `Host`, cookie and rate-limit identity cases in private synthetic staging.

## Verification status

These are source/configuration findings, not runtime security evidence. Secure-cookie delivery, rotation across tabs, logout, CSRF rejection, proxy spoofing, and rate-limit identity were not executed during this milestone. AUTHZ-01 remains OPEN.
