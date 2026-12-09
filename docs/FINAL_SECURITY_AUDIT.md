# Final independent security audit

**Assessment date:** 2026-12-05 (Asia/Kolkata)  
**Workspace:** `E:\CampusSync`; no Git metadata was present, so there is no commit ID or trusted revision boundary.  
**Decision:** **BLOCKED for production-like staging and institutional release.** No critical exploitable vulnerability was confirmed in this bounded review; multiple important controls remain unverified, dependency advisories remain unresolved, and third-party institutional photo permission is unconfirmed.

## Executive summary

This was a source/configuration review plus safe unit/build/security checks. It did not include authenticated browser workflows, controlled BOLA probing, PostgreSQL integration/concurrency tests, physical-device testing, or a production deployment. The configured database is an existing development database rather than an isolated QA database; no database writes, resets, or migration deployments were attempted.

Positive controls observed: password verification uses salted derivation; login errors are generic and rate-limited; refresh tokens are opaque, stored as digests and rotated; access JWT verification pins algorithm, issuer and audience; production rejects demo users; cookies are HttpOnly, SameSite strict and Secure in production; auth state changes require expected origin plus a custom request marker; Helmet is enabled; API responses are no-store; request body sizes are bounded; booking and allocation migrations contain PostgreSQL exclusion constraints; pass QR secrets are random and stored as hashes; check-in requires an authorized assigned counter and phase/hostel checks; the service worker bypasses API paths.

Release concerns: production dependency audit reports 5 high and 7 moderate vulnerable dependency nodes (runtime reachability is not established for every advisory); system drive C: has zero free bytes and caused one test run to fail before test execution; 8 lint errors remain; no password recovery flow was found; no safe isolated PostgreSQL/browser security environment was available; the repository cannot establish whether `.env` was previously committed because `.git` is absent; institutional photos have unconfirmed reuse permission; deployment configuration is not present/verified.

## Repository inventory and architecture

The workspace scan found 216 files under `apps/`, 5 under `packages/`, 11 under `tests/`, and 19 Prisma migration directories (counts exclude installed dependencies and generated `dist`). Web is React 19/Vite with React Router and TanStack Query. API is Express/TypeScript with Prisma/PostgreSQL, role authorization middleware, inventory/immersion/arrival/checkout/support modules and a scheduled-job polling loop. A Vite service worker caches a small static shell and hashed assets but bypasses `/api/`. Current portal domains include public/auth, student, admin, staff and development-only demo controls.

No `.git` directory was found. `.gitignore` excludes `.env*` except `.env.example`, build output, dependencies, logs, dumps, ZIPs and test artifacts. Root `.env` exists and required secret variables are populated; values were not printed. This verifies local presence and ignore rules only, not Git tracking/history or release-archive contents. No release archive was found outside excluded dependency/build trees.

## Severity findings

### Critical

No critical exploit was confirmed in the checks performed. Dynamic access-control and database tests were not run, so this is not a claim that none exist.

### High

| Finding | Evidence | Impact / action |
|---|---|---|
| Dependency audit advisories | `npm audit --omit=dev` returned 5 high and 7 moderate vulnerable nodes. High paths include `prisma` → `@prisma/config` → `deepmerge-ts`/`effect`, plus Zod; moderate paths include `exceljs` archive/ZIP utilities and transitive packages. | Applicability to production execution was not demonstrated, but dependencies are installed and audit classifies them in the omit-dev tree. Review advisories and upgrade in a compatibility branch, then rerun schema/type/integration tests. Major-version fixes are reported by npm; no blind major upgrade was applied. Release gate remains open. |
| Missing PostgreSQL authorization and concurrency verification | Existing configured database is not isolated QA. | Cannot establish BOLA resistance, correct rollback, last-bed exclusivity, or existing-data consistency. Run synthetic-account tests against a disposable isolated PostgreSQL database before staging. |

### Medium

| Finding | Evidence | Action |
|---|---|---|
| Institutional photos are permission-unconfirmed | `docs/asset-permission-register.md` records source provenance and says reuse permission is not confirmed. | Obtain written permission or replace with cleared neutral imagery before public distribution. |
| Password recovery is absent/unverified | No recovery/reset route or implementation was located in source search. | Remove misleading recovery affordance or implement only after account recovery policy and secure delivery are approved. No recovery feature was added during this audit. |
| No production deployment configuration verified | Workspace includes local Docker DB config; no verified reverse-proxy/TLS/secrets deployment was available. API binds to loopback. | Verify TLS termination, trusted proxy behavior, DB network isolation, secrets, origin, backups and log policy in target infrastructure. |
| Independent repository history unavailable | `.git` absent. | Re-run secret/history/tracking audit in authoritative Git remote and CI packaging context. Treat any formerly published credential as potentially exposed; rotate as described below. |

### Low / informational

- Root lint reports 8 unused variable/import errors in unrelated files; see verification section.
- Main JS bundle is 627.62 kB (195.96 kB gzip) and exceeds Vite’s 500 kB chunk warning threshold. This is a performance issue, not a confirmed security exploit.
- C: is full; tests that write temp files there fail with `ENOSPC`. Rerunning with `TEMP`/`TMP` on E: passed.
- Asset/public schedule/privacy wording and any live institutional policies still require institutional review; technical controls do not establish legal or institutional compliance.

## Resolved issue

`apps/web/src/features/immersion/immersions-overview.tsx` now gates rendering of `DemoClockControl` on `import.meta.env.DEV`. Before this targeted release-hardening fix, the hidden component still mounted its query hook in production and requested `/admin/demo-clock`, even though the API route is development-only. Production rebuild and bundle string scan confirmed `demo-clock` is absent. No business behavior changed in development.

## Other audit results

- **Authentication:** source controls were inspected; dynamic valid/invalid login, refresh replay, logout and password recovery were not tested against PostgreSQL in this audit. Prior milestone reports describe previous auth tests but are not counted as current execution.
- **Authorization/BOLA:** middleware and selected ownership predicates were inspected; cross-user and cross-resource identifier attacks were not sent.
- **Reservation integrity:** exclusion constraints and service checks were inspected; no concurrent reservation was executed.
- **Pass/check-in/out:** token hashing/status and assigned counter checks were inspected; invalid/replayed pass and physical workflows were not executed.
- **Notifications/jobs:** recipient-scoped student reads and worker source were inspected; no multi-worker/restart delivery test was run.
- **Uploads:** CSV/XLSX parser and size limits exist; malformed adversarial files and exports were not exercised in this audit.
- **PWA:** service-worker source bypasses authenticated APIs; offline/logout/account-switch behavior was not browser-tested.
- **Production secrets:** production bundle scan found no known demo password, demo account email pattern, seeded immersion ID, demo clock route, or credential-injection token. This is a narrow string scan, not a general secret scanner. Environment values were not printed. Git history could not be inspected.

## Credential rotation guidance

The prior 8A audit records that a demonstration password was previously present in deliverable text. Rotate that demo password and any local `ACCESS_TOKEN_SECRET` that may have been committed or copied. Changing the access-token signing secret invalidates existing access JWTs; coordinate refresh-session invalidation according to the deployment’s approved session rotation plan. Rotate the database credential only if it was exposed outside the local ignored environment. Do not paste secret values into tickets or audit reports. No credential was revoked or changed here.

## Verification

Current successful checks: root unit suite (7 files, 32 tests); web typecheck; API typecheck; API build; web build; Prisma schema validation. Web build warns about the 627.62 kB main chunk. `npm audit --omit=dev` exits nonzero with 12 vulnerable package nodes (5 high, 7 moderate). `npm run lint` exits nonzero with 8 existing unused-code findings. One initial test attempt failed before running tests due C: `ENOSPC`; rerun with temp redirected to E: passed all 32 tests.

Database integration, migration execution, access-control probes, browser end-to-end, production deployment, physical-device camera, accessibility scanner, load tests and staging configuration remain unverified. See [API_SECURITY_MATRIX.md](API_SECURITY_MATRIX.md) and [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).
