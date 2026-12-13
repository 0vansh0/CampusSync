# Alerting configuration

No alert delivery system is configured. `GET /api/ops/observability` returns warning codes to an authenticated administrator; it does not send notifications. Current configurable diagnostic thresholds:

| Variable | Default | Behavior |
|---|---:|---|
| `OBSERVABILITY_OUTBOX_AGE_WARN_SECONDS` | 300 | Warn if oldest unpublished realtime outbox item exceeds this age |
| `OBSERVABILITY_API_ERROR_RATIO_WARN` | 0.05 | Warn if process-lifetime 5xx ratio exceeds the threshold after at least 20 requests |
| `OBSERVABILITY_API_RSS_WARN_MB` | 0 (disabled) | Warn if API RSS exceeds configured MiB |
| `OBSERVABILITY_EVENT_LOOP_P95_WARN_MS` | 0 (disabled) | Warn if event-loop p95 exceeds configured ms |
| `LOG_LEVEL` | `info` | Minimum structured log level (`info`, `warn`, `error`) |

The 300-second and 5% values are initial diagnostic defaults, not approved SLOs. Error ratio is process-lifetime, not a rolling time window. Worker heartbeat/lease uses the existing 45-second design; repeated in-process job failures warn at three failures. Size RSS/event-loop thresholds only after measuring the target runtime. No threshold change alters booking or worker behavior.

When selecting a monitoring provider, require explicit approval, data-residency/retention review, redaction verification, private transport and synthetic verification. Do not forward logs, prompts, student data, SQL parameters or database records to a third party.
