# Worker monitoring report

The existing `WorkerHeartbeat` lease remains authoritative for singleton ownership. Worker startup, lease acquisition failure, lost lease and cycle failure now emit sanitized structured events with a process instance ID. Query timing/error counts and cycle attempt/success/failure/duration counters are kept in bounded process memory. The existing worker readiness endpoint returns its actual instance ID, lease duration, heartbeat-derived readiness, last cycle status, aggregate due-job/pending-delivery counts, and its process snapshot. No job payload is returned.

The API admin diagnostics endpoint reads the persisted heartbeat, lease expiry, last successful cycle, last failure code and aggregate database backlog. A worker is considered healthy only while status, lease, heartbeat and recent successful cycle are current and there is no persisted failure code. Existing 45-second lease/heartbeat semantics are preserved. Counters reset on process restart; persisted heartbeat and queue aggregates do not.

No second-worker exclusion, stale-worker fencing, worker restart, failure injection, or end-to-end runtime worker test was run in this milestone. Singleton lease does not promise exactly-once execution. External notification providers remain disabled. Alert states are diagnostic data only; no email/SMS/push integration exists.
