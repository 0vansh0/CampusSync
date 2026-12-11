# Performance baseline — Milestone 12C

This is a bounded local QA baseline, not a production or capacity benchmark. It was measured on 2026-12-09 against isolated PostgreSQL 16 and a single local API process. Results include local scheduling and same-host contention.

## HTTP read smoke

Command: `npm run qa:perf:read-smoke`. Ten synthetic student sessions, ten concurrent cycles, 100 profile and 100 dashboard GETs, plus 10 logins/logouts. 200 read requests in 2.15 seconds (93.01 observed reads/s), zero HTTP/network failures.

| Endpoint | n | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|
| Login | 10 | 326.0 | 401.2 | 401.2 |
| Profile | 100 | 1202.9 | 1356.5 | 1360.5 |
| Student dashboard | 100 | 1565.7 | 1648.0 | 1652.4 |
| Logout | 10 | 40.8 | 41.5 | 41.5 |

Read p95 exceeds the proposed 500 ms target. This is an optimization investigation item. Sample size and test topology are insufficient for general SLO or capacity conclusions.

## Database inventory query benchmark

`npm run bench:inventory`; transactional synthetic fixture of 50 hostels, 250 floors, 10,000 rooms and 30,000 beds. 15 warm sequential samples per query; fixture insertion plus deferred checks took 5840.9 ms and rolled back.

| Query | p50 ms | p95 ms |
|---|---:|---:|
| Institute-wide analytics | 155.5 | 231.4 |
| Hostel analytics | 26.7 | 57.6 |
| Floor room page (24) | 15.9 | 22.0 |
| Room search/effective status | 34.3 | 83.2 |
| Room bed list | 22.7 | 266.2 |

These are warm sequential query timings, not concurrent transaction latency. No database query plan, lock-wait, pool saturation or peak resource measurement was captured.
