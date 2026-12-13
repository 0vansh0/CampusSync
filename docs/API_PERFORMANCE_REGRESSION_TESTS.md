# API performance regression tests — Milestone 12C.6

## Reproducible run

`npm run qa:perf:read` starts the isolated disposable performance suite with 50 synthetic students. `npm run qa:perf:read -- --repeat 2` creates two independent runs. Both are limited by the existing run-owned QA lifecycle; artifacts include stage latency, exact achieved concurrency, response bytes, failures, API profiling, database telemetry/plans, baseline/post-test census, result and cleanup.

The endpoint test currently covers authenticated GET `/api/profile` and `/api/student/dashboard` only. It records 100 full-body samples per endpoint at concurrency 1/10/25/50, ten warmups, 25ms think time per worker. It is a bounded read profiling harness, not a CI SLO gate or capacity test.

## Results and gaps

Post-change runs `33e7274db420` and `2066b7570ba1`: both had zero HTTP failures, identical fixture census, and verified disposable cleanup. At concurrency 50, dashboard p95 was 616.5 ms in one run and 399.1 ms in the other; profile p95 358.1 and 207.3 ms. The variability and single local host mean there is not a reliable p95 guarantee. Discovery, room/bed availability, admin dashboard, staff expected arrivals, Digital Pass, booking mutations and real-time refetch request volume are not included. No CI threshold was added.

Run functional regression gates separately: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. PostgreSQL integration and authenticated browser suites remain necessary for broader behavioral coverage.
