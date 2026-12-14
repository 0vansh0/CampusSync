# Booking opening-day runbook

Use only after the staging/security gate and release owner authorize the target environment. The procedure does not establish public-production approval or a capacity guarantee.

## T-60 minutes: preflight

- Confirm a unique environment, database, volumes, staging run ID, synthetic fixture version, booking phase, exact booking open time, and rollback image.
- On an authorized Linux host, copy the example to a new private `.env.staging`, replace the run ID and matching database name, prepare the referenced mode-restricted `.secrets` files, then validate without starting services: `docker compose --env-file .env.staging -p "campussync-staging-$STAGING_RUN_ID" config --quiet`. Keep the DB port loopback-bound and Redis internal.
- Confirm API readiness, PostgreSQL health, worker heartbeat/lease, Redis health, Nginx TLS/header behavior, private DB boundary, and current backup/recovery point.
- Verify enough compatible released synthetic beds and arrival-slot capacity for the planned population. Do not use invented hostel capacities or real student data.
- Confirm external email/SMS/WhatsApp/push delivery remains disabled for load tests. Confirm notification consent and operational stop contacts.
- Capture baseline API/DB/worker/host metrics and opening inventory reconciliation.

## Gradual rollout

1. Keep all flags off initially. Use `/admin/pilot` to enable the approved flag for one named synthetic hostel at a time; verify the evaluated audience before the next hostel. The current evaluator supports global/role/hostel precedence, but rollout flags must be wired to their feature entry points before they control user behavior.
2. Start at a small synthetic cohort and increase only after checking booking outcomes, active claims, worker/outbox status, PostgreSQL connections, and resource headroom.
3. For the prepared k6 run, install the trusted staging CA in the Linux runner, provide one synthetic bearer token and unique synthetic user ID per VU through an external protected token file, and set `BASE_URL=https://localhost:8443`. Run `infra/k6/run-booking-window-spike.sh` only against loopback PostgreSQL and a unique run-owned `campussync_staging_<run-id>` database, with service and owner approvals recorded. The runner performs its post-test overlap query in a PostgreSQL read-only session even when k6's thresholds fail.
4. The k6 script targets 1,000 VUs, thresholds p95 <400 ms and HTTP failures <1%, and reports completed booking/arrival-slot journeys. Current per-IP application booking rate limiting is 45 requests/minute; a single-host generator may receive expected `429` responses and fail the success thresholds. Do not disable or bypass the limit to force a pass; test an approved representative source topology and report the measured limit.

## Monitor and stop conditions

- Review `/admin/pilot` for time-to-book samples, process-local HTTP 5xx rate, client error events, support counts, and gate queue samples. “Not measured” is not zero; current gate queue timing has no reliable arrival-slot-to-scan start marker.
- Stop traffic for conflicting bed claims, lost reservations, unexpected 5xx spike, sustained 429s affecting intended users, stale worker lease, growing outbox backlog, failing DB health, or unsafe CPU/RAM/disk/connection pressure.
- Reconcile authoritative PostgreSQL state after each stage. The harness performs a read-only overlap query across active `StudentBooking` holds and confirmed reservations; require zero overlapping same-bed claims.
- On interruption, preserve evidence and use outage/rollback runbooks. Never show a success confirmation without a committed server response; recover ambiguous requests by their operation/idempotency workflow.
