# Critical Runtime Test Report — Milestone 11I.9

Audit date: 2026-12-09 (Asia/Kolkata). All database-mutating integration tests used the isolated QA wrapper and its live identity guard.

## Environment evidence

- QA PostgreSQL container: `campussync-qa-qa-db-1`, PostgreSQL 16, loopback port 55432.
- Verified database/role: `campussync_qa` / `campussync_qa`.
- Prisma migration history: 29 migrations applied.
- API `GET /api/health`: returned `{"status":"ok"}` while the QA API was running.
- QA Vite preview returned HTTP 200. No command in this audit targeted the main `campussync` database.
- API and Socket.IO were exercised by API and Playwright harnesses. A separate worker process, private attachment health, and external communication providers were not independently started/probed; external delivery remained sandbox-disabled.
- QA credentials and values are intentionally omitted.

## Results

| Check | Actual result |
|---|---|
| Initial baseline auth suite, before source changes | 8/9 failed; seed room census included 20 additional synthetic rooms |
| Auth integration, after assertion fix | PASS, 9/9 |
| Inventory integration | PASS, 9/9 |
| Immersion integration, after recovery/pass metadata changes | PASS, 13/13 |
| Realtime PostgreSQL outbox rollback test | PASS, 1/1; this does not establish browser propagation |
| Root unit suite | PASS, 72 tests across 17 files |
| Service-worker push handler tests | PASS, 2/2 (included in 72) |
| Browser IndexedDB vault exercises | PASS, 8 assertions across two Chromium runs: owner read/list, cross-account denial, refresh persistence, logout cleanup, expiry removal |
| Authenticated/public Playwright suite | 6 passed, 4 failed |
| Root typecheck | PASS |
| Root lint | PASS |
| Root production build after final changes | PASS; 2,268 modules transformed, entry chunk 485.58 kB (151.67 kB gzip), largest secondary chunk 334.64 kB (99.92 kB gzip) |

The four Playwright failures were three authenticated portal axe scans and the approved login axe scan. The student portal had two contrast nodes at 4.48:1; administrator had contrast findings and a label/name mismatch; staff had one contrast finding; login had one contrast finding. The six passing tests covered the public landing axe scan, service-worker cache API exclusion, keyboard focus, 320 px reflow, language persistence, and reduced motion. These findings are not treated as passing accessibility evidence.

The integration suite exercises server/database booking, hold conflict prevention, phase release conflict protection, import validation, and outbox rollback. It does not prove the complete browser booking journey, cross-browser socket propagation, physical operations, or a device-level offline scan.

## Assessment

**BLOCKED for independent application audit.** The environment blocker is resolved, and meaningful QA tests now run against isolated PostgreSQL. Critical cross-browser and physical workflows remain unverified; see [FRONTEND_RELEASE_BLOCKERS.md](FRONTEND_RELEASE_BLOCKERS.md).
