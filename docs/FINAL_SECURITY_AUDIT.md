# Final Security Audit — Milestone 12A

## Scope

Reviewed the current source/configuration, Prisma schema and migrations, selected auth/route/worker code, package lock audit output, service worker/offline implementation, prior reports and actual isolated QA results. QA identity is `campussync_qa`/`campussync_qa` on loopback port 55432. No production infrastructure or real user account was used.

## Controls observed in source

- Authentication pins JWT algorithm, issuer and audience; session validation checks a database session row; refresh token material is random, hashed at rest and rotated transactionally. Login responses are generic and rate-limited.
- Refresh cookies are HttpOnly and SameSite Strict; production additionally sets Secure. Auth mutation requests require an expected origin and custom request marker.
- Express Helmet is enabled, `x-powered-by` is disabled, API responses are `no-store`, and service worker excludes API requests.
- Critical inventory uses PostgreSQL exclusion/unique constraints and transactional service logic. Digital pass verification is server authoritative; token hashes, not raw verification credentials, are persisted.
- QA test and seed commands use an exact database identity guard; live QA status verified the isolated target.

## Findings

| ID | Severity | Finding | Evidence/status |
|---|---|---|---|
| SEC-01 | P1 release evidence blocker | Comprehensive BOLA/institute isolation probes across private profiles, passes, attachments, reports, assignments and operation queues were not executed. | Source checks are not runtime proof; open. |
| SEC-02 | P1 release evidence blocker | Full physical admission, checkout and concurrent key custody not tested. | Open; no actual operation sequence. |
| SEC-03 | P1 release evidence blocker | Multi-browser real-time authorization and cross-portal delivery not verified. | Outbox rollback test only. |
| SEC-04 | P2 | Authenticated UI accessibility has serious contrast violations; admin label/name mismatch. | Four Playwright failures, confirmed. |
| SEC-05 | P1/P2 pending triage | Dependency audit reports 2 critical, 10 high, 7 moderate advisories in the full tree. | Runtime/development reachability and exploit paths differ; see dependency report. |
| SEC-06 | P2 | Public imagery/reuse permission and institutional asset authorization remain unconfirmed. | Asset permission register and prior audits; requires owner approval. |
| SEC-07 | P2 | Offline pass is origin-readable browser storage and not a physical admission credential offline. | Helper tests do not demonstrate full revocation UI behavior; shared-device risk documented. |

No P0 exploit was confirmed in the bounded checks. This is not an application-wide penetration test, and no vulnerability-free claim is made. No credentials are reproduced here. The checkout has four Git commits; tracked-path scanning found no private environment/key/archive/database-dump filename candidates. A generic history keyword scan was run without emitting matching contents; this is not specialist secret scanning. `gitleaks` and `trivy` were unavailable locally. Run an approved secret scanner in publication CI and rotate any real credential it identifies.

## Decision

Decision C. Keep the application isolated to synthetic QA until BOLA, operational integrity, real-time and offline lifecycle evidence is completed and the serious accessibility failures are corrected.
