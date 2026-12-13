# API metrics reference

Metrics are served as JSON by authenticated `GET /api/ops/observability`, not by a public Prometheus endpoint.

| Field | Meaning / labels | Window and caveat |
|---|---|---|
| `http[].count`, `statuses`, `serverErrors` | Request count keyed by HTTP method + Express route template; `serverErrors` counts 5xx | Count since process start; maximum 100 series; overflow collapses to `OTHER /__overflow__` |
| `http[].latency` | p50/p95/p99 and fixed duration buckets in ms | Recent 256 samples per route; quantiles null below 20 samples; server-side finish time, not paint time |
| `process.rssBytes`, `heapUsedBytes`, `heapTotalBytes` | Node process memory | Point-in-time scrape |
| `process.cpu*MsSincePreviousRead` | CPU consumed since previous snapshot read | First read is since process baseline; polling frequency affects interval |
| `process.eventLoopDelayP95Ms` | Node event loop delay percentile | Process-local histogram since startup; null before metrics start |
| `database.observedQueryCount`, `queryDuration` | Prisma query events; no query text or parameters | Most recent 2,048 events; pXX null below 20 samples |
| `database.errorCount` | Prisma error events | Since process start; generic count only |
| `database.connections`, `lockWaits`, `deadlocks` | Current-user/current-database state counts, lock-wait snapshot and PostgreSQL cumulative deadlock counter | Scrape-time database observations; not connection-pool acquisition wait |
| `worker`, `backlog` | Worker lease/heartbeat and aggregate pending/retry counts/oldest ages | Worker lease + DB records; connection details and payloads are not exposed |
| `realtime` | Connections, failed handshakes, disconnects, publisher attempts and outbox delay | API process-local; publish is not end-user delivery |
| `assistant` | Request outcomes, rate limits and elapsed time | No role, prompt, response, user or tool-result labels |

Fixed duration buckets are `5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000 ms, +Inf`. Percentiles use nearest-rank over the bounded recent sample. Route templates are sourced from Express matched routes; unmatched requests share one `unmatched` label. Never add identity, institute, reservation or arbitrary URL labels.
