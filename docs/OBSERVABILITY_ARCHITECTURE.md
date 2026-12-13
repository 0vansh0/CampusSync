# CampusSync observability architecture — Milestone 12E.2

## Status

Local instrumentation and a private API diagnostics endpoint are implemented. No monitoring vendor, external telemetry export, alert delivery, public dashboard, or production runtime is configured or verified.

```text
HTTP request -> request ID / AsyncLocalStorage -> route-template metrics + JSON completion log
Prisma query event -> duration/error counters (SQL and bind parameters discarded)
API Socket.IO publisher -> connection/outbox counters and publish-delay samples
API/worker scheduler -> bounded job attempt/success/failure counters
Authorized administrator -> GET /api/ops/observability -> bounded PostgreSQL snapshot
Worker container network -> GET /health/live and GET /health/ready
```

The API and independent worker retain their existing process and lease ownership. The API remains the realtime outbox publisher. Measurements are process-local and reset when that process restarts; database backlog and lease state are read from PostgreSQL at request time. This does not establish cross-instance aggregation or delivery.

## Access and health contract

- `GET /api/health/live`: public liveness; returns `200` while the Express process responds and does not query dependencies.
- `GET /api/health/ready` and legacy `/api/health`: bounded database check (1.5 seconds); optionally checks the configured worker heartbeat. Failure returns only `503 {status:"not_ready"}`.
- `GET /api/ops/observability`: authenticated `ADMIN` only, rate limited to 30 requests/minute, `Cache-Control: no-store`, 2-second bound for the aggregate DB snapshot. It returns process, HTTP, DB, worker, backlog, realtime and assistant measurements plus threshold warnings. Failure returns a generic 503.
- Worker `/health/live` and `/health/ready`: intended for the private container network/orchestrator health checks; the Compose files must not publish this port publicly. Readiness includes lease, heartbeat, job-cycle and aggregate backlog state, not payloads.

The admin endpoint is authorization restricted; production network policy should additionally keep operational routes on the intended private ingress. No route is connected to an external metrics collector.

Both staging and production Compose templates direct service logs to Docker's rotating `local` driver: `10m` maximum file size, five files for app services and three for database/migration services. This bounds local runtime log storage when those templates are used; it is not off-host retention or archival.

## Known limits

Metrics are in-memory and bounded (100 route series; 256 recent HTTP samples per route and 2,048 recent query samples). Percentiles are omitted until 20 samples exist. PostgreSQL connection states and lock waits are sampled from `pg_stat_activity`; deadlocks are the PostgreSQL cumulative database counter. Prisma query event timing is available, but acquisition wait/pool queue metrics are not exposed by this client configuration. There is no historical time series, durable job-failure count, process-wide multi-instance aggregation, client reconnection-attempt count, or proof of browser receipt. `io.emit` accepted by the local publisher is not client delivery confirmation.

Thresholds are operator-configurable diagnostic heuristics, not production SLOs. Resource thresholds default to disabled until sized against a real deployment. Do not infer capacity, availability, or service objectives from short local tests.
