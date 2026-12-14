# Milestone 11I.8 Audit

## Summary and environment

This milestone established isolated local QA infrastructure and moved mutating integration commands away from the main `.env` target. The workspace has no Git metadata. Test environment: Windows, Node 24.17.0, npm 12.2.1, Docker Compose with PostgreSQL 16, Prisma 6.19.3. QA identity verified as database `campussync_qa`, role `campussync_qa`, loopback port 55432, Compose project `campussync-qa`, separate volume `campussync-qa_qa-pgdata`. The main `campussync` DB service on port 5432 and volume `campusdb` were not stopped, reset, seeded, or used by QA tests.

## Implementation

- Added dedicated `docker-compose.qa.yml`, `.env.qa.example`, ignored private `.env.qa`, and `scripts/qa.mjs` commands.
- Added exact environment and live PostgreSQL identity guards and applied them to seeders, mutating integration suites, benchmark, migration, and API startup.
- Routed legacy integration test scripts to QA only; they fail closed when `.env.qa` is missing or does not match the expected fixed target.
- Made Vite proxy target configurable and configured QA API/web ports and attachment storage.
- Added QA unit guard tests, authenticated Playwright portal scans, and source-only zip packaging with SHA-256 manifest.
- Added the requested QA setup, isolation, fixture, account, guard, Prisma, test-result, browser, packaging and milestone reports.

## Actual results

- 29 migrations applied successfully; Prisma client generation succeeded.
- QA seeding reported 1,000 students, 600 rooms, 1,500 beds and released December Phase 1/Phase 2 inventory.
- Auth 9/9, inventory 9/9, immersion 11/11, real-time outbox 1/1, unit 70/70 passed after correcting stale test fixtures and reseeding.
- Root `npm run typecheck` passed.
- Root `npm run build` passed; Vite output still includes 482.98 kB and 334.64 kB minified JavaScript chunks (150.93 kB and 99.92 kB gzip respectively).
- First QA Playwright run: 3 passed, 7 failed, with contrast findings and a hanging service-worker test. The cache audit no longer waits indefinitely, and Playwright now runs with one worker.
- Second QA Playwright run: 6 passed, 4 failed in about 1m30s. Student axe scan found 29 color-contrast nodes; Administrator found 2 color-contrast nodes plus 1 label/content-name mismatch; Staff found 1 color-contrast node; Login found 1 color-contrast node. Public landing axe, service-worker API cache exclusion, keyboard focus, 320px reflow, language persistence, and reduced-motion checks passed.
- Actual screenshots captured by existing tests: `test-results/campussync-login-en.png` and `test-results/campussync-login-hi.png` (ignored local artifacts). No authenticated booking-journey screenshot was captured.
- Post-test QA census: 1,003 synthetic students, 2 admins, 5 staff, 6 hostels (2 Unspecified, 1 Women, 2 Men, 1 `MEN`), 926 rooms, 2,633 beds, 24 bookings, 1 hold, 12 invitations, 12 passes, 0 physical admissions, 6 demo phases. These include test-generated data and are not clean-seed or institutional counts.
- Phase allocation seed counts differed across repeated runs (1,330 to 1,421 per phase after integration activity), and suites share mutable demo accounts. Deterministic fixture isolation is therefore partial.

## Requirement status

| Requirement area | Status |
|---|---|
| Separate QA PostgreSQL service, credentials, ports, storage, Compose volume | IMPLEMENTED AND VERIFIED |
| Main database non-use by QA writes | IMPLEMENTED AND VERIFIED by exact guards and live QA identity; historical before/after row-count proof unavailable |
| Existing Prisma migrations and client | IMPLEMENTED AND VERIFIED (29 migrations) |
| Shared guard for seeders and mutating suites | IMPLEMENTED AND VERIFIED (4 unit guard tests and database-backed use) |
| Synthetic student, hostel, phase fixture coverage | PARTIALLY IMPLEMENTED |
| Fixture repeatability and suite cleanup | PARTIALLY IMPLEMENTED; allocation counts and test data drift were observed |
| QA API/web commands | IMPLEMENTED AND VERIFIED |
| Authenticated API suites | IMPLEMENTED AND VERIFIED: auth 9, inventory 9, immersion 11, outbox 1 (outbox passed after phase fixture refresh) |
| Authenticated Playwright scans | IMPLEMENTED BUT NOT VERIFIED as passing; all protected logins reached their pages but axe reported violations |
| Cross-portal real-time booking browser test | NOT IMPLEMENTED |
| QA accessibility fixtures | PARTIALLY IMPLEMENTED; basic student/admin/staff logins exist, detailed staff-role matrix absent |
| Root typecheck/build | IMPLEMENTED AND VERIFIED; exact Windows lock owner was not captured |
| Source-only packaging | IMPLEMENTED AND VERIFIED (403-file archive; private configuration, dependencies, build artifacts and test results excluded) |
| Offline Pass vault/revocation, push handler, recovery after staff assignment revocation | NOT IMPLEMENTED / REMAINING FEATURE GAPS |

## Offline gaps and release status

The prior audit's offline Digital Pass vault and revocation synchronization remain absent/unverified; a browser push handler and policy for unresolved staff operations after assignment revocation are not established. No unrestricted offline check-in, checkout, or key custody was added. No real email/SMS/WhatsApp provider was configured.

Milestone 11I.8 is **PARTIAL — NOT COMPLETE**. The isolated database and guarded command path exist, and database-backed API suites pass. However, accessibility scans fail on actual issues, the requested real-time multi-browser booking verification is absent, fixture roles and cleanup are incomplete, and offline gaps remain unverified. This milestone does not authorize Milestone 11I.9 or deployment.
