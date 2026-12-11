# Database performance audit — Milestone 12C

The existing guarded inventory benchmark was run on isolated PostgreSQL 16. A 50-hostel / 250-floor / 10,000-room / 30,000-bed synthetic fixture was transactionally rolled back. Warm sequential query latencies are recorded in `PERFORMANCE_BASELINE.md`.

Institute-wide analytics p95 was 231.4 ms and room-bed list p95 was 266.2 ms (15 samples each; the latter includes a high tail sample). No actual concurrent database workload, `EXPLAIN (ANALYZE, BUFFERS)` plan, lock contention, slow-query log, connection pool saturation, or deadlock test was captured. This benchmark does not justify blind index additions or schema changes. Follow-up should capture plans and query-level timing under a reproducible concurrency test before optimization.

The benchmark fixture rolled back. Post-test QA census was checked; the main database was not used.
