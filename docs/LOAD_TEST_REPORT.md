# Load test report

## Executed evidence

Run `86b84507bcd4`, fixture `12c1-v1`, PostgreSQL 16.16, dedicated restricted DB role; baseline 0 bookings/0 outbox; post-run 4 bookings/8 outbox; run-owned environment cleanup verified.

`npm run qa:run -- --suite mixed-load --students 12` completed a one-shot mixed smoke: 10 authenticated journeys, maximum 10 simultaneous in-flight requests, 50 HTTP requests in 1,923 ms (26.0 requests/s). No unexpected HTTP failures. Four unique student hold/confirmation journeys succeeded (4 holds, 4 confirmed bookings, 4 current passes, 4 `reservation.confirmed` outbox events published). PostgreSQL found zero overlapping confirmed bed pairs. This is not sustained load, booking-opening spike, or a capacity test.

Endpoint samples are small and their p95/p99 are descriptive only. Booking confirmation: n=4, p50 592 ms, nearest-rank p95/p99 667 ms, max 667 ms. Hold: n=4, p50 362 ms, p95/p99 562 ms. Student dashboard: n=5, p50 169 ms, p95/p99 214 ms. Bed availability: n=5, p50 211 ms, p95/p99 228 ms. No expected business conflicts occurred.

The existing read suite passed in run `9a429921abd0` with 100 requests each for profile and dashboard at each concurrency stage, 10 authenticated sessions, 25 ms think time, bodies consumed, and nearest-rank percentiles. At 50 workers, achieved concurrency was 50, 200 requests completed in 1,198 ms (167.0 RPS); profile p95/p99 251/258 ms and dashboard 404/418 ms; zero failures. At 25 workers, profile p95 138 ms and dashboard p95 260 ms. The 50-worker endpoint latency target of 500 ms was met for these two routes only.

## Interpretation

These are local synthetic, short-duration results. The 10-journey test started all journeys together with zero think time; it is a smoke, not a model of real arrivals. The 50-worker read test is a bounded burst, not a sustained 50-user session workload. Four booking observations cannot establish a stable mutation percentile. No mixed-load sustained stage, spike, soak, socket scale, or fault interruption was run. `LOAD-01` remains OPEN.

Raw sanitized evidence: `.qa-runs/86b84507bcd4/artifacts/mixed-load.json`, `.qa-runs/9a429921abd0/artifacts/read-benchmark.json`, with API/process and database telemetry beside them.
