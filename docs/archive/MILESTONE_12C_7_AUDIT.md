# Milestone 12C.7 audit

**Assessment: B. PARTIAL — EXECUTED WORKLOADS PASS BUT REQUIRED CAPACITY OR RECOVERY EVIDENCE REMAINS INCOMPLETE.**

## Scope and source

Audited `HEAD` `f259c5a15e43e825905cb096b03111136446806e`; working tree dirty. This milestone changed `scripts/qa-run.mjs`, added `tests/performance/qa-mixed-load.mjs`, and updated `apps/api/prisma/qa-run-fixtures.ts`. Other dirty files predated this task. No main or persistent QA DB was targeted, no real external communication enabled, and no deployment occurred.

## Verified

* Disposable QA mixed smoke run `86b84507bcd4`: 10 authenticated sessions (4 eligible bookers, 1 eligible browser, 1 administrator, 4 staff), 50 API requests, 10 maximum in-flight, ~1.92 s, 26.0 RPS. Four holds, bookings, current passes, and published confirmation events; no overlapping confirmed bed pairs; zero unexpected HTTP failures. Cleanup verified.
* Existing read benchmark run `9a429921abd0`: 100 profile and 100 dashboard requests at concurrency 1, 10, 25, 50; achieved concurrency matched all requested stages; 50 worker p95 profile 251 ms/dashboard 404 ms, zero failures. Cleanup verified.
* PostgreSQL integration run `12ec2b19510c`: auth 9, inventory 9, immersion 13, realtime outbox 1 tests passed. Disposable DB state was reconciled and removed.
* Physical operations suite `b3e22ba86dad`: 3 tests passed, cleanup verified.
* Realtime browser regression `ea3c1c7a998c`: 1 test passed. One outbox-created-to-visible assertion proxy was 2,060 ms; single sample only.
* Root `npm test`: 17 files/74 tests passed. `npm run lint`: exit 0, five max-lines warnings. `npm run typecheck`: passed. `npm run build`: passed; web bundle output recorded in build log. Prisma generation was current/no-op.

## Limitations and blockers

The ten-journey traffic shape was constrained by the fixture’s five eligible attendance-ready synthetic students and is not the proposed 40/25/15/10/10 distribution. It was a zero-think-time one-shot smoke, not sustained load. 100+ user stages, booking-opening spike, 30-minute soak, Socket.IO client scalability, multi-instance delivery, DB/API/outbox interruption, reconnection storm, 30-sample realtime latency, and recovery under traffic were not executed. Host free RAM was ~0.79 GiB; scaling traffic on this host was not considered safe. No sustainable capacity or production sizing claim is supported.

Mixed-run endpoint percentiles have sample sizes of 1–5 and are not acceptance evidence. The read-only 50-worker result meets profile/dashboard 500 ms p95 targets for that bounded local workload but cannot close broader PERF/LOAD acceptance. Existing unrelated blockers remain unchanged.

`LOAD-01`: **OPEN**. `AUTHZ-01`, `DEP-01`, `RTA-01`, `OPS-01`, `OPS-02`, `TX-01`, `OFF-01`, `A11Y-01`, `PUSH-01`, and `PERF-01`: no closure claimed by this milestone.

See [load test report](../LOAD_TEST_REPORT.md), [failure recovery report](../FAILURE_RECOVERY_TEST_REPORT.md), and [final reconciliation](../FINAL_LOAD_TEST_RECONCILIATION.md).
