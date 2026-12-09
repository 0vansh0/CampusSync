# Background worker monitoring

The API process now records in-memory attempt, success, and bounded error-name heartbeats for the immersion scheduler, communication dispatcher, and realtime outbox dispatcher. The admin health endpoint derives `UNKNOWN`, `OPERATIONAL`, `DEGRADED`, or stale/unavailable state from these heartbeats. This is process-local diagnostic telemetry: it is lost on restart and is not a distributed or durable worker monitor. Job queue pending/processing/retry counts are not available for all workers; only notification delivery aggregates and oldest pending timestamp are exposed.

Accordingly, multi-instance monitoring, durable history, and complete queue-state reporting are **PARTIALLY IMPLEMENTED**. `OPERATIONAL` means the local loop completed its last poll, not that external communication was delivered or a browser received a realtime event.
