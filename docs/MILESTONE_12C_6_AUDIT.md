# Milestone 12C.6 audit — API performance profiling

**Overall assessment: B. PARTIAL — performance improved on some measured conditions but required targets or evidence remain incomplete.** PERF-01 stays OPEN.

## Baseline and methodology

The historical 1.36–1.65 second p95 is preserved but was not methodologically comparable: old smoke included login/logout in total throughput duration, stopped endpoint timing before consuming bodies and omitted an explicit warm-up/think-time model. The corrected runner has ten authenticated synthetic sessions, ten warmups, 100 body-consumed requests per endpoint at exact concurrency 1/10/25/50, 25ms worker think time, and nearest-rank percentiles. Setup and queue wait are excluded. See `API_BENCHMARK_METHODOLOGY.md`.

Runs: pre-change `da90d663c2c6`, adverse pre-change repeat `bde5c4dcbcf7`; post-change repeat set `33e7274db420` and `2066b7570ba1`. Source HEAD `f259c5a15e43e825905cb096b03111136446806e`; fixture `12c1-v1`; PostgreSQL 16.16; one API process; 50 students, 3 hostels, 600 rooms and 1,500 beds. Post-change baseline and post-test census matched. Both post runs report zero HTTP failures and verified removal of run-owned DB/role/container/volume; manual QA project was untouched.

## Findings and change

Profile handler had one redundant `deskPhone` SQL read after fetching the user graph. The value is now selected in the primary query. This is a targeted round-trip reduction, but matched p95 data is noisy and does not prove a consistent latency improvement. No speculative schema/index/cache/pool changes were made. Small-fixture plans scan 50–100 rows; existing booking exclusion index remains in use. Latest captured end snapshot: 1 active and 13 idle DB connections, not a peak measurement.

At concurrency 50, after runs reported profile p95 358.1 and 207.3ms, dashboard 616.5 and 399.1ms; one dashboard run missed 500ms. At 1/10/25 both runs were below 500ms. A pre-change run also reached 648.7/787.6ms and PostgreSQL CPU >100%, while another pre-change run was much faster. Thus the historical latency is not reproduced in most corrected stages, but stable target compliance is not demonstrated.

## Verification and release status

After the final source change: `npm run typecheck` PASS (exit 0); `npm run lint` PASS (exit 0); `npm test` PASS (17 files / 74 tests, exit 0); `npm run build` PASS (exit 0). Root production build reported CSS 90.44 kB (gzip 16.05), largest JS entry 485.78 kB (gzip 151.75), and next largest vendor chunk 334.64 kB (gzip 99.92); existing chunk warning remains. The auth integration attempt `npm run qa:run -- --suite auth --students 50` (`0ea4e4a4adbf`) stopped in fixture seeding before tests: Prisma P2028 interactive transaction timeout after 813222ms at phase inventory seed. This is not an auth test failure and no auth scenarios ran. No broad integration, browser, booking-mutation or concurrency suite ran in 12C.6.

The 12C.6 working-tree additions/modifications are: `apps/api/src/app.ts`, `apps/api/src/middleware/request-profiler.ts`, `apps/api/src/modules/auth.ts`, `apps/api/src/modules/workspace.ts`, `apps/api/src/server.ts`, `scripts/qa-run.mjs`, `tests/performance/qa-read-benchmark.mjs`, `package.json`, and the ten 12C.6 performance documents. Other pre-existing dirty files from 12C.5B remain untouched. No Prisma migration was created.

PERF-01 closure criteria are unmet: dashboard does not consistently meet 500ms at 50 concurrency; no reliable per-request query count/pool wait; plans use small fixtures; other critical endpoints and representative sustained traffic were not measured. No LOAD-01 or unrelated blocker is closed. No production infrastructure was provisioned and no main/persistent QA database was used.
