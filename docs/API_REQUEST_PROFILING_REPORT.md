# API request profiling — Milestone 12C.6

## Instrumentation

The QA-only profiler in `apps/api/src/middleware/request-profiler.ts` is enabled only when all of `QA_PERF_PROFILE=true`, `QA_ENVIRONMENT=disposable` and `QA_TESTS_ALLOWED=true`. It emits a generated request ID, method, route path, response status, server duration and named timing spans. It does not log headers, bodies, identities, SQL or bind values. `apps/api/src/modules/auth.ts` times JWT verification and refresh-session lookup. `apps/api/src/server.ts` samples process CPU, RSS, heap and event-loop delay once per second during performance runs.

Artifacts: `.qa-runs/<id>/artifacts/api-request-profiling.json` and `database-runtime.json`; logs are local ignored run artifacts. Correlation uses request ID and route only.

## Evidence and limits

For post-change run `2066b7570ba1`, 411 requests per primary route were profiled (including warmup and measured traffic). Server duration p95 was 127.5 ms for profile and 303.5 ms for dashboard; client-observed p95 differs because it includes response transfer. JWT verification averaged 0.59–0.60 ms and session lookup averaged 21.3–21.5 ms. API process telemetry had 32 one-second samples, average sampled CPU 387 ms user / 95 ms system per interval, peak RSS 198.5 MB, peak heap 82.0 MB, and maximum sampled event-loop p95 56.9 ms. These are local process CPU times and cannot be interpreted as normalized utilization without core/container quota context. Docker PostgreSQL telemetry for this run had 16 samples, CPU p50/p95/max 15.24/106.14/106.14%, peak memory 100.9 MiB; host RAM was 7.88 GB and Docker daemon-reported memory 3.76 GB.

The initial Prisma query-event/AsyncLocalStorage correlation experiment produced zero attributed SQL counts and was discarded. No per-request SQL count, database connection acquisition wait, query duration breakdown or response serialization span is claimed. Dashboard subqueries are not individually timed. Run `bde5c4dcbcf7` showed Docker PG CPU p95/max 113.28%, memory peak 104.4 MiB and API max sampled RSS 197.9 MB; this is a single adverse local run, not a steady-state capacity result.

No additional auth, authorization or cache shortcuts were introduced. Authentication/session checks remain active.
