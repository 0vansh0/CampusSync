# Database monitoring guide

The API and worker subscribe to Prisma query/error events. Query events contribute duration only; SQL text and bind parameters are discarded. Error events increment a generic process counter; raw provider messages are not logged. The API's authenticated operational snapshot samples counts for the current database/current runtime role from `pg_stat_activity`, lock waits at scrape time, and PostgreSQL's cumulative `pg_stat_database.deadlocks` value. It also runs bounded aggregate queries for worker, realtime outbox, scheduled job, and pending communication-delivery counts/oldest ages.

The readiness endpoint performs only a bounded `SELECT 1` and, when configured, one worker-heartbeat lookup. It does not run queue or lock diagnostics. The full snapshot has a 2-second response bound and is admin authenticated/rate limited; a timeout returns a generic `503`. A timed-out Prisma operation is not actively cancelled by `Promise.race`, so do not poll repeatedly during a database outage.

Active/idle state and lock/deadlock data are database observations, not Prisma pool telemetry. This Prisma client does not expose acquisition delay, pool waiters, or pool capacity through the implementation. No pool size or index is changed by this milestone. No `EXPLAIN ANALYZE` or expensive per-request diagnostic is added.
