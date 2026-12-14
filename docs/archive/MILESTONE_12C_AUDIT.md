# Milestone 12C audit — Load, stress, scalability and reliability

**Overall assessment: C. BLOCKED — required load evidence is incomplete and the measured read p95 target is missed.** This is not a claim that a reservation integrity failure occurred in the executed test; no booking mutation workload was performed.

## Environment and commands

Windows / PowerShell, Node 24.17.0, npm 12.2.1, Prisma 6.19.3, local PostgreSQL 16 QA database `campussync_qa` / QA role / port 55432 / 29 migrations, API port 3011, one API process. Host CPU AMD Ryzen 5 5600H, 6 cores/12 threads. Docker limit reported as 12 vCPU and ~3.5 GiB. Host RAM and peak API/database utilization were not measured. Revision at audit: `af83e56ec5579fbf250515ddb2d268f0f2c5d119` with pre-existing dirty changes.

Executed: `npm run qa:status` before/after; `npm run bench:inventory`; `npm run qa:api`; `npm run qa:perf:read-smoke`; `npm run build`.

Quality gates: `npm test` passed 72 tests across 17 files; `npm run lint` exited 0; `npm run build` exited 0. The web build transformed 2268 modules. Largest JS output was 485.58 kB (151.67 kB gzip), the next 334.64 kB (99.92 kB gzip), and CSS 91.87 kB (16.45 kB gzip). These are bundle outputs, not initial route transfer measurements.

## Results

- 10 synthetic student sessions; 200 profile/dashboard reads; 93.01 reads/s over 2.15 seconds; zero HTTP failures.
- Profile p50/p95/p99: 1202.9/1356.5/1360.5 ms.
- Dashboard p50/p95/p99: 1565.7/1648.0/1652.4 ms.
- Inventory benchmark timings and rollback evidence: `PERFORMANCE_BASELINE.md`.
- No booking, reservation race, socket, staff-operation, mixed-load, soak, spike, or failure-recovery workload was executed.
- No actual throughput/error/conflict result is available for booking writes. No capacity claim is made.
- `npm run build` passed: Prisma Client generation succeeded (v6.19.3); API TypeScript build passed; web `tsc --noEmit && vite build` passed with 2268 modules. Largest emitted JS chunk: 485.58 kB (151.67 kB gzip); next largest 334.64 kB (99.92 kB gzip); CSS 91.87 kB (16.45 kB gzip). This is build evidence, not runtime performance evidence.

## Status matrix

| Area | Status |
|---|---|
| QA isolation and bounded read smoke | IMPLEMENTED AND VERIFIED |
| Inventory analytics query microbenchmark | IMPLEMENTED AND VERIFIED (limited benchmark scope) |
| 100–2000-user stages | BLOCKED / NOT RUN |
| Booking transaction contention | BLOCKED / NOT RUN |
| Mixed operational load | BLOCKED / NOT RUN |
| Socket scalability and propagation | BLOCKED / NOT RUN |
| Soak, spike and failure recovery | BLOCKED / NOT RUN |
| Resource and connection-pool monitoring | NOT IMPLEMENTED for this test run |
| Read latency target | FAILED in this local test sample |

## Findings and decision

Performance finding PERF-01 is P2: read APIs exceeded the proposed p95 target at the tested 10-session workload. The root cause is not isolated; profiling and SQL plans are required. Historical P1 blockers AUTHZ-01, RTA-01, OPS-01, TX-01, OFF-01 and SIM-01 remain open per `RELEASE_BLOCKERS.md`. No P0/P1 failure was discovered by the bounded workload, because it did not exercise those operations. Overall decision is **C — BLOCKED**; evidence does not support independent release or production capacity claims.
