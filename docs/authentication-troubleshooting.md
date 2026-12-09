# Authentication and session restoration incident

## Observed root cause

The sign-in failure was reproduced in a fresh browser context at `/login` on 2026-12-03 (Asia/Kolkata).

1. The frontend posts to same-origin `POST /api/auth/refresh` with `Origin: http://localhost:5173`, `X-Campus-Request: 1`, and same-origin credentials.
2. Vite forwards `/api` to `http://127.0.0.1:3001` as configured in `apps/web/vite.config.ts`.
3. No API listener was running on port 3001, and no PostgreSQL listener was running on port 5432. Docker Desktop was unavailable in this workspace.
4. The proxied refresh request returned **HTTP 500**, `Content-Type: text/plain`, with an empty response body. Starting the API directly confirmed Prisma `P1001: Can't reach database server at 127.0.0.1:5432`; the API exits before listening.
5. Separately, `apps/web/src/routes/app.tsx` made rendering `/login` conditional on a successful restore request, and converted every non-401 failure into a fatal full-screen restore error. This route-state bug made an API/database outage prevent even an unauthenticated person from seeing the sign-in form.

The observed environment outage is the unavailable database/API. The frontend route gate was an independent bug that made the outage block the public login UI.

## Fix

- `App` starts a non-blocking session restoration and renders `/`, `/login`, `/unauthorized`, and not-found routes regardless of restoration state.
- Authentication state is explicit: `INITIALIZING`, `AUTHENTICATED`, `UNAUTHENTICATED`, and `SERVICE_UNAVAILABLE`.
- Refresh `401` clears the in-memory session and becomes `UNAUTHENTICATED`; network, timeout, proxy, server, and other unexpected failures become recoverable `SERVICE_UNAVAILABLE`.
- Protected routes wait during initialization, redirect unauthenticated requests to `/login`, show retry/sign-in actions when the service is unavailable, and keep the role comparison based on the backend session identity.
- Login remains interactive during restoration failure. Existing login errors are shown inline; successful responses set the verified session and the login page redirects based on the returned role.
- Fetches have a 15-second timeout. Same-tab restoration is deduplicated; supported browsers serialize authentication operations across tabs with the Web Locks API. Refresh token rotation remains an atomic server update.
- Development diagnostics log only safe status/code or error-name values. Tokens, cookies, and database connection strings are not logged.

## Configuration review

Dev browser calls are same-origin through Vite, so API CORS configuration is not needed in that path. The proxy target port and API default port are both 3001. `APP_ORIGIN` must exactly match the browser origin for the server's Origin + `X-Campus-Request` CSRF check. Refresh cookies are HTTP-only, host-only, `SameSite=Strict`, path `/api/auth`, seven days; development uses non-Secure cookies and production uses Secure cookies with the `__Secure-` prefix. No auth/CSRF/role protection was disabled or weakened.

## Verification

- The browser landing-page Sign in link opened `/login` with the sign-in form visible while the API/database were unavailable.
- `tests/auth-session.test.ts` covers missing/rejected refresh, valid restoration, HTTP 503, network failure, and concurrent same-tab deduplication.
- Role login, dashboards, true refresh rotation against PostgreSQL, logout revocation, invalid credentials, and production cookies could not be verified in this workspace because PostgreSQL/Docker are unavailable. The migration state and seeded account associations could not be queried. Do not treat those checks as passed.

## Recovery commands

From the repository root, after Docker Desktop is available:

```sh
docker compose up -d --wait db
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

In PowerShell, `Test-NetConnection 127.0.0.1 -Port 5432` checks PostgreSQL and `Test-NetConnection 127.0.0.1 -Port 3001` checks the API listener. Do not reset the database to address this issue.
