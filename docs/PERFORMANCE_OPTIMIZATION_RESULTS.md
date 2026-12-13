# Performance optimization results — Milestone 12C.6

## Targeted correction

In `apps/api/src/modules/workspace.ts`, `/api/profile` previously selected the user/profile graph and then executed a separate raw SQL lookup to retrieve the same user's `deskPhone`. The profile query now selects `deskPhone` in its existing `findUniqueOrThrow` projection and returns that result directly. This removes one database round trip from the profile request without changing the response contract or authorization.

No dashboard query, index, cache, transaction, pool, or response contract changes were made because the collected evidence did not isolate a safe measured bottleneck there.

## Before/after evidence

Equivalent profiler-enabled pre-change: `da90d663c2c6` vs post-change: `2066b7570ba1`, both fixture `12c1-v1`, 50 students, 100 requests per endpoint per stage, same worker scheduling, warmup and host configuration. At concurrency 1, profile/dashboard p95 moved from 38.1/58.8 ms to 46.2/85.5 ms; at 10, 43.6/82.9 to 65.9/123.5; at 25, 144.2/206.6 to 111.5/190.3; at 50, 227.1/344.0 to 207.3/399.1. These runs are noisy, and do not demonstrate consistent latency reduction from this change. The structural query count for `/api/profile` is reduced by one explicit raw SQL round trip; p95 causal improvement is not established.

The second post-change repetition `33e7274db420` had worse p95, especially at 50 workers (358.1/616.5 ms), further showing local contention/variability. No optimization is claimed for dashboard latency. PERF-01 remains OPEN.
