# Worker health and recovery (12D.1)

The worker exposes `/health/live` (process responds) and `/health/ready` (DB query succeeds, this process owns the lease, lease and heartbeat are current, and a job cycle succeeded within the freshness window). Readiness also reports counts of due scheduled jobs and pending communication deliveries. The endpoints are only exposed to the private Compose network. Responses contain counts/status/timestamps, not job payloads or credentials.

The heartbeat is written to `WorkerHeartbeat`; renewal interval is 10s and lease/staleness threshold is 45s. The API readiness endpoint checks PostgreSQL and, when `REQUIRE_BACKGROUND_WORKER=true`, checks worker status, heartbeat, lease and last successful cycle. API liveness is `/api/health/live`; `/api/health/ready` is readiness. Legacy `/api/health` retains readiness semantics.

On graceful SIGTERM/SIGINT, worker scheduling stops, health becomes unavailable, the owned lease is marked stopped, and Prisma disconnects. On process loss the lease expires; a replacement can claim it. Existing claimed communication work has its own stale-claim recovery and bounded attempts. No test of actual worker restart or lease takeover has been run in this milestone; these are runtime verification requirements, not claimed results.

The readiness definition currently requires a successful cycle within 45 seconds. A long or repeatedly failing cycle therefore makes the worker unready. Verify this threshold against representative job durations before staging exposure.
