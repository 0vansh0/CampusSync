# Milestone 11I.7 — Final Frontend Audit

**Audit date:** 9 December 2026  
**Checkout:** `E:\CampusSync` (working tree has no `.git` directory; a commit SHA cannot be established)  
**Scope:** read-only inspection plus one responsive defect fix. No database writes, migrations, reset, external sends, or deployment.

## Executive result

The source contains a modular React/Vite application with guarded student, administrator, and staff route trees, route-level lazy imports, an authenticated real-time provider, a light-only design, PWA worker, and shared query cache. The root unit suite, lint, workspace type checking, web/API builds, and public production-preview accessibility suite passed. A login-only production-preview viewport sweep also passed at 320, 390, 768, 1024, 1280, 1440, and 1920 CSS px after fixing a verified 16 px horizontal overflow at 320 px.

This is **not a full release verification**. The configured database is `127.0.0.1/campussync`, which is not named or documented as an isolated QA database. The API later responded to read-only health and public schedule requests (HTTP 200); the unauthenticated session refresh returned 401 as expected. Authenticated booking, staff operations, administration, real-time, account isolation, concurrency, offline reconciliation, and private-route accessibility tests were therefore not run. The feature brief's completion criteria are not met; release remains blocked for production-like staging.

## Environment observed

- Node `v24.17.0`; npm `12.2.1`.
- npm workspaces: `apps/*`, `packages/*`; lockfile present; dependencies installed.
- Docker Compose PostgreSQL service: `postgres:16-alpine`, healthy, bound to loopback port 5432.
- `.env` points at local database name `campussync`; credentials are intentionally omitted. It does not satisfy the existing `_qa`/`_test` database safety guard.
- Playwright preview uses `127.0.0.1:4173`, Chromium `159.0.8154.6`.
- API `127.0.0.1:3001`: `/api/health` and `/api/public/schedule` returned 200; `/api/auth/refresh` returned 401 without a session. No authenticated browser session was used.
- `E:\CampusSync` has no `.git` metadata, so exact source revision/history verification was unavailable.

## Findings and changes

| ID | Severity | Finding | Action / status |
|---|---|---|---|
| 11I7-01 | P2 | The login header's brand and language selector exceeded the viewport by 16 px at 320 CSS px (`scrollWidth=336`). | Added flex wrapping and a 320 px regression test; rechecked the production preview (`scrollWidth=320`). Fixed and verified. |
| 11I7-02 | P1 release blocker | The full authenticated student/admin/staff workflows cannot be verified against an isolated running API+PostgreSQL environment in this checkout. | No unsafe use of the `campussync` database. Remains blocked. |
| 11I7-03 | P1 release blocker | Current real-time cross-portal propagation, operational mutations, PostgreSQL conflict integrity, and interruption recovery lack fresh multi-context evidence. | No current runtime proof; remains blocked. |
| 11I7-04 | P2 | Full authenticated keyboard/screen-reader coverage and physical-device/mobile workflow evidence are absent. | Public/login checks only; remains unverified. |

No P0 defect was verified in the checks performed. This must not be read as proof that none exists: the protected workflows were not exercised.

## Quality gates actually run

| Command / check | Result |
|---|---|
| `npm test` | PASS — 15 files, 66 tests. |
| `npm run lint` | PASS — ESLint `apps packages tests`. |
| `npm run typecheck` | Final root command FAILED during Prisma client generation with Windows engine DLL rename `EPERM`. Direct web and API workspace typechecks both passed. |
| `npm run build -w @campussync/web` | PASS — 2,266 modules transformed; production Vite build. |
| `npm run build -w @campussync/api` | PASS — API TypeScript production build. |
| `npm run build` | Final root command FAILED during Prisma client generation with Windows query-engine DLL rename `EPERM`; direct workspace production builds passed. |
| `npm run test:a11y` | PASS — 7 Playwright tests in Chromium, including two axe scans (public landing and login), public cache assertion, login keyboard focus, 320 px reflow, guest language persistence, and reduced motion. No axe violations on those two public pages. |
| Production preview viewport sweep | PASS — `/login` returned 200, correct heading, `lang=en`, no page errors, and no horizontal overflow at seven widths from 320 to 1920 px. |
| Authenticated route/DB/API/real-time tests | BLOCKED — API is reachable, but configured DB `campussync` is not verified as isolated QA; mutations and authenticated scenarios were not run. |

## Production asset measurements

Latest successful web production build: entry `index-BZrivMy3.js` **482.98 kB raw / 150.92 kB gzip**; largest emitted chunk `esm-DOkP0Beh.js` **334.64 kB / 99.92 kB gzip**; CSS **91.87 kB / 16.45 kB gzip**. Build output also includes 10.25–85.07 kB Inter variable-font subsets. These are build artifact sizes, not route-specific transfer or Lighthouse measurements. No comparable pre-11I.7 build was produced in this audit; the previous 723.15 kB report is not used as an attributable before/after baseline.

Production assets were scanned for the demo password placeholder, the local demo password literal, and two known demo email literals; none were found in emitted JS. This narrow scan does not establish that every possible development-only string or secret is absent.

## Evidence

- [Route inventory](FRONTEND_ROUTE_INVENTORY.md)
- [Verification matrix](FRONTEND_VERIFICATION_MATRIX.md)
- [Defect register](FRONTEND_DEFECT_REGISTER.md)
- [Browser report](FINAL_BROWSER_TEST_REPORT.md)
- [Mobile report](FINAL_MOBILE_TEST_REPORT.md)
- [Performance report](FINAL_FRONTEND_PERFORMANCE_REPORT.md)
- [Accessibility report](FINAL_ACCESSIBILITY_REPORT.md)
- [Security regression](FRONTEND_SECURITY_REGRESSION.md)
- [Release blockers](FRONTEND_RELEASE_BLOCKERS.md)
- [Feature freeze](FRONTEND_FEATURE_FREEZE.md)
- Screenshots: `artifacts/11i7/login-mobile-320.png`, `artifacts/11i7/login-mobile-390.png`, `artifacts/11i7/login-desktop-1440.png`.

## Release decision

**BLOCKED for production-like staging pending isolated test infrastructure and protected-workflow evidence.** The public UI and static build checks are healthy. Do not infer that reservation integrity, authorization, staff physical operations, or offline recovery passed. No production deployment was performed or recommended.
