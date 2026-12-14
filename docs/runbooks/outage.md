# Outage runbook

Use this runbook only for an authorized private staging or approved operational environment. Do not expose internal logs, student information, tokens, or connection strings in notices.

## 1. Classify and contain

1. Record UTC detection time, affected service, first observed symptom, and operator.
2. Stop any active load test or rollout. Do not restart or delete database volumes as a first response.
3. If writes may be unsafe, use the approved maintenance control to stop incoming booking mutations while preserving committed records. Do not claim a booking succeeded from a client-side timeout; reconcile through the API/database.

## 2. Check service health

From the authorized host, set the actual run-owned Compose project and environment file; do not echo either file:

```sh
docker compose --env-file .env.staging -p "$STAGING_PROJECT" ps
curl --fail --silent --show-error --cacert "$STAGING_CA" https://localhost:8443/healthz
curl --fail --silent --show-error --cacert "$STAGING_CA" https://localhost:8443/api/health/live
curl --fail --silent --show-error --cacert "$STAGING_CA" https://localhost:8443/api/health/ready
docker compose --env-file .env.staging -p "$STAGING_PROJECT" exec db pg_isready
```

Use a trusted staging CA. Do not add `-k` or disable certificate checks. API liveness, API readiness, database readiness, worker health, and edge health are separate signals.

## 3. Inspect bounded logs

```sh
docker compose --env-file .env.staging -p "$STAGING_PROJECT" logs --since 15m --tail 300 api worker web db redis
```

Keep output in an access-controlled incident directory. Redact tokens, phone/email values, student identifiers, SQL parameters, and private payloads before sharing. Do not treat logs as tamper-proof audit records.

## 4. Recover and communicate

1. Restore service only after identifying the failing component and checking pending bookings, outbox records, worker lease, and DB integrity.
2. Use the approved student status channel and institution-approved wording. Send no bulk notification through provider credentials during an outage unless the incident lead authorizes that channel and consent requirements are met. Never include individual booking or identity details in a general notice.
3. Record notice time, audience/channel, approval, and next update time. If no approved status channel exists, escalate to the institutional incident owner instead of inventing one.
