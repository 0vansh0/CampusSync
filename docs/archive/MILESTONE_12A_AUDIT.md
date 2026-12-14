# Milestone 12A — Independent Application Audit

**Audit date:** 2026-12-09 (Asia/Kolkata)  
**Decision: C. BLOCKED — CRITICAL DEFECTS OR MISSING REQUIRED TEST EVIDENCE.**

## Executive summary

The audited checkout is identifiable as Git commit `af83e56ec5579fbf250515ddb2d268f0f2c5d119` (`feat: initial CampusSync institutional accommodation platform`). The working tree is dirty and contains the separately reported 11I.9 changes; this audit preserves them. Node 24.17.0, npm 12.2.1, Prisma 6.19.3 and isolated PostgreSQL 16 QA were observed. The QA guard identified `campussync_qa` / role `campussync_qa` on loopback port 55432 with 29 applied migrations. No test command in this audit targeted the main `campussync` database.

Automated unit, lint, typecheck, and four guarded PostgreSQL suites passed. Authenticated Playwright ran ten tests: six passed and four failed because of contrast violations in student/admin/staff/login and one admin label/content-name mismatch. Required four-context realtime, full physical admission/checkout/key custody, broad resource-level authorization probes, and actual issued-pass offline revocation workflows remain unverified. The supported evidence therefore does not satisfy the definition of done for full immersion simulation.

No new source implementation changes were made for 12A: this audit confirmed no safely isolated P0/P1 implementation defect with evidence sufficient to justify a source fix in this pass. This is not a “no vulnerabilities” statement. Dependency advisories and unverified critical workflows remain release gates.

## Quality-gate evidence

| Command / suite | Result |
|---|---|
| `npm test -- --pool=threads --maxWorkers=1 --minWorkers=1` | PASS, 72/72 across 17 files |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run qa:status` | PASS; isolated QA identity verified, 29 migrations |
| `npm run qa:test:integration` | PASS, 9/9 |
| `npm run qa:test:inventory` | PASS, 9/9 |
| `npm run qa:test:immersion` | PASS, 13/13 |
| `npm run qa:test:realtime` | PASS, 1/1 outbox rollback test only |
| `npm run qa:test:e2e` | FAIL, 6/10; four axe checks failed |
| `npm run build` | PASS in the 11I.9 evidence; current E2E run also built preview assets successfully |
| Dependency audit | FAIL/nonzero; see `DEPENDENCY_SECURITY_AUDIT.md` |

Summary of the above distinct test cases: 114 executed, 110 passed, 4 failed, 0 skipped. This excludes build/type/lint and prior helper-only browser assertions. The test total is not a feature completion metric.

## Verified strengths and boundaries

- Login uses generic credential errors, rate limiting, salted password verification, opaque refresh tokens stored as digests, rotation and database-backed session validation. Production configuration requires HTTPS origin and uses `Secure`, `HttpOnly`, `SameSite=Strict` refresh cookies.
- Helmet and `Cache-Control: no-store` are enabled; request bodies are bounded in the mounted API routers; service worker bypasses `/api/`.
- 29 migrations apply on isolated QA. PostgreSQL exclusion constraints cover overlapping bed claims/reservations; transaction integration suites validate a subset of hold, conflict, confirmation, cancellation, rollback and idempotency behavior.
- Server-side authorization and category checks are present, but a broad adversarial BOLA matrix across student, staff, admin, institute and all resource types was not executed in this audit.
- `README.md` correctly identifies CampusSync as an independent student-developed prototype, not an officially authorized IIT Patna platform.

## Confirmed defects and release blockers

1. **RTA-01, P1 evidence blocker:** real-time administrator/student/staff propagation is not proven. The outbox rollback test is not a live event delivery test. No propagation latency was measured.
2. **OPS-01, P1 evidence blocker:** actual check-in, shared key custody, roommate checkout, final departure, housekeeping/inspection, and occupancy consistency were not executed against QA.
3. **AUTHZ-01, P1 evidence blocker:** direct cross-user/resource/institute identifier probes remain incomplete. Source inspection alone cannot establish BOLA resistance.
4. **OFF-01, P1 evidence blocker:** offline vault helper assertions exist, but real authenticated issued-pass save/revoke/replace/account-switch lifecycle and actual browser storage inspection were not completed end to end.
5. **A11Y-01, P2 verified defect:** four axe tests fail with serious contrast issues; the administrator page also has a label/content-name mismatch. Evidence: Playwright `test-results` traces and `docs/QA_INTEGRATION_TEST_RESULTS.md`.
6. **DEP-01, P1/P2 dependency risk pending applicability review:** npm audit reports high/critical advisories. Most critical Vitest advisories are development tooling; ExcelJS's ZIP parser and Zod advisories need reachable-code and compatibility review. No breaking forced upgrades were applied.
7. **OPS-02, P2 workflow issue:** operation recovery now has an administrator lookup, but supervisor role distinctions, revoked-assignment committed recovery and actual operation fixtures are unverified.

There are no verified P0 implementation defects in this bounded audit. Several P1-class areas are blocked by absent required evidence; that must not be restated as a proven exploit or as a pass.

## Scope and limitations

Historical reports that said Git metadata was absent are superseded for revision identification by this checkout's actual Git history. Historical failure evidence is retained. The current tree is dirty; see `git status` and preserve the modifications. A source scan recorded 202 literal API route registrations; generated route families and full per-endpoint runtime probes remain limitations. A generic Git history keyword scan was run without printing contents, but specialist scanners (`gitleaks`, `trivy`) were unavailable. This audit did not alter or reset either database, contact external providers, deploy, inspect physical devices, complete manual assistive-technology review, perform load testing, or establish institutional approval. No production-like readiness is asserted.

See `FINAL_APPLICATION_AUDIT.md`, `FINAL_SECURITY_AUDIT.md`, `FEATURE_COMPLETENESS_MATRIX.md`, `API_SECURITY_MATRIX.md`, `DATABASE_INTEGRITY_AUDIT.md`, `TRANSACTION_CONCURRENCY_AUDIT.md`, `PRIVACY_AUDIT.md`, `DEPENDENCY_SECURITY_AUDIT.md`, `REALTIME_ARCHITECTURE_AUDIT.md`, `OFFLINE_SECURITY_AUDIT.md`, `PRODUCTION_READINESS_GAPS.md`, and `RELEASE_BLOCKERS.md` for domain findings.
