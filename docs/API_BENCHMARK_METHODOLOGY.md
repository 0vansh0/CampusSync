# API benchmark methodology — Milestone 12C.6

## Corrected command

Run `npm run qa:perf:read` (or `npm run qa:perf:read -- --repeat 2`). The runner creates a disposable PostgreSQL database, restricted run role, volume, API process and deterministic `12c1-v1` fixtures, disables external delivery, captures a before/after census, then removes only run-owned resources. Run artifacts are under the ignored `.qa-runs/<run-id>/` directory.

Each run authenticates ten synthetic sessions before endpoint timing. It excludes login/logout and first process/database startup from endpoint samples. It takes ten warm-up reads per endpoint, then 100 measured reads for each of `/api/profile` and `/api/student/dashboard` at each stage: one sequential worker and exactly 10, 25 and 50 async workers. Each worker makes one request at a time and waits 25 ms after body consumption. The equal endpoint distribution is maintained. The harness records achieved maximum in-flight requests. Node global `fetch`/Undici connection reuse applies after setup.

Latency starts immediately before `fetch` and ends only after `arrayBuffer()` consumes the full body. It includes server/network/response transfer but excludes client-side queue waiting, authentication setup, browser rendering and worker think time. Percentiles use nearest rank, `sorted[Math.ceil(p*n)-1]`. The first post-login read is separately noted; it is not a cold-process or cold-database result. Throughput is measured stage requests divided by stage elapsed time and should not be compared to the historical smoke's setup-inclusive interval.

The runner samples API process CPU, RSS, heap and event-loop delay once per second; Docker PostgreSQL CPU/memory once per second; and PostgreSQL counters around measured stages. It takes a single `pg_stat_activity` snapshot at the end, not a peak sample. It does not currently expose Prisma pool wait or SQL query count per individual HTTP request. Query-plan probes are safe QA SELECTs with `EXPLAIN ANALYZE BUFFERS`, not full capture of every ORM statement.

## Historical method limitation

The 2026-12-09 `qa:perf:read-smoke` run launched profile and dashboard reads concurrently for each of ten users over ten cycles (up to 20 in-flight requests), but its overall 2.15-second/93.01 RPS interval included login and logout. Endpoint timers stopped when fetch returned headers, before consuming response bodies. It had no explicit warm-up or think time. Its 1.2–1.6 second p95s therefore remain historical evidence, not a comparable current baseline.

## Reproduction and safety

Only use the disposable runner. It rejects persistent QA and main targets. Do not pass `.env` or persistent database settings to the benchmark. Confirm `result.json` reports cleanup `VERIFIED` and baseline/post-test census matches before using an artifact.
