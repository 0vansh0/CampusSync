# Monitoring security audit

## Controls implemented

- Operational JSON logs omit request bodies, headers, cookies, identities, SQL and query parameters.
- Sensitive-key sanitizer redacts credentials, contact/student data, QR/pass data, prompts/messages and attachments; strings are bounded and control characters flattened.
- HTTP metric labels use matched route templates and bounded method/status values; series and samples have fixed caps.
- Assistant metrics aggregate only outcome and timing; provider stays explicitly not configured.
- `/api/ops/observability` requires bearer authentication plus `ADMIN`, is rate limited, no-store, timeout-bounded, and returns aggregate counts only.
- Liveness is dependency independent. Readiness response does not expose exception details. Worker health is intended for an internal container health check and must not be published externally.
- No external telemetry endpoint, provider, credentials, artifact upload, or public metrics route was added.
- Staging/production Compose templates configure bounded local log rotation (10 MiB per file, five files for app services; three for DB/migration); Compose configuration rendered successfully, but rotation was not runtime tested.

## Limits and review items

Sanitization is defense in depth; callers must continue to pass operational fields only. Application stdout logs are not tamper-proof audit records. Environment/container log retention and access controls remain deployment responsibilities. The worker health port is safe only when private network/Compose port-publishing boundaries are respected. The admin route reveals process/database operational metadata to authorized admins. No runtime penetration, reverse-proxy exposure, secret injection, or log-sink test was run. Existing AUTHZ-01, DEP-01, LOAD-01, CONTAINER-01, DR-01 and other release blockers are unchanged.
