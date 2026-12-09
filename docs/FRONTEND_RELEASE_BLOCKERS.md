# Frontend Release Blockers — 11I.7

## P1 — must close before production-like staging

1. **Isolated integration environment not established.** The configured connection points to local `campussync`, not a `_qa`/`_test` database. Do not run seeding, integration mutations, or reset scripts against it.
2. **Authenticated booking and concurrency not verified.** Hold recovery, category restrictions, confirmation recovery, last-bed contention and PostgreSQL integrity need current integration evidence.
3. **Real-time portal synchronization not verified.** Admin/staff updates and missed-event recovery need independent authenticated browser contexts and a running API.
4. **Physical staff workflows not verified.** QR verification, identity checks, readiness, check-in, key custody, checkout, and multi-counter conflicts need synthetic operational data and staff sessions.
5. **Offline/account isolation not verified at runtime.** Cross-account IndexedDB, pending operation recovery, logout and permission revocation require authenticated browser tests.

These are evidence gaps, not asserted code vulnerabilities. They block a responsible staging decision because the milestone explicitly requires actual runtime verification.

## P2 — close before broad accessibility acceptance

- Private route axe and keyboard flows, 200% text resize, dialog/focus audit, color contrast sampling, and manual screen-reader checks.
- Physical iOS/Android camera/scanner and one-handed workflows.
- Route-level transfer/Core Web Vitals measurements and cross-browser Firefox/WebKit/Edge verification.

## Not a blocker in this test scope

The verified 320 px login overflow was corrected and covered by a passing browser regression test. Public routes passed the current automated accessibility checks.
