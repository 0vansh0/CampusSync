# Database performance audit — Milestone 12C.6

## Environment

Disposable PostgreSQL 16.16 per performance run, same local Docker resource envelope, fixture `12c1-v1`; never `campussync` or persistent `campussync_qa`. Run manifests and census reside under `.qa-runs/` (ignored). Both final repeat runs had identical baseline/post-test row counts and cleanup verification.

## Findings

- No query plan at this fixture size supports a new index. Primary key/user, student profile and eligibility predicates scan only 50–100 rows.
- The student booking lookup uses the existing exclusion/integrity index. It is not removed or weakened.
- Latest sampled end-of-run connections were one active and 13 idle. This is not a sampled peak and does not reveal connection wait.
- PostgreSQL cumulative counters span the benchmark stages; they are not per endpoint. Run `bde5c4dcbcf7` recorded high local PG CPU (p95/max 113.28% by Docker stats); other repeat telemetry is not sufficient to attribute waits to a specific query.
- No deadlocks, query timeout or HTTP failure occurred in read-only benchmark requests. Booking, key and physical-operation transaction load was not benchmarked here.

No Prisma schema, migration, pool size, or PostgreSQL configuration was changed. See [plans](DATABASE_QUERY_EXECUTION_PLANS.md) and [pool analysis](CONNECTION_POOL_ANALYSIS.md).
