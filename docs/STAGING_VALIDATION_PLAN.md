# Isolated staging validation plan

This is a reproducible plan, not evidence that staging was provisioned or tests were run. No paid infrastructure is authorized by this plan.

## Gate 0 — source and safety

1. Select a reviewed immutable source revision and record a source manifest/hash for any dirty patch; do not identify dirty source by commit alone.
2. Resolve or explicitly contain AUTHZ-01 and applicable DEP-01 findings before exposing an application to a broader tester network.
3. Use synthetic fixtures only. Block outbound email/SMS/WhatsApp/push. Do not copy production or institutional records.
4. Provision a dedicated private staging network, separate database/role/volume, separate secrets, API/frontend, attachments, queues and worker processes. Use least privilege, restricted inbound access, no shared main/QA credentials and measured egress controls.
5. Verify DB identity, role privileges, migration head, environment identity, health and cleanup authorization before every mutating stage. A DB name suffix alone is not safety.

## Gate 1 — representative synthetic population

Use deterministic versioned fixtures for both phases and eligible categories, incomplete/unverified accounts, administrator/staff role scopes, ordinary and protected inventory, maintenance/readiness states, confirmed bookings, waitlist and operational records. Record run ID, source revision, fixture version/seed, census and test ownership. Scale fixture counts only to the next planned stage.

## Gate 2 — progressive workload

Use a dedicated load generator with realistic think time and explicit arrival rate/concurrency. Start with 10-user smoke, then 50/100/250/500 and only proceed to 1,000+ if safety gates and prior stages pass. Mix proposed browsing (40%), holds/booking (25%), reservation/pass reads (15%), admin (10%) and assigned staff (10%). Separate depletion-sensitive booking cohorts. Capture per-endpoint and journey p50/p95/p99, request/booking throughput, expected conflicts, errors, timeouts, VUs, in-flight requests, CPU/RSS/heap, event-loop delay, DB connections/locks/queries, outbox and worker backlog, and load-generator resources.

## Gate 3 — integrity and recovery

Run small last-bed races for both categories, hold-expiry/confirmation, duplicate retry, cancellation/allocation, waitlist, replacement/swap, protected inventory, admission/key/checkout. Reconcile DB invariants after each. In separate controlled windows test API, PostgreSQL, outbox dispatcher and client interruption; verify committed outcomes, idempotent result retrieval, reconnection and authoritative refresh. Never blindly replay a physical action.

## Gate 4 — scale/realtime/soak

Run a booking-opening spike and 30-minute soak at the highest previously safe load; extend to 60 minutes only if resources permit. Ramp authenticated Socket.IO clients under authorized scopes, measure connection and propagation behavior (>=30 independent booking samples where capacity permits), reconnect storms, memory/connection growth and event backlog. Multi-instance tests require shared-session, Socket.IO adapter and worker coordination architecture; otherwise label scope single-instance.

## Stop conditions and outputs

Stop immediately for allocation overlap, unauthorized exposure, duplicate admission/key custody, lost committed reservation, orphan claim, rolled-back transaction event, or unsafe resource exhaustion. Preserve sanitized logs/traces before run-owned cleanup. Record baseline/post-test census, integrity checks and cleanup proof. Report highest demonstrated safe stage, not projected capacity. Keep production sizing and monthly cost as unknown until measured in an authorized production-equivalent environment.

Suggested runner commands (only after the safety gates and supported selectors are verified against the current checkout): `npm run qa:run -- --suite mixed-load --students 12` and `npm run qa:run -- --suite performance --students 50`. These prior local commands are bounded smoke/read tests; they are not staging ramp, spike, soak or recovery commands. Do not infer unavailable interruption selectors.
